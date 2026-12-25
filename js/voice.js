/* =========================================================
   voice.js — تسجيل المحاضرة
   وأنت تسجل، كل سطر تكتبه ينختم بوقته (data-t). اضغط النقطة اللي جنب
   السطر ويشتغل التسجيل من نفس اللحظة.
   التسجيل ينحفظ أول بأول كل 4 ثواني، فلو انقفل المتصفح يرجع لحاله.
   ========================================================= */
'use strict';
{
  const { $, $$, h, clamp } = M;
  const BARS = 56, RATES = [1, 1.25, 1.5, 2];
  let rec = null, au = null, now = null, rate = 1;

  const mask = (p) => { const n = p.length; let d = ''; for (let i = 0; i < n; i++) { const v = 2 + (+p[i] / 9) * 20; d += `M${i * 4 + 2} ${(12 - v / 2).toFixed(1)}v${v.toFixed(1)}`; } return `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${n * 4} 24' preserveAspectRatio='none'><path d='${d}' stroke='#000' stroke-width='2.2' stroke-linecap='round'/></svg>`)}")`; };
  const flat = '3546473645374635473546374645374635473546374645374635473';
  const cards = (id) => $$(`.stage .slot .vo[data-m="${id}"], .ws .doc .vo[data-m="${id}"]`);

  const V = (M.voice = {
    get recording() { return !!rec; },
    get id() { return rec && rec.id; },
    get seconds() { return rec ? (Date.now() - rec.t0) / 1000 : 0; },

    wet(v) {
      const text = v.textContent.trim(), d = v.dataset, live = rec && rec.id === d.m;
      v.contentEditable = 'false';
      const wave = h('div.vo-w', { role: 'slider', 'aria-label': 'مكان التشغيل', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': 0 });
      const m = mask(d.p || flat); wave.style.webkitMask = `${m} center/100% 100% no-repeat`; wave.style.mask = `${m} center/100% 100% no-repeat`;
      v.replaceChildren(
        h('button.vo-p', { type: 'button', data: { v: 'play' }, 'aria-label': 'تشغيل', html: M.ic('playf', 20) }),
        h('div.vo-b', wave, h('div.vo-d', { contentEditable: 'true', dir: 'auto', spellcheck: false }, text)),
        h('div.vo-t', h('span.vo-n', live ? M.clock(V.seconds) : M.clock(+d.d || 0)), h('button.vo-s', { type: 'button', data: { v: 'rate' }, 'aria-label': 'سرعة التشغيل' }, '×' + M.ar(rate))),
        h('button.vo-x', { type: 'button', data: { v: 'del' }, 'aria-label': 'حذف التسجيل', html: M.ic('x', 14) }));
      v.classList.toggle('live', !!live);
      if (now && now.id === d.m) sync();
    },

    /* ---------- التسجيل ---------- */
    async toggle() { rec ? V.stop() : V.start(); },
    async start() {
      if (rec) return;
      if (!M.ws.ed && !M.obj.target()) return M.toast('افتح كتاب ودرس عشان يبدأ التسجيل');
      if (!navigator.mediaDevices || !window.MediaRecorder) return M.toast('المتصفح هذا ما يسجل صوت. جرّب Chrome أو Edge');
      let stream; try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: true } }); }
      catch (e) { return M.toast(e && e.name === 'NotFoundError' ? 'ما لقينا مايك على الجهاز' : 'المايك مقفول على هذا الموقع. افتحه من إعدادات المتصفح', 5000); }
      const type = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].find((t) => MediaRecorder.isTypeSupported(t)) || '';
      const mr = new MediaRecorder(stream, { ...(type && { mimeType: type }), audioBitsPerSecond: 32000 });
      const id = M.uid(); rec = { id, mr, stream, chunks: [], t0: Date.now(), lv: [], type: mr.mimeType || type || 'audio/webm', sp: M.S.space };
      try { const ac = (rec.ac = new AudioContext()), an = ac.createAnalyser(); an.fftSize = 1024; ac.createMediaStreamSource(stream).connect(an); const buf = new Float32Array(an.fftSize); rec.tick = setInterval(() => { an.getFloatTimeDomainData(buf); let s = 0; for (const x of buf) s += x * x; rec.lv.push(Math.sqrt(s / buf.length)); V.beat(); }, 200); } catch { rec.tick = setInterval(V.beat, 250); }
      mr.ondataavailable = (e) => { if (e.data && e.data.size) { rec && rec.chunks.push(e.data); M.db.rec.add({ id, type: rec ? rec.type : type, blob: e.data, sp: M.S.space }).catch(() => {}); } };
      mr.start(4000);
      M.editor.block(`<div class="vo" data-m="${id}"></div>`);
      M.emit('voice', true);
    },
    beat() { if (!rec) return; const t = M.clock(V.seconds); for (const c of cards(rec.id)) { c.classList.add('live'); const n = $('.vo-n', c); if (n) n.textContent = t; } M.emit('voice-tick', { t, lv: rec.lv.at(-1) || 0 }); },
    async stop() {
      if (!rec) return; const r = rec, sec = V.seconds;
      const done = new Promise((ok) => (r.mr.onstop = ok)); r.mr.stop(); await done; rec = null;
      clearInterval(r.tick); r.stream.getTracks().forEach((t) => t.stop()); if (r.ac) r.ac.close().catch(() => {});
      await V.keep(r.id, new Blob(r.chunks, { type: r.type }), sec, peaks(r.lv)); M.db.rec.clear().catch(() => {});
      M.emit('voice', false); M.toast('انحفظ التسجيل، ' + M.clock(sec));
    },
    async keep(id, blob, sec, p) {
      await M.media.add(blob, { id, d: sec });
      for (const pg of Object.values(M.S.pages)) if (pg.html.includes(id)) { const box = h('div'); box.innerHTML = pg.html; const v = $(`.vo[data-m="${id}"]`, box); if (v) { v.dataset.d = sec.toFixed(1); if (p) v.dataset.p = p; pg.html = box.innerHTML; M.store.page(pg); } }
      for (const c of cards(id)) { c.dataset.d = sec.toFixed(1); if (p) c.dataset.p = p; const t = $('.vo-d', c); c.replaceChildren(t ? t.textContent : ''); V.wet(c); }
      M.emit('changed', {});
    },
    /* تسجيل انقطع (انقفل المتصفح): نجمّع أجزاءه ونرجعه لمكانه */
    async rescue() {
      const parts = await M.db.rec.all().catch(() => []); if (!parts.length) return; const by = {}; for (const r of parts) (by[r.id] ||= []).push(r);
      for (const id in by) { const blob = new Blob(by[id].map((r) => r.blob), { type: by[id][0].type }); if (blob.size > 2000) await V.keep(id, blob, by[id].length * 4, null); }
      await M.db.rec.clear(); M.toast('رجّعنا تسجيل ما كمل قبل ما تنقفل الصفحة', 5000);
    },
    stamp(line) { if (rec && line && !line.dataset.t && line.textContent.trim() && !line.closest('td,th')) line.dataset.t = `${rec.id}:${Math.max(0, V.seconds - 1.5).toFixed(0)}`; },

    /* ---------- التشغيل ---------- */
    async play(id, at) {
      if (rec && rec.id === id) return M.toast('التسجيل شغّال الحين، وقّفه أول');
      if (now && now.id === id && at == null) { au.paused ? au.play() : au.pause(); return sync(); }
      const url = await M.media.url(id); if (!url) { cards(id).forEach((c) => c.classList.add('lost')); return M.toast('التسجيل محفوظ على جهاز ثاني وما وصل هنا'); }
      if (!au) { au = new Audio(); au.preservesPitch = true; for (const n of ['timeupdate', 'play', 'pause', 'ended']) au.addEventListener(n, sync); }
      if (!now || now.id !== id) {
        now = { id }; au.src = url; await new Promise((r) => { au.onloadedmetadata = r; au.onerror = r; });
        /* تسجيلات المتصفح ما فيها مدة: نقفز للآخر مرة عشان يحسبها */
        if (!isFinite(au.duration)) { await new Promise((r) => { const f = () => { au.removeEventListener('durationchange', f); r(); }; au.addEventListener('durationchange', f); au.currentTime = 1e7; setTimeout(f, 1500); }); au.currentTime = 0; }
        now.d = isFinite(au.duration) ? au.duration : +(cards(id)[0] || { dataset: {} }).dataset.d || 0;
      }
      if (at != null) au.currentTime = clamp(at, 0, Math.max(0, now.d - 0.2));
      au.playbackRate = rate; au.play().catch(() => M.toast('ما قدرنا نشغّل التسجيل')); sync();
    },
    seekTo(t) { const [id, s] = t.split(':'); V.play(id, +s); },
    pause() { if (au && !au.paused) au.pause(); },

    setup() {
      V.bind(M.stage.bk); M.on('book-closing', () => V.pause()); M.on('ws-closing', () => V.pause());
      addEventListener('beforeunload', (e) => { if (rec) { e.preventDefault(); e.returnValue = ''; } });
    },
    bind(root) {
      root.addEventListener('pointerdown', (e) => {
        const w = e.target.closest('.vo-w'); if (!w) return; e.preventDefault(); const id = w.closest('.vo').dataset.m, d = +w.closest('.vo').dataset.d || 1;
        const go = (x) => { const r = w.getBoundingClientRect(), k = clamp((x.clientX - r.left) / r.width); w.style.setProperty('--pr', k * 100 + '%'); return k; }; go(e);
        const mv = (x) => go(x), up = (x) => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); V.play(id, go(x) * ((now && now.id === id && now.d) || d)); }; addEventListener('pointermove', mv); addEventListener('pointerup', up);
      });
      root.addEventListener('click', (e) => {
        const b = e.target.closest('[data-v]'); if (!b) return; const v = b.closest('.vo');
        if (b.dataset.v === 'play') rec && rec.id === v.dataset.m ? V.stop() : V.play(v.dataset.m);
        else if (b.dataset.v === 'rate') { rate = RATES[(RATES.indexOf(rate) + 1) % RATES.length]; if (au) au.playbackRate = rate; $$('.vo-s', root).forEach((x) => (x.textContent = '×' + M.ar(rate))); }
        else if (b.dataset.v === 'del') { if (rec && rec.id === v.dataset.m) V.stop(); if (now && now.id === v.dataset.m) V.pause(); const ed = v.closest('.ed'); M.editor.edit(() => { v.remove(); }, ed); M.toast('انحذف التسجيل', 5000, { label: 'تراجع', fn: () => M.app.undo() }); }
      });
      root.addEventListener('keydown', (e) => { if (e.target.closest && e.target.closest('.vo-d') && e.key === 'Enter') { e.preventDefault(); e.target.blur(); } });
      root.addEventListener('focusout', (e) => { const d = e.target.closest && e.target.closest('.vo-d'); if (d) M.editor.save(d.closest('.pg, .doc')); });
    },
  });
  function peaks(l) { if (l.length < 3) return ''; const mx = Math.max(0.02, ...l); let o = ''; for (let i = 0; i < BARS; i++) { const a = Math.floor((i * l.length) / BARS), b = Math.max(a + 1, Math.floor(((i + 1) * l.length) / BARS)); o += Math.round(clamp(Math.max(...l.slice(a, b)) / mx) * 9); } return o; }
  function sync() {
    if (!now) return; const t = au.currentTime, on = !au.paused && !au.ended;
    for (const c of cards(now.id)) { const w = $('.vo-w', c), b = $('.vo-p', c); if (!w) continue; w.style.setProperty('--pr', (now.d ? (t / now.d) * 100 : 0) + '%'); w.setAttribute('aria-valuenow', Math.round(now.d ? (t / now.d) * 100 : 0)); b.innerHTML = M.ic(on ? 'pausef' : 'playf', 20); b.setAttribute('aria-label', on ? 'إيقاف' : 'تشغيل'); $('.vo-n', c).textContent = on || t > 0.1 ? M.clock(t) : M.clock(+c.dataset.d || 0); }
    const L = $$(`.stage .slot [data-t^="${now.id}:"], .ws .doc [data-t^="${now.id}:"]`); let hit = null; if (on) for (const l of L) if (+l.dataset.t.split(':')[1] <= t + 0.3) hit = l; for (const l of L) l.classList.toggle('now', l === hit);
  }
}
