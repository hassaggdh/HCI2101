(() => {
'use strict';

/* ---------- helpers ---------- */
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = {
  get(k, d) { try { const v = localStorage.getItem('sp.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('sp.' + k, JSON.stringify(v)); } catch { } }
};
const chunk = (a, n) => { const o = []; for (let i = 0; i < a.length; i += n) o.push(a.slice(i, i + n)); return o; };
const app = $('#app');
let toastT;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2400); }

const ICON = {
  back: '<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20z"/></svg>',
  chev: '<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M8.59 16.59 13.17 12 8.59 7.41 10 6l6 6-6 6z"/></svg>',
  down: '<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M7.41 8.59 12 13.17l4.59-4.58L18 10l-6 6-6-6z"/></svg>',
  star: '<svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="m12 17.27 6.18 3.73-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z"/></svg>',
  cap: '<svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M5 13.18v4L12 21l7-3.82v-4L12 17zM12 3 1 9l11 6 9-4.91V17h2V9z"/></svg>',
  book: '<svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M21 5c-1.11-.35-2.33-.5-3.5-.5-1.95 0-4.05.4-5.5 1.5-1.45-1.1-3.55-1.5-5.5-1.5S2.45 4.9 1 6v14.65c0 .25.25.5.5.5.1 0 .15-.05.25-.05C3.1 20.45 5.05 20 6.5 20c1.95 0 4.05.4 5.5 1.5 1.35-.85 3.8-1.5 5.5-1.5 1.65 0 3.35.3 4.75 1.05.1.05.15.05.25.05.25 0 .5-.25.5-.5V6c-.6-.45-1.25-.75-2-1m0 13.5c-1.1-.35-2.3-.5-3.5-.5-1.7 0-4.15.65-5.5 1.5V8c1.35-.85 3.8-1.5 5.5-1.5 1.2 0 2.4.15 3.5.5z"/></svg>',
  mark: '<svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M17 3H7c-1.1 0-1.99.9-1.99 2L5 21l7-3 7 3V5c0-1.1-.9-2-2-2"/></svg>',
  plus: '<svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M13 7h-2v4H7v2h4v4h2v-4h4v-2h-4zm-1-5C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2m0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8"/></svg>',
  pen: '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75zM20.71 7.04a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75z"/></svg>',
  cards: '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M18 2H6c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2M6 4h5v8l-2.5-1.5L6 12z"/></svg>',
  quote: '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M4 4h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H8l-5 4V6a2 2 0 0 1 1-2m3 5v2h10V9zm0 4v2h7v-2z"/></svg>',
  ear: '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M12 1a9 9 0 0 0-9 9v7c0 1.66 1.34 3 3 3h3v-8H5v-2c0-3.87 3.13-7 7-7s7 3.13 7 7v2h-4v8h3c1.66 0 3-1.34 3-3v-7a9 9 0 0 0-9-9"/></svg>',
  vol: '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M3 9v6h4l5 5V4L7 9zm13.5 3A4.5 4.5 0 0 0 14 7.97v8.05c1.48-.73 2.5-2.25 2.5-4.02M14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77"/></svg>',
  volbig: '<svg width="52" height="52" viewBox="0 0 24 24" fill="currentColor"><path d="M3 9v6h4l5 5V4L7 9zm13.5 3A4.5 4.5 0 0 0 14 7.97v8.05c1.48-.73 2.5-2.25 2.5-4.02M14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77"/></svg>',
  tr: '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="m12.87 15.07-2.54-2.51.03-.03A17.5 17.5 0 0 0 14.07 6H17V4h-7V2H8v2H1v2h11.17C11.5 7.92 10.44 9.75 9 11.35 8.07 10.32 7.3 9.19 6.69 8h-2c.73 1.63 1.73 3.17 2.98 4.56l-5.09 5.02L4 19l5-5 3.11 3.11zM18.5 10h-2L12 22h2l1.12-3h4.75L21 22h2zm-2.62 7 1.62-4.33L19.12 17z"/></svg>',
  check: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M9 16.2 4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4z"/></svg>'
};

/* ---------- sets ---------- */
const W = window.WORDS;
const SETS = {
  w1000: { id: 'w1000', title: '1000 Common Words', icon: 'star', desc: 'The 1000 most frequently written words in English. Learn these and you can spell roughly 75% of everything written in the language.', intro: 'Ten words per part, most common first. Part 1 is the ten most written words in English.', words: () => W.w1000 },
  ielts: { id: 'ielts', title: 'IELTS Spelling', icon: 'cap', desc: 'The words IELTS candidates get wrong most often. A misspelling costs you the mark in Listening and pulls down your Writing band.', intro: 'Ten words per part. British spellings, as used in IELTS.', words: () => W.ielts },
  w5000: { id: 'w5000', title: '5000 Words', icon: 'book', desc: 'The next 5000 most common words after the first 1000. Together with the 1000, these cover about 90% of written English.', intro: 'Ten words per part, continuing from where the 1000 Common Words stop.', words: () => W.w5000 },
  missed: { id: 'missed', title: 'Your Misspelled Words', icon: 'mark', desc: 'Every word you get wrong in a test is saved here automatically. Come back and drill them until they stick.', intro: 'A word leaves this list the first time you spell it right on the first try here.', words: () => Object.keys(store.get('missed', {})) },
  custom: { id: 'custom', title: 'Custom List', icon: 'plus', desc: 'Add any words you like — a vocabulary list, a name you keep mistyping — and practise them the same three ways.', intro: 'Ten words per part, in the order of your list.', words: () => store.get('custom', []) }
};
const SET_ORDER = ['w1000', 'ielts', 'w5000', 'missed', 'custom'];
const STEPS = [
  { n: 1, name: 'Look & Spell', cls: 's1', icon: 'pen' },
  { n: 2, name: 'Memorise & Spell', cls: 's2', icon: 'cards' },
  { n: 3, name: 'Listen & Spell', cls: 's3', icon: 'ear' }
];
const STEP4 = { n: 4, name: 'Use in Sentences', cls: 's4', icon: 'quote' };
const sentencesFor = (setId, part) => (window.SENT && window.SENT[setId] && window.SENT[setId][part - 1]) || null;
const stepsFor = (setId, part) => sentencesFor(setId, part) ? [...STEPS, STEP4] : STEPS;
const progress = () => store.get('progress', {});
function markDone(setId, part, step, score) {
  const p = progress(); p[setId] = p[setId] || {}; const a = p[setId][part] || [null, null, null]; while (a.length < step) a.push(null);
  a[step - 1] = Math.max(score, a[step - 1] ?? -1); p[setId][part] = a; store.set('progress', p);
}
function addMissed(w) { const m = store.get('missed', {}); m[w] = (m[w] || 0) + 1; store.set('missed', m); }
function removeMissed(w) { const m = store.get('missed', {}); if (w in m) { delete m[w]; store.set('missed', m); } }

/* ---------- success chime (synthesised, ascending three-note sparkle) ---------- */
const FX = {
  ctx: null,
  success() {
    if (!store.get('chime', true)) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      const c = this.ctx = this.ctx || new AC();
      if (c.state === 'suspended') c.resume();
      const t0 = c.currentTime + 0.02;
      const master = c.createGain(); master.gain.value = 0.28; master.connect(c.destination);
      [[784, 0], [1046.5, 0.09], [1318.5, 0.18], [1568, 0.27]].forEach(([f, dt], i, a) => {
        const last = i === a.length - 1, len = last ? 0.9 : 0.35;
        [[1, 1], [2, 0.25], [3, 0.08]].forEach(([mul, amp]) => {
          const o = c.createOscillator(), g = c.createGain();
          o.type = 'sine'; o.frequency.value = f * mul;
          g.gain.setValueAtTime(0.0001, t0 + dt);
          g.gain.exponentialRampToValueAtTime(amp, t0 + dt + 0.012);
          g.gain.exponentialRampToValueAtTime(0.0001, t0 + dt + len);
          o.connect(g); g.connect(master); o.start(t0 + dt); o.stop(t0 + dt + len + 0.05);
        });
      });
    } catch { }
  }
};

/* ---------- speech ---------- */
/* generated clips are kept in IndexedDB so each word/sentence is generated once per device */
const IDB = {
  db: null,
  open() { return this.db || (this.db = new Promise((res, rej) => { const r = indexedDB.open('sp-voice', 1); r.onupgradeneeded = () => r.result.createObjectStore('a'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); })); },
  async get(k) { try { const db = await this.open(); return await new Promise(res => { const q = db.transaction('a').objectStore('a').get(k); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); }); } catch { return null; } },
  async put(k, v) { try { const db = await this.open(); db.transaction('a', 'readwrite').objectStore('a').put({ d: v.d, sr: v.sr }, k); } catch { } }
};

/* ---------- voice: Kokoro 82M (neural, runs in the browser), browser voice as fallback ---------- */
const KOK = {
  st: 'idle', tts: null, p: null, cache: new Map(), q: Promise.resolve(), ctx: null, src: null, lastPct: -1,
  VOICES: {
    'en-US': [['af_heart', 'Heart · US female'], ['af_bella', 'Bella · US female'], ['am_michael', 'Michael · US male'], ['am_fenrir', 'Fenrir · US male']],
    'en-GB': [['bf_emma', 'Emma · UK female'], ['bm_george', 'George · UK male']]
  },
  list() { return this.VOICES[store.get('accent', 'en-US')] || this.VOICES['en-US']; },
  voice() { const l = this.list(), s = store.get('kvoice.' + store.get('accent', 'en-US'), ''); return (l.find(x => x[0] === s) || l[0])[0]; },
  w: null, jobs: new Map(), seq: 0,
  load() {
    if (this.p) return this.p;
    this.st = 'loading';
    this.p = new Promise((res, rej) => {
      let w;
      try { w = new Worker('js/voice-worker.js?v=13', { type: 'module' }); } catch (e) { this.st = 'failed'; return rej(e); }
      this.w = w;
      const fail = e => { this.st = 'failed'; console.warn('Kokoro voice failed, using the browser voice', e); this.jobs.forEach(j => j.rej(e)); this.jobs.clear(); rej(e); };
      w.onerror = e => fail(e.message || 'worker error');
      w.onmessage = ({ data }) => {
        if (data.type === 'log') console.info(data.msg);
        else if (data.type === 'progress') { if (data.pc !== this.lastPct) { this.lastPct = data.pc; toast('Loading the voice… ' + data.pc + '% (first time only)'); } }
        else if (data.type === 'ready') { this.st = 'ready'; res(); }
        else if (data.type === 'failed') fail(data.err);
        else if (data.type === 'audio' || data.type === 'error') {
          const j = this.jobs.get(data.id); if (!j) return; this.jobs.delete(data.id);
          data.type === 'audio' ? j.res({ d: data.d, sr: data.sr }) : j.rej(data.err);
        }
      };
      w.postMessage({ type: 'load' });
    });
    return this.p;
  },
  ids: new Map(),
  clearBackground() {
    // drop queued prefetch jobs (never ones the user asked to hear) before telling the worker
    this.jobs.forEach((j, id) => { if (!j.prio) { this.jobs.delete(id); this.cache.delete(j.k); this.ids.delete(j.k); j.rej('cleared'); } });
    this.w.postMessage({ type: 'clear' });
  },
  prioK: new Set(),
  gen(text, prio) {
    const v = this.voice(), k = v + '|' + text;
    if (prio) this.prioK.add(k);
    if (!this.cache.has(k)) {
      const job = IDB.get(k).then(hit => hit || new Promise((res, rej) => {
        const id = ++this.seq; this.ids.set(k, id);
        this.jobs.set(id, { res, rej, k, prio: this.prioK.has(k) });
        this.w.postMessage({ type: 'gen', id, text, voice: v, prio: this.prioK.has(k) });
      }).then(a => { IDB.put(k, a); return a; }));
      this.cache.set(k, job); job.catch(() => { this.cache.delete(k); this.ids.delete(k); });
      job.finally(() => this.prioK.delete(k));
    } else if (prio && this.jobs.has(this.ids.get(k))) { const id = this.ids.get(k); this.jobs.get(id).prio = true; this.w.postMessage({ type: 'bump', id }); }
    return this.cache.get(k);
  },
  unlock() { try { this.ctx = this.ctx || new (window.AudioContext || window.webkitAudioContext)(); if (this.ctx.state === 'suspended') this.ctx.resume(); } catch { } },
  stop() { const s = this.src; this.src = null; if (s) { s.onended = null; try { s.stop(); } catch { } } },
  async play(text, my) {
    const { d, sr } = await this.gen(text, true);
    if (my !== TTS.token) return false;
    this.unlock(); this.stop(); try { const t = $('#toast'); if (/^Preparing/.test(t.textContent)) t.classList.remove('show'); } catch { }
    const b = this.ctx.createBuffer(1, d.length, sr); b.copyToChannel(d, 0);
    const s = this.ctx.createBufferSource(); s.buffer = b; s.connect(this.ctx.destination); this.src = s;
    return new Promise(r => { s.onended = () => { if (this.src === s) this.src = null; r(true); }; s.start(); });
  }
};

const TTS = {
  ok: 'speechSynthesis' in window, voices: [], token: 0,
  load() { if (!this.ok) return; this.voices = speechSynthesis.getVoices(); },
  bad: /albert|bad news|bahh|bells|boing|bubbles|cellos|deranged|good news|hysterical|jester|organ|superstar|trinoids|whisper|wobble|zarvox|fred|junior|ralph|kathy|eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley|espeak|compact/i,
  pick() {
    const lang = store.get('accent', 'en-US').toLowerCase();
    const all = this.voices.filter(x => /^en[-_]/i.test(x.lang) && !this.bad.test(x.name));
    const ex = all.filter(x => x.lang.replace('_', '-').toLowerCase() === lang), list = ex.length ? ex : all;
    const rank = x => /\bmark\b/i.test(x.name) ? -1 : /natural|neural|online/i.test(x.name) ? 0 : /^google/i.test(x.name) ? 1 : 3;
    return [...list].sort((p, q) => rank(p) - rank(q))[0] || null;
  },
  cycle() {
    const l = KOK.list(), cur = KOK.voice(), i = l.findIndex(x => x[0] === cur), nx = l[(i + 1) % l.length];
    store.set('kvoice.' + store.get('accent', 'en-US'), nx[0]); return nx[1];
  },
  prefetch(list) { KOK.load().then(() => { KOK.clearBackground(); list.forEach(t => KOK.gen(t)); }).catch(() => { }); },
  stopAll() { this.token++; KOK.stop(); try { speechSynthesis.cancel(); } catch { } },
  say(text, cb) { this.speak(text, cb); },
  speak(text, cb) {
    this.stopAll(); const my = this.token; KOK.unlock();
    if (KOK.st === 'failed') return this.browser(text, cb);
    if (KOK.st !== 'ready' && KOK.lastPct < 0) toast('Loading the voice… (first time only)');
    const wait = setTimeout(() => { if (my === this.token && KOK.st === 'ready') toast('Preparing the voice…'); }, 700);
    KOK.load().then(() => KOK.play(text, my)).then(ok => { clearTimeout(wait); if (ok && cb) cb(); })
      .catch(() => { clearTimeout(wait); if (my === this.token) this.browser(text, cb); });
  },
  browser(text, cb) {
    if (!this.ok) { toast('Sound is not supported in this browser'); return; }
    try {
      this.load(); speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text); const v = this.pick(); if (v) u.voice = v;
      u.lang = store.get('accent', 'en-US'); u.rate = 0.85; if (cb) u.onend = cb;
      speechSynthesis.speak(u);
    } catch { }
  }
};
if (TTS.ok) { TTS.load(); speechSynthesis.addEventListener?.('voiceschanged', () => TTS.load()); }

/* ---------- translation ---------- */
const LANGS = { ar: 'Arabic', ur: 'Urdu', tr: 'Turkish', fr: 'French', es: 'Spanish', hi: 'Hindi', id: 'Indonesian' };
const trMem = {};
async function translate(word, lang) {
  const key = lang + '|' + word.toLowerCase();
  if (trMem[key]) return trMem[key];
  const cache = store.get('tr.' + lang, {});
  if (cache[word.toLowerCase()]) return (trMem[key] = cache[word.toLowerCase()]);
  let res = null;
  const local = lang === 'ar' && window.AR && window.AR[word.toLowerCase()];
  if (local) {
    const parts = local.split(/[،؛]/).map(x => x.trim()).filter(Boolean);
    res = { main: parts[0], alts: parts.length > 1 ? [{ pos: '', words: parts.slice(1) }] : [] };
    return (trMem[key] = res);
  }
  try {
    const r = await fetch('https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=' + lang + '&dt=t&dt=bd&q=' + encodeURIComponent(word));
    const d = await r.json();
    const main = (d[0] || []).map(x => x[0]).join('').trim();
    const alts = (d[1] || []).map(x => ({ pos: x[0], words: (x[1] || []).slice(0, 4) })).slice(0, 3);
    if (main) res = { main, alts };
  } catch { }
  if (!res) {
    try {
      const r = await fetch('https://api.mymemory.translated.net/get?q=' + encodeURIComponent(word) + '&langpair=en|' + lang);
      const d = await r.json(); const t = d?.responseData?.translatedText;
      if (t && !/MYMEMORY WARNING/i.test(t)) res = { main: t, alts: [] };
    } catch { }
  }
  if (!res) throw new Error('translate failed');
  trMem[key] = res; cache[word.toLowerCase()] = res; store.set('tr.' + lang, cache);
  return res;
}

function openTranslation(word, hideWord) {
  const prev = document.activeElement;
  const scrim = document.createElement('div'); scrim.className = 'scrim';
  scrim.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-label="Translation">
    <div class="top"><b>${hideWord ? 'Translation' : esc(word)}</b><button class="spk" aria-label="Pronounce">${ICON.vol}</button></div>
    <select aria-label="Language">${Object.entries(LANGS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
    <div class="tr-main" id="trmain">…</div><div class="alts" id="tralts"></div>
    <div class="foot"><button class="close">Close</button></div></div>`;
  document.body.appendChild(scrim);
  const sel = $('select', scrim); sel.value = store.get('lang', 'ar');
  const main = $('#trmain', scrim), alts = $('#tralts', scrim);
  let token = 0;
  async function load() {
    const my = ++token; const lang = sel.value; store.set('lang', lang);
    main.textContent = '…'; main.className = 'tr-main'; alts.innerHTML = '';
    try {
      const r = await translate(word, lang); if (my !== token) return;
      main.textContent = r.main; main.className = 'tr-main' + (lang === 'ar' || lang === 'ur' ? ' ar' : '');
      const rtl = lang === 'ar' || lang === 'ur';
      alts.innerHTML = r.alts.map(a => `<div dir="${rtl ? 'rtl' : 'ltr'}">${a.pos ? `<b>${esc(a.pos)}</b>` : ''}<span class="${rtl ? 'ar' : ''}">${a.words.map(esc).join(' · ')}</span></div>`).join('');
    } catch { if (my !== token) return; main.textContent = 'Could not load'; alts.innerHTML = '<p class="muted">This word needs an internet connection to translate (it is not in the built-in dictionary).</p><button class="btn ghost" id="retry">Try again</button>'; $('#retry', scrim).onclick = load; }
  }
  const close = () => { scrim.remove(); document.removeEventListener('keydown', onKey, true); prev?.focus?.(); $('#answer')?.focus(); };
  function onKey(e) { if (e.key === 'Escape') { e.stopPropagation(); close(); } }
  document.addEventListener('keydown', onKey, true);
  scrim.addEventListener('click', e => { if (e.target === scrim) close(); });
  $('.close', scrim).onclick = close; $('.spk', scrim).onclick = () => TTS.say(word);
  sel.onchange = load; load(); $('.close', scrim).focus();
}

/* ---------- views ---------- */
const nav = h => { location.hash = h; };

function viewHome() {
  document.title = 'Spell — English spelling practice';
  const missed = SETS.missed.words().length;
  app.innerHTML = `<main class="wrap center"><p class="brand">Spell</p><h1 class="title">Spelling sets</h1>
    <p class="sub">Pick a set. Each part is ten words, practised three ways.</p>
    <div class="cards">${SET_ORDER.map((id, n) => { const s = SETS[id]; return `<a class="card" style="--i:${n}" href="#/set/${id}">
      <span class="ico">${ICON[s.icon]}</span><span class="txt"><h3>${s.title}${id === 'missed' && missed ? `<span class="badge">${missed}</span>` : ''}</h3><p>${s.desc}</p></span><span class="chev">${ICON.chev}</span></a>`; }).join('')}</div></main>`;
  window.scrollTo(0, 0);
}

function parseWords(text) {
  const seen = new Set(), out = [];
  (text.match(/[A-Za-z][A-Za-z'’-]*/g) || []).forEach(w => { const k = w.toLowerCase(); if (!seen.has(k)) { seen.add(k); out.push(w.replace(/’/g, "'")); } });
  return out;
}

function viewParts(setId, openIdx) {
  const set = SETS[setId]; if (!set) return nav('#/');
  document.title = set.title + ' — Spell';
  const words = set.words(), parts = chunk(words, 10), prog = progress()[setId] || {};
  let custom = '';
  if (setId === 'custom') {
    custom = `<section class="panel"><h2>Your words</h2>
      <p>Type or paste words (one per line, or separated by commas or spaces), or upload a .txt / .csv file. Everything is saved in this browser.</p>
      <textarea id="ctext" spellcheck="false" placeholder="accommodation&#10;definitely&#10;necessary">${esc(words.join('\n'))}</textarea>
      <div class="row"><button class="btn" id="csave">Save list</button>
      <label class="btn ghost" tabindex="0">Upload file<input id="cfile" type="file" accept=".txt,.csv,.tsv,.text,text/plain,text/csv" hidden></label>
      <button class="btn ghost" id="cclear">Clear</button><span class="muted" id="ccount">${words.length} words</span></div></section>`;
  }
  const list = parts.length ? parts.map((p, i) => {
    const pr = prog[i + 1] || [null, null, null]; const num = i + 1; const steps = stepsFor(setId, num);
    return `<section class="part${openIdx === num ? ' open' : ''}" id="part-${num}" style="--i:${i}">
      <button class="part-head" aria-expanded="${openIdx === num}" data-i="${num}"><span class="main"><b>Part ${num}</b><span class="dots" aria-label="${pr.filter(x => x != null).length} of ${steps.length} steps done">${steps.map(x => `<i class="${pr[x.n - 1] != null ? 'on' : ''}"></i>`).join('')}</span>
      <span class="words">${p.map(esc).join(' · ')}</span></span><span class="chev">${ICON.down}</span></button>
      <div class="steps"><div class="steps-in"><p class="hint">Do these in order — ${steps.map(x => x.n).join(', then ')}.</p>
      ${steps.map(s => `<a class="step ${s.cls}${pr[s.n - 1] != null ? ' done' : ''}" href="#/practice/${setId}/${num}/${s.n}"><span class="n">${pr[s.n - 1] != null ? ICON.check : s.n}</span><span class="si">${ICON[s.icon]}</span><span class="st"><small>STEP ${s.n}</small><span>${s.name}</span></span>${pr[s.n - 1] != null && s.n <= 3 ? `<span class="score">${pr[s.n - 1]}/${p.length}</span>` : ''}<span>${ICON.chev}</span></a>`).join('')}</div></div></section>`;
  }).join('') : `<div class="empty">${setId === 'missed' ? 'No misspelled words yet.<br>Words you get wrong in any test will show up here.' : setId === 'custom' ? 'Your list is empty. Add some words above and press Save.' : 'Nothing here.'}</div>`;
  app.innerHTML = `<main class="wrap"><div class="bar"><a class="iconbtn" href="#/" aria-label="Back">${ICON.back}</a><span class="crumb">${set.title}</span></div>
    <h1 class="title">Select a part<br>to begin</h1><p class="sub">${set.intro}</p>${custom}<div class="parts">${list}</div></main>`;
  app.querySelectorAll('.part-head').forEach(b => b.onclick = () => {
    const part = b.parentElement, was = part.classList.contains('open');
    app.querySelectorAll('.part.open').forEach(x => { x.classList.remove('open'); $('.part-head', x).setAttribute('aria-expanded', 'false'); });
    if (!was) { part.classList.add('open'); b.setAttribute('aria-expanded', 'true'); }
  });
  if (openIdx) { const t = $('#part-' + openIdx); if (t) setTimeout(() => t.scrollIntoView({ block: 'center' }), 0); } else window.scrollTo(0, 0);
  if (setId === 'custom') bindCustom();
}

function bindCustom() {
  const ta = $('#ctext'), count = $('#ccount');
  ta.addEventListener('input', () => count.textContent = parseWords(ta.value).length + ' words');
  $('#csave').onclick = () => { const w = parseWords(ta.value); store.set('custom', w); toast(w.length + ' words saved'); viewParts('custom'); };
  $('#cclear').onclick = () => { if (confirm('Delete your whole custom list?')) { store.set('custom', []); viewParts('custom'); } };
  const file = $('#cfile');
  file.parentElement.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); file.click(); } });
  file.onchange = async () => {
    const f = file.files[0]; if (!f) return;
    try {
      const txt = await f.text(); const merged = parseWords(ta.value + '\n' + txt);
      if (!merged.length) { toast('No English words found in that file'); return; }
      store.set('custom', merged); toast(merged.length + ' words in your list'); viewParts('custom');
    } catch { toast('Could not read that file'); }
  };
}

/* ---------- practice ---------- */
let cleanup = null;
function viewPractice(setId, part, step) {
  const set = SETS[setId], stepInfo = stepsFor(setId, part)[step - 1];
  const words = set && chunk(set.words(), 10)[part - 1];
  if (!words || !stepInfo) return nav('#/set/' + (set ? setId : ''));
  document.title = `${set.title} · Part ${part} · ${stepInfo.name}`;
  if (step === 4) return viewSentences(setId, part, words);
  TTS.prefetch(words);
  const st = { i: 0, firstTry: 0, missed: new Set(), locked: false, memTimer: null };
  const backHref = '#/set/' + setId + '/' + part;
  const auto = () => store.get('auto', true);
  const n = words.length;

  app.innerHTML = `<main class="practice"><div class="bar"><a class="iconbtn" href="${backHref}" aria-label="Back to parts">${ICON.back}</a>
    <span class="crumb"><small>${esc(set.title)} · Part ${part} · </small>${stepInfo.name}</span><span class="spacer"></span>
    <button class="chip" id="accent" title="Accent">${store.get('accent', 'en-US') === 'en-US' ? 'US' : 'UK'}</button>
    <button class="chip" id="voice" title="Change the voice">Voice</button>
    <button class="chip" id="chime" aria-pressed="${store.get('chime', true)}" title="Success chime when you spell a word right">Chime</button>
    <button class="chip" id="auto" aria-pressed="${auto()}" title="Play the word automatically">Auto sound</button></div>
    <div class="prog"><b id="count"></b><div class="track"><i id="bar"></i></div></div><div class="strip" id="strip"></div>
    <div class="stage"><div id="display"></div><div class="reveal" id="reveal"></div>
      <div class="inwrap"><input id="answer" type="text" inputmode="text" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="type then press space or enter" aria-label="Type the word">
      <div class="tools"><button class="tool tr" id="btr">${ICON.tr}<span id="trname"></span></button><button class="tool sp" id="bsp">${ICON.vol}Pronounce</button></div></div></div></main>`;

  const input = $('#answer'), display = $('#display'), reveal = $('#reveal');
  const cur = () => words[st.i];
  $('#trname').textContent = LANGS[store.get('lang', 'ar')];
  $('#voice').onclick = () => { const n = TTS.cycle(); toast('Voice: ' + n); TTS.speak(typeof cur === 'function' ? cur() : 'Hello, this is my voice.'); };
  $('#accent').onclick = e => { const a = store.get('accent', 'en-US') === 'en-US' ? 'en-GB' : 'en-US'; store.set('accent', a); e.currentTarget.textContent = a === 'en-US' ? 'US' : 'UK'; TTS.say(cur()); input.focus(); };
  $('#auto').onclick = e => { const v = !auto(); store.set('auto', v); e.currentTarget.setAttribute('aria-pressed', v); input.focus(); };
  $('#chime').onclick = e => { const v = !store.get('chime', true); store.set('chime', v); e.currentTarget.setAttribute('aria-pressed', v); if (v) FX.success(); input.focus(); };
  $('#bsp').onclick = () => { TTS.say(cur()); input.focus(); };
  $('#btr').onclick = () => { openTranslation(cur(), step === 3); setTimeout(() => $('#trname').textContent = LANGS[store.get('lang', 'ar')], 0); };

  // warm the translation cache for this part so the Arabic button is instant
  const warm = async () => { for (const w of words) { try { await translate(w, store.get('lang', 'ar')); } catch { break; } } };
  warm();

  function drawStrip() {
    $('#strip').innerHTML = words.map((w, k) => `<span class="${k === st.i ? 'cur' : k < st.i ? (st.missed.has(k) ? 'bad' : 'ok') : ''}">${step === 2 && k >= st.i ? '•••' : esc(w)}</span>`).join('');
    if (step === 3) $('#strip').style.visibility = 'hidden';
    $('#count').textContent = `${Math.min(st.i + 1, n)} / ${n}`;
    $('#bar').style.width = (st.i / n * 100) + '%';
  }

  function show() {
    clearTimeout(st.memTimer); st.locked = false; reveal.textContent = '';
    input.value = ''; input.className = ''; input.disabled = false; drawStrip();
    const w = cur();
    if (step === 1) display.innerHTML = `<div class="word">${esc(w)}</div>`;
    if (step === 2) {
      const ms = Math.max(2500, w.length * 450);
      display.innerHTML = `<div class="word" id="w2">${esc(w)}</div><div class="countdown" aria-hidden="true"><i id="cd"></i></div>`;
      const cd = $('#cd'); cd.style.transition = `transform ${ms}ms linear`; requestAnimationFrame(() => requestAnimationFrame(() => cd.style.transform = 'scaleX(0)'));
      st.memTimer = setTimeout(() => { const el = $('#w2'); if (el) { el.textContent = '•'.repeat(w.length); el.classList.add('masked'); } $('.countdown') && ($('.countdown').style.visibility = 'hidden'); }, ms);
    }
    if (step === 3) { display.innerHTML = `<button class="listenbtn" id="lb" aria-label="Play the word again">${ICON.volbig}</button>`; $('#lb').onclick = () => { TTS.say(cur()); input.focus(); }; }
    if (step === 3 || auto()) setTimeout(() => TTS.say(w), 250);
    input.focus();
  }

  function submit() {
    if (st.locked) return;
    const v = input.value.trim().toLowerCase(); if (!v) return;
    const w = cur();
    if (v === w.toLowerCase()) {
      st.locked = true; input.className = 'ok'; input.value = w; FX.success();
      if (!st.missed.has(st.i)) { st.firstTry++; if (setId === 'missed') removeMissed(w); }
      clearTimeout(st.memTimer);
      setTimeout(() => { st.i++; st.i >= n ? finish() : show(); }, 750);
    } else {
      st.missed.add(st.i); addMissed(w);
      input.className = ''; void input.offsetWidth; input.className = 'bad'; input.value = '';
      clearTimeout(st.memTimer);
      if (step === 2) { const el = $('#w2'); if (el) { el.textContent = w; el.classList.remove('masked'); } }
      reveal.innerHTML = step === 1 ? 'Not quite — look at the word and try again' : `Not quite. The word is <b>${esc(w)}</b> — type it to continue`;
      drawStrip(); input.focus();
    }
  }
  input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); submit(); } });
  input.addEventListener('input', () => { if (/\s/.test(input.value)) { const t = input.value.trim(); input.value = t; submit(); } });

  function finish() {
    clearTimeout(st.memTimer);
    markDone(setId, part, step, st.firstTry);
    const missedWords = [...st.missed].map(k => words[k]);
    const hasNext = step < stepsFor(setId, part).length;
    const nextHref = hasNext ? `#/practice/${setId}/${part}/${step + 1}` : backHref;
    const perfect = st.firstTry === n;
    app.innerHTML = `<main class="practice"><div class="bar"><a class="iconbtn" href="${backHref}" aria-label="Back to parts">${ICON.back}</a><span class="crumb"><small>${esc(set.title)} · Part ${part} · </small>${stepInfo.name}</span></div>
      <div class="stage"><div class="results"><p class="sub" style="margin:0">${perfect ? 'Perfect — every word first try' : 'Step complete'}</p><div class="big">${st.firstTry}/${n}</div>
      ${missedWords.length ? `<p class="muted">Words to watch (saved to “Your Misspelled Words”)</p><ul>${missedWords.map(w => `<li><b>${esc(w)}</b><button class="iconbtn" data-say="${esc(w)}" aria-label="Pronounce ${esc(w)}">${ICON.vol}</button></li>`).join('')}</ul>` : ''}
      <div class="row"><a class="btn" id="next" href="${nextHref}">${hasNext ? 'Next: ' + stepsFor(setId, part)[step].name : 'Back to parts'}</a><a class="btn ghost" href="#/practice/${setId}/${part}/${step}" id="again">Try again</a></div></div></div></main>`;
    app.querySelectorAll('[data-say]').forEach(b => b.onclick = () => TTS.say(b.dataset.say));
    $('#again').addEventListener('click', e => { e.preventDefault(); viewPractice(setId, part, step); });
    $('#next').focus();
  }

  cleanup = () => { clearTimeout(st.memTimer); TTS.stopAll(); };
  show();
  window.scrollTo(0, 0);
}


/* ---------- sentences (step 4) ---------- */
function viewSentences(setId, part, words) {
  const set = SETS[setId], sents = sentencesFor(setId, part), info = STEP4;
  const backHref = '#/set/' + setId + '/' + part;
  const re = new RegExp('\\b(' + words.map(w => w.replace(/[^a-z]/gi, '')).join('|') + ')\\b', 'gi');
  const hl = t => esc(t).replace(re, '<mark>$1</mark>');
  document.title = `${set.title} · Part ${part} · ${info.name}`;
  app.innerHTML = `<main class="practice"><div class="bar"><a class="iconbtn" href="${backHref}" aria-label="Back to parts">${ICON.back}</a>
    <span class="crumb"><small>${esc(set.title)} · Part ${part} · </small>${info.name}</span><span class="spacer"></span>
    <button class="chip" id="accent" title="Accent">${store.get('accent', 'en-US') === 'en-US' ? 'US' : 'UK'}</button>
    <button class="chip" id="voice" title="Change the voice">Voice</button></div>
    <h1 class="title" style="font-size:24px;margin:8px 0 4px">5 sentences, 10 words</h1>
    <p class="sub">All ${words.length} words of this part, used in real sentences. Tap a sentence to hear it.</p>
    <div class="wordchips">${words.map(w => `<span>${esc(w)}</span>`).join('')}</div>
    <div class="row sentbar"><button class="btn ghost" id="playall">${ICON.vol} Play all</button><button class="btn ghost" id="blank" aria-pressed="false">Hide the words</button></div>
    <ol class="sents" id="sents">${sents.map((t, i) => `<li style="--i:${i}"><button class="sline" data-i="${i}" aria-label="Play sentence ${i + 1}"><span class="sn">${i + 1}</span><span class="stxt">${hl(t)}</span></button>
      <button class="iconbtn sv" data-tr="${i}" aria-label="Translate sentence ${i + 1}">${ICON.tr}</button></li>`).join('')}</ol>
    <div class="row" style="margin-top:18px"><button class="btn" id="done">Done — back to parts</button></div></main>`;
  let playId = 0;
  TTS.prefetch(sents);
  const say = i => { playId++; TTS.speak(sents[i]); };
  $('#voice').onclick = () => { const n = TTS.cycle(); toast('Voice: ' + n); TTS.speak(typeof cur === 'function' ? cur() : 'Hello, this is my voice.'); };
  $('#accent').onclick = e => { const a = store.get('accent', 'en-US') === 'en-US' ? 'en-GB' : 'en-US'; store.set('accent', a); e.currentTarget.textContent = a === 'en-US' ? 'US' : 'UK'; };
  app.querySelectorAll('.sline').forEach(b => b.onclick = e => { if (e.target.closest('mark') && $('#sents').classList.contains('blank')) { e.target.closest('mark').classList.toggle('rev'); return; } say(+b.dataset.i); });
  app.querySelectorAll('[data-tr]').forEach(b => b.onclick = () => openTranslation(sents[+b.dataset.tr], false));
  $('#blank').onclick = e => { const on = !$('#sents').classList.toggle('blank'); e.currentTarget.setAttribute('aria-pressed', !on); e.currentTarget.textContent = on ? 'Hide the words' : 'Show the words'; app.querySelectorAll('mark.rev').forEach(m => m.classList.remove('rev')); };
  $('#playall').onclick = () => {
    const my = ++playId; const lis = app.querySelectorAll('.sents li');
    const go = i => { lis.forEach(l => l.classList.remove('now')); if (i >= sents.length || my !== playId) return; lis[i].classList.add('now'); TTS.speak(sents[i], () => { if (my === playId) go(i + 1); else lis[i].classList.remove('now'); }); };
    go(0);
  };
  $('#done').onclick = () => { markDone(setId, part, 4, 1); nav(backHref); };
  window.scrollTo(0, 0);
  cleanup = () => { playId++; TTS.stopAll(); };
}

/* ---------- router ---------- */
function route() {
  if (cleanup) { cleanup(); cleanup = null; }
  const h = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  if (h[0] === 'set' && SETS[h[1]]) return viewParts(h[1], parseInt(h[2], 10) || 0);
  if (h[0] === 'practice' && SETS[h[1]]) return viewPractice(h[1], parseInt(h[2], 10), parseInt(h[3], 10));
  viewHome();
}
window.addEventListener('hashchange', route);
route();
})();
