/* تفريغ الصوت داخل المتصفح بـ Whisper (transformers.js) مع توقيت كل كلمة.
   يُرسل له مقاطع الكلام فقط (بدون الصمت) لتقليل اختلاق الجمل في فترات الصمت. */
let pipe = null, current = null;
const TF = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/transformers.min.js';

async function load(model) {
  if (pipe && current === model) return;
  const T = await import(TF);
  T.env.allowLocalModels = false;
  pipe = await T.pipeline('automatic-speech-recognition', model, {
    dtype: { encoder_model: 'fp32', decoder_model_merged: 'q8' }, device: 'wasm',
    progress_callback: (p) => { if (p.status === 'progress') postMessage({ type: 'progress', file: p.file, loaded: p.loaded, total: p.total }); },
  });
  current = model;
}

self.onmessage = async (e) => {
  const { id, model, groups } = e.data; // groups: [{offset, pcm: Float32Array}]
  try {
    await load(model);
    postMessage({ type: 'status', id, text: 'جارٍ التفريغ…' });
    const words = []; let text = '';
    for (const g of groups) {
      if (g.pcm.length < 16000 * 0.4) continue;
      const out = await pipe(g.pcm, { language: 'arabic', task: 'transcribe', return_timestamps: 'word' });
      (out.chunks || []).forEach((c) => {
        const w = (c.text || '').trim(); if (!w) return;
        const a = c.timestamp[0] ?? 0, b = c.timestamp[1] ?? a;
        words.push({ w, t0: g.offset + a, t1: g.offset + b });
      });
      text += ' ' + (out.text || '').trim();
    }
    postMessage({ type: 'done', id, text: text.trim(), words });
  } catch (err) {
    postMessage({ type: 'error', id, text: String(err && err.message || err) });
  }
};
