/* تحليل الصوت: الشدة (dB) وطبقة الصوت (f0) كل 20ms على 16kHz.
   للملفات: فك الصوت كاملاً مسبقاً بتوقيت دقيق. للكاميرا: التقاط مباشر من الميكروفون. */
(function (G) {
  'use strict';
  const SR = 16000, HOP = 320, WIN = 640;

  function frameAt(pcm, i) {
    let e = 0; for (let j = 0; j < WIN; j++) { const x = pcm[i + j] || 0; e += x * x; }
    const rms = Math.sqrt(e / WIN), db = 20 * Math.log10(rms + 1e-9);
    let f0 = 0;
    if (db > -50) { // طبقة الصوت بالارتباط الذاتي على 8kHz (70–400Hz)
      const N = WIN / 2, x = new Float32Array(N);
      for (let j = 0; j < N; j++) x[j] = ((pcm[i + 2 * j] || 0) + (pcm[i + 2 * j + 1] || 0)) / 2;
      let best = 0, lag = 0;
      for (let l = 20; l <= 114; l++) {
        let s = 0, a = 0, b = 0;
        for (let j = 0; j + l < N; j++) { s += x[j] * x[j + l]; a += x[j] * x[j]; b += x[j + l] * x[j + l]; }
        const r = s / Math.sqrt(a * b + 1e-12);
        if (r > best) { best = r; lag = l; }
      }
      if (best > 0.55 && lag) f0 = 8000 / lag;
    }
    return { db, f0 };
  }

  function analyze(pcm, offset) {
    const out = [];
    for (let i = 0; i + WIN <= pcm.length; i += HOP) { const f = frameAt(pcm, i); out.push({ t: (offset || 0) + i / SR, db: f.db, f0: f.f0 }); }
    return out;
  }

  async function decodeFile(file) {
    const buf = await file.arrayBuffer();
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    let audio;
    try { audio = await ctx.decodeAudioData(buf); } catch (e) { ctx.close(); return null; }
    ctx.close();
    const off = new OfflineAudioContext(1, Math.ceil(audio.duration * SR), SR);
    const src = off.createBufferSource(); src.buffer = audio; src.connect(off.destination); src.start();
    const r = await off.startRendering();
    const pcm = r.getChannelData(0);
    return { pcm, frames: analyze(pcm, 0), duration: audio.duration };
  }

  // التقاط مباشر: onFrame(db, f0, pcmChunk) يُستدعى كل 20ms
  function live(stream, onFrame) {
    let ctx;
    try { ctx = new AudioContext({ sampleRate: SR }); } catch (e) { ctx = new AudioContext(); }
    const ratio = ctx.sampleRate / SR;
    const src = ctx.createMediaStreamSource(stream);
    const proc = ctx.createScriptProcessor(2048, 1, 1);
    let tail = new Float32Array(0);
    proc.onaudioprocess = (e) => {
      let x = e.inputBuffer.getChannelData(0);
      if (ratio !== 1) { const n = Math.floor(x.length / ratio), y = new Float32Array(n); for (let i = 0; i < n; i++) y[i] = x[Math.floor(i * ratio)]; x = y; }
      const all = new Float32Array(tail.length + x.length); all.set(tail); all.set(x, tail.length);
      let i = 0;
      for (; i + WIN <= all.length; i += HOP) { const f = frameAt(all, i); onFrame(f.db, f.f0, all.subarray(i, i + HOP)); }
      tail = all.slice(i);
    };
    const mute = ctx.createGain(); mute.gain.value = 0;
    src.connect(proc); proc.connect(mute); mute.connect(ctx.destination);
    return { ctx, stop: () => { try { proc.disconnect(); src.disconnect(); ctx.close(); } catch (e) {} } };
  }

  G.CamAudio = { SR, analyze, decodeFile, live };
})(typeof window !== 'undefined' ? window : globalThis);
