/* =========================================================
   cloud.js — الحساب والمزامنة (Firebase)
   كل شي ينحفظ على الجهاز أول، وبعدها يطلع لحسابك:
     notebooks/{uid}            حقل v2: كل النص والرسم مضغوط
     notebooks/{uid}/media/{id} الصور والتسجيلات، كل وحدة بمستند
     notes/{uid}                مستند الموقع القديم. نقرأ منه بس، ولا نكتب عليه أبدًا
   لو قواعد Firestore ما تسمح بالمجلد الثاني، الصور تدخل بالمستند الأول لين يمتلي،
   والباقي يبقى على الجهاز ونبلّغك (شوف firestore.rules).
   الدمج درس درس: الأحدث يكسب، ولو الجهازين عدّلوا نفس الدرس نحتفظ بالنسختين.
   ========================================================= */
'use strict';
{
  const BASE = 'https://www.gstatic.com/firebasejs/12.12.1/';
  const CFG = { apiKey: 'AIzaSyBHGxP7CzjpXh2cHrFin0EKSG42KVR4qpw', authDomain: 'my-notes-app-b21a8.firebaseapp.com', projectId: 'my-notes-app-b21a8', storageBucket: 'my-notes-app-b21a8.firebasestorage.app', messagingSenderId: '783787952283', appId: '1:783787952283:web:9542387d58ce488bd25e3e' };
  const LIMIT = 1_000_000, PART = 900_000, SOUND = 15_000_000, OLD = 'pro_arabic_notes_v1';
  let A, F, auth, db, off = null, chain = Promise.resolve(), offOld = null, oldFirst = null, ready = false, busy = false, again = false, n = 0, blocked = false, inlineKeys = [], inline = {}, newName = '', upBusy = false, oldState = null, oldMedia = null, brought = [];
  const dev = M.pref.get('dev', null) || (() => { const d = M.uid(); M.pref.set('dev', d); return d; })();
  const ref = () => F.doc(db, 'notebooks', C.user.uid), mref = (id) => F.doc(db, 'notebooks', C.user.uid, 'media', id);

  const C = (M.cloud = {
    user: null, state: 'guest', waiting: false, lost: 0, reach: null,
    set(s) { if (C.state !== s) { C.state = s; M.emit('cloud', s); } },
    async init() {
      C.waiting = !!M.pref.get('uid', null); if (C.waiting) C.set('load');
      try { const [a, b, c] = await Promise.all(['app', 'auth', 'firestore'].map((x) => import(`${BASE}firebase-${x}.js`))); A = b; F = c; const app = a.initializeApp(CFG); auth = A.getAuth(app); db = F.getFirestore(app); C.reach = true; }
      catch { C.reach = false; C.waiting = false; C.set(M.S.space === 'guest' ? 'guest' : 'offline'); M.emit('cloud', C.state); addEventListener('online', () => C.init(), { once: true }); return; }
      A.onAuthStateChanged(auth, (u) => (chain = chain.then(() => (u ? enter(u) : leave())).catch((e) => console.error(e))));
    },
    async sign(kind, email, pass, name) {
      if (!A) throw Object.assign(new Error('x'), { code: 'auth/network-request-failed' });
      if (kind === 'reset') return A.sendPasswordResetEmail(auth, email);
      if (kind !== 'up') return A.signInWithEmailAndPassword(auth, email, pass);
      newName = name || ''; const r = await A.createUserWithEmailAndPassword(auth, email, pass);
      if (name) { await A.updateProfile(r.user, { displayName: name }).catch((e) => console.warn(e)); if (C.user) C.user.name = name; } return r;
    },
    async out() { M.emit('settle'); await M.store.flush(); if (ready) { push.cancel(); await send(); } if (A) await A.signOut(auth); else { M.pref.set('uid', null); await leave(); } },
    fetchMedia,
    now: () => { push.cancel(); return send(); },
  });

  /* ---------- دخول وخروج ---------- */
  async function enter(u) {
    if (C.user && C.user.uid === u.uid) return; C.user = { uid: u.uid, email: u.email, name: u.displayName || newName }; newName = ''; ready = false;
    if (M.S.space !== u.uid) {
      /* اللي كتبته بدون حساب يدخل حسابك (الأمثلة لا) */
      await M.store.flush(); const g = M.S.space === 'guest' ? { b: Object.values(M.S.books).filter((b) => !b.demo), s: Object.values(M.S.shelves), p: { ...M.S.pages } } : null;
      await M.store.load(u.uid);
      if (g && g.b.length) { for (const s of g.s) if (g.b.some((b) => b.shelf === s.id)) { M.S.shelves[s.id] = s; M.store.shelf(s); brought.push(s.id); } for (const b of g.b) { for (const id of [...b.pages, ...binned(b)]) { M.S.pages[id] = g.p[id]; M.store.page(g.p[id], false); } M.S.books[b.id] = b; M.store.book(b); } await M.store.flush(); await M.db.clear('guest|'); }
    }
    M.pref.set('uid', u.uid); M.pref.set('guest', null); C.waiting = !Object.keys(M.S.books).length; C.set('load'); M.emit('user', C.user); listen();
    setTimeout(() => { if (C.waiting && !ready) { C.waiting = false; M.emit('remote', []); } }, 9000);
  }
  async function leave() {
    const had = C.user || M.S.space !== 'guest'; if (off) off(); if (offOld) offOld(); off = offOld = null; C.user = null; ready = false; C.waiting = false; M.pref.set('uid', null); inline = {}; inlineKeys = []; oldState = oldMedia = null; blocked = false; brought = [];
    if (had) { await M.app.desk(); await M.store.load('guest'); }
    C.set('guest'); M.emit('user', null);
  }

  /* ---------- استقبال ---------- */
  function listen() {
    if (off) off(); const uid = C.user.uid; let q = Promise.resolve();
    /* مستند الموقع القديم: أول قراءة ننتظرها، وأي تعديل يجي منه بعدها ينزل ككتاب */
    if (offOld) offOld(); oldState = oldMedia = null;
    oldFirst = new Promise((ok) => {
      setTimeout(ok, 7000);
      offOld = F.onSnapshot(F.doc(db, 'notes', uid), (s) => { if (!C.user || C.user.uid !== uid) return; oldState = (s.exists() && s.data().state) || null; oldMedia = null; ok(); if (ready) q = q.then(async () => { if (C.user && C.user.uid === uid && await legacy()) { M.emit('remote', []); push(); } }).catch((e) => console.error(e)); }, () => ok());
    });
    off = F.onSnapshot(ref(), (s) => { q = q.then(() => (C.user && C.user.uid === uid ? take(s) : null)).catch((e) => { console.error(e); C.set('err'); }); },
      (e) => { console.error(e); C.waiting = false; C.set(e.code === 'permission-denied' ? 'err' : 'offline'); M.emit('remote', []); });
  }
  async function take(s) {
    /* بدون نت يرجّع Firestore «ما فيه مستند». ما نصدقه، وإلا كتبنا فوق شغل جهازك الثاني */
    if (s.metadata && s.metadata.fromCache && !s.exists()) { C.set('offline'); return; }
    M.emit('settle'); const d = (s.exists() && s.data()) || {}, v = d.v2; let hit = { ids: [], more: false };
    if (v && v.dev === dev && v.n === n && ready) { if (!busy && !again) C.set('ok'); return; }
    inline = d.m || {}; inlineKeys = Object.keys(inline);
    if (v) hit = merge(await unpack(v)); else hit.more = Object.values(M.S.books).length > 0;
    if (!ready) await oldFirst; if (await legacy()) hit.more = true; if (brought.length && sameShelf()) hit.more = true;
    const first = !ready; ready = true; C.waiting = false;
    if (first || hit.ids.length) M.emit('remote', hit.ids);
    if (hit.more) push(); else { C.set('ok'); if (first) media(); }
  }

  /* مجلد دخل من «بدون حساب» وبحسابك مجلد بنفس الاسم: كتبه تروح للي عندك، فما يتكرر */
  function sameShelf() {
    let k = 0; for (const id of brought) { const s = M.S.shelves[id], o = s && M.store.shelves().find((x) => x.id !== id && !brought.includes(x.id) && x.title.trim() === s.title.trim()); if (!o) continue; for (const b of Object.values(M.S.books)) if (b.shelf === id) { b.shelf = o.id; M.store.book(b); } M.store.dropShelf(s); k++; }
    brought = []; return k;
  }

  /* مذكرات النسخة القديمة: من السحابة أو من هذا المتصفح، الأحدث منهما */
  async function legacy() {
    const read = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
    let mine = read(`${OLD}_${C.user.uid}`); const cloud = oldState;
    if (!M.stampOf(mine) && !M.stampOf(cloud)) try { if (!localStorage.getItem('pro_arabic_notes_migrated')) { mine = read(OLD); localStorage.setItem('pro_arabic_notes_migrated', C.user.uid); } } catch { /* */ }
    const best = M.stampOf(cloud) > M.stampOf(mine) ? cloud : mine || cloud, t = M.stampOf(best), was = M.S.legacy || 0; if (t <= was) return false;
    const k = await M.migrate(best, { after: was }); M.S.legacy = t; M.store.meta(); if (k) M.emit('migrated', { n: k, again: !!was }); return true;
  }

  /* ---------- الدمج ----------
     وحدة الدمج هي الدرس: لو تغيّر بجهاز واحد ناخذ نسخته كاملة. لو تغيّر بالجهازين،
     الأحدث يبقى مكانه، والثاني ينحفظ درس لحاله جنبه، فما يضيع كلام. */
  const binned = (b) => (b.bin || []).flatMap((x) => x.pages), ups = (X) => { const o = {}; for (const id in X.pages) o[id] = X.pages[id].up; return o; };
  /* مقارنة ما يهمها ترتيب الحقول */
  const canon = (x, k) => (k === 'w' ? [...(x || [])].sort((a, b) => (a.id < b.id ? -1 : 1)) : x), flat = (x) => (Array.isArray(x) ? x.map(flat) : x && typeof x === 'object' ? Object.keys(x).sort().filter((k) => x[k] !== undefined).map((k) => [k, flat(canon(x[k], k))]) : x);
  const lite = ({ up, ...b }) => { void up; return JSON.stringify(flat(b)); };
  function groups(X, b) { const g = {}; for (const id of [...b.pages, ...binned(b)]) { const p = X.pages[id]; if (p) (g[p.l] ||= []).push(p); } return g; }
  const says = (L) => M.norm(L.map((p) => M.store.text(p)).join(' ')).replace(/\s+/g, ''), solid = (L) => L.some((p) => !M.store.blank(p));
  const newest = (L) => Math.max(0, ...L.map((p) => p.up));

  function joinWords(a = [], z = [], gone) { const m = new Map(a.map((w) => [w.id, w])); for (const w of z) { const o = m.get(w.id); if (!o || (w.u || w.at) > (o.u || o.at)) m.set(w.id, w); } return [...m.values()].filter((w) => !gone[w.id]).sort((x, y) => x.at - y.at); }
  function joinBook(win, lose, gone) {
    const out = win.lessons.map((l) => ({ ...l })), bin = new Map([...(lose.bin || []), ...(win.bin || [])].map((x) => [x.id, x]));
    lose.lessons.forEach((l, i) => {
      const o = out.find((x) => x.id === l.id); if (o) { if (l.up > o.up) Object.assign(o, { t: l.t, st: l.st, up: l.up }); o.w = joinWords(o.w, l.w, gone); return; }
      const b = bin.get(l.id); if (gone[l.id] || (b && b.trash >= l.up)) return; const near = lose.lessons[i - 1], k = near ? out.findIndex((x) => x.id === near.id) : -1; out.splice(near && k < 0 ? out.length : k + 1, 0, { ...l });
    });
    const b = { ...win, lessons: out.filter((l) => !gone[l.id] && !(bin.has(l.id) && bin.get(l.id).trash > l.up)) }; for (const l of b.lessons) bin.delete(l.id); for (const id of [...bin.keys()]) if (gone[id]) bin.delete(id);
    if (bin.size) b.bin = [...bin.values()]; else delete b.bin; return b;
  }
  function merge(R) {
    const L = M.S, S = M.store, ids = new Set(), sy = M.pref.get('sy.' + L.space, {}); let more = false;
    for (const id in R.gone || {}) if (!L.gone[id] || R.gone[id] > L.gone[id]) L.gone[id] = R.gone[id]; for (const id in L.gone) if (!(R.gone || {})[id]) more = true;
    /* المجلدات: الأحدث */
    for (const id in R.shelves || {}) { const a = L.shelves[id], b = R.shelves[id]; if (L.gone[id] >= b.up) { more = true; continue; } if (!a || b.up > a.up) { L.shelves[id] = b; S.shelf(b, false); ids.add(id); } else if (a.up > b.up) more = true; }
    for (const id in L.shelves) { if (L.gone[id] >= (L.shelves[id].up || 0)) { delete L.shelves[id]; S.put('s', id); ids.add(id); } else if (!(R.shelves || {})[id]) more = true; }
    const wipe = (b) => { for (const p of [...b.pages, ...binned(b)]) { delete L.pages[p]; S.put('p', p); } delete L.books[b.id]; S.put('b', b.id); ids.add(b.id); }, put = (p) => { L.pages[p.id] = p; S.page(p, false); ids.add(p.id); };
    for (const id of new Set([...Object.keys(R.books || {}), ...Object.keys(L.books)])) {
      const a = L.books[id], b = (R.books || {})[id]; if (a && a.demo) continue;
      if (!b) { if (L.gone[id] >= a.up) wipe(a); else more = true; continue; }
      if (L.gone[id] >= Math.max(b.up, a ? a.up : 0)) { more = true; if (a) wipe(a); continue; }
      if (!a) { for (const p of [...b.pages, ...binned(b)]) if (R.pages[p]) put(R.pages[p]); L.books[id] = b; S.book(b, false); ids.add(id); continue; }
      const gl = groups(L, a), gr = groups(R, b), win = b.up > a.up ? b : a, B = joinBook(win, win === b ? a : b, L.gone), order = {}, spare = [];
      for (const lid of new Set([...Object.keys(gl), ...Object.keys(gr)])) {
        const x = gl[lid] || [], y = gr[lid] || [], fresh = (g, o) => g.some((p) => p.up > (sy[p.id] || 0)) || o.some((p) => sy[p.id] && !g.some((q) => q.id === p.id)); let take = x;
        if (!x.length) take = y; else if (y.length && JSON.stringify(x.map((p) => [p.id, p.up])) !== JSON.stringify(y.map((p) => [p.id, p.up]))) {
          const mine = fresh(x, y), his = fresh(y, x); if (!mine) take = y; else if (his) {
            /* الجهازين عدّلوا: لو الكلام نفسه (رسم أو ورقة لاصقة) ندمج صفحة صفحة، وإلا نحتفظ بالنسختين */
            const tx = says(x), ty = says(y);
            if (tx === ty && x.length === y.length) take = x.map((p, i) => (y[i].up > p.up ? y[i] : p)); else { take = newest(y) > newest(x) ? y : x; const lost = take === x ? y : x; if (solid(lost) && !says(take).includes(says(lost))) spare.push([lid, lost]); }
          }
        }
        order[lid] = take.map((p) => p.id); for (const p of take) if (L.pages[p.id] !== p) put(p); for (const p of x) if (!take.some((q) => q.id === p.id)) { delete L.pages[p.id]; S.put('p', p.id); ids.add(p.id); }
      }
      B.pages = B.lessons.flatMap((l) => order[l.id] || []); if (B.bin) B.bin = B.bin.map((x) => ({ ...x, pages: order[x.id] || x.pages }));
      for (const [lid, lost] of spare) {
        const i = B.lessons.findIndex((l) => l.id === lid), l = B.lessons[i], n = { ...(l || {}), id: M.uid(), t: ((l && l.t) || 'درس') + ' (نسخة من جهاز ثاني)', w: [], at: Date.now(), up: Date.now() }; B.lessons.splice(i + 1, 0, n);
        const mine = lost.map((p, k) => { const c = { ...M.copy(p), id: M.uid(), l: n.id, up: Date.now() }; if (!k) c.html = c.html.replace(/^<h1 class="ttl">.*?<\/h1>/, `<h1 class="ttl">${M.esc(n.t)}</h1>`); put(c); return c.id; }); const at = B.pages.indexOf((order[lid] || []).at(-1)); B.pages.splice(at + 1, 0, ...mine);
        setTimeout(() => M.toast(`«${(l && l.t) || 'درس'}» تعدّل من جهازين، وحفظنا النسختين جنب بعض`, 7000), 600);
      }
      const now = lite(B); if (now !== lite(win)) B.up = Math.max(a.up, b.up) + 1; if (now !== lite(b)) more = true;
      if (now !== lite(a) || B.up !== a.up) { L.books[id] = B; S.book(B, false); ids.add(id); }
      if (B.pages.some((p) => !R.pages[p] || R.pages[p].up !== L.pages[p].up)) more = true;
    }
    L.legacy = Math.max(L.legacy || 0, R.legacy || 0); S.meta(); S.repair(); M.pref.set('sy.' + L.space, ups(R)); return { ids: [...ids], more };
  }

  /* ---------- إرسال ---------- */
  async function pack() {
    const S = M.S, keep = (o) => Object.fromEntries(Object.entries(o).filter(([, x]) => !x.demo)), body = { v: 2, books: keep(S.books), pages: {}, shelves: S.shelves, gone: S.gone, legacy: S.legacy || 0 };
    for (const id in body.books) for (const p of [...body.books[id].pages, ...binned(body.books[id])]) if (S.pages[p]) body.pages[p] = S.pages[p];
    const raw = new TextEncoder().encode(JSON.stringify(body)); let z = raw, k = 'j';
    if (window.CompressionStream) { z = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()); k = 'd'; }
    return { z, k, ups: ups(body) };
  }
  async function unpack(v) {
    let u = v.z.toUint8Array(); if (v.k === 'd') u = new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
    const o = JSON.parse(new TextDecoder().decode(u)); for (const id in o.pages) o.pages[id].html = M.clean(o.pages[id].html || '', { own: true }); return o;
  }
  const push = M.debounce(() => send(), 1800);
  M.on('changed', () => { if (!C.user) return; if (ready) { C.set('busy'); push(); } });

  async function send() {
    if (!C.user || !ready) return; if (busy) { again = true; return; } busy = true; again = false; C.set('busy'); const uid = C.user.uid;
    try {
      const { z, k, ups: u } = await pack(); n = Date.now(); let room = LIMIT - z.length - 4000;
      const data = { v2: { z: F.Bytes.fromUint8Array(z), k, dev, n, at: n }, updatedAt: new Date() };
      if (z.length > LIMIT) { C.set('full'); return; }
      if (blocked) data.m = await small(room);
      await Promise.race([F.setDoc(ref(), data, { merge: true }), M.wait(14000).then(() => { throw Object.assign(new Error('slow'), { code: 'unavailable' }); })]);
      if (C.user && C.user.uid === uid) { M.pref.set('sy.' + uid, u); C.set(C.lost ? 'part' : 'ok'); media(); }
    } catch (e) { console.warn(e); C.set(e.code === 'permission-denied' ? 'err' : /invalid-argument|resource-exhausted/.test(e.code || '') ? 'full' : 'offline'); if (C.state === 'offline') setTimeout(() => C.user && C.state === 'offline' && push(), 20000); }
    finally { busy = false; if (again) push(); }
  }
  addEventListener('online', () => { if (C.user && ready) push(); }); addEventListener('offline', () => { if (C.user) C.set('offline'); });

  /* ---------- الصور والتسجيلات ---------- */
  async function media() {
    if (!C.user || upBusy) return; upBusy = true; const uid = C.user.uid;
    try {
      const use = M.store.mediaIds(); let lost = 0;
      for (const id of use) {
        const r = await M.db.media.get(id); if (!r || r.cl === 1) continue; if (!C.user || C.user.uid !== uid) return;
        if (r.blob.size > SOUND) { lost++; continue; } if (blocked) { if (!inlineKeys.includes(id) && !old(id)) lost++; continue; }
        const buf = new Uint8Array(await r.blob.arrayBuffer()), parts = Math.max(1, Math.ceil(buf.length / PART));
        try { for (let k = 0; k < parts; k++) await F.setDoc(mref(id + (k ? '_' + k : '')), { t: r.t, w: r.w || 0, h: r.h || 0, d: r.d || 0, at: r.at || 0, n: parts, b: F.Bytes.fromUint8Array(buf.slice(k * PART, (k + 1) * PART)) }); r.cl = 1; await M.db.media.put(r); }
        catch (e) { if (e.code === 'permission-denied') { blocked = true; push(); lost++; } else { lost++; break; } }
      }
      if (lost !== C.lost) { C.lost = lost; M.emit('cloud', C.state); } if (C.state === 'ok' && lost) C.set('part'); else if (C.state === 'part' && !lost) C.set('ok');
      if (!blocked) sweep(use);
    } finally { upBusy = false; }
  }
  /* الأصغر أول، لين يمتلي المستند */
  async function small(room) {
    const out = {}, L = []; for (const id of M.store.mediaIds()) { if (old(id)) continue; const r = await M.db.media.get(id); if (r && r.cl !== 1) L.push(r); } L.sort((a, b) => a.blob.size - b.blob.size); let lost = 0;
    for (const r of L) { if (r.blob.size + 400 > room) { lost++; continue; } room -= r.blob.size + 400; out[r.id] = { t: r.t, w: r.w || 0, h: r.h || 0, d: r.d || 0, b: F.Bytes.fromUint8Array(new Uint8Array(await r.blob.arrayBuffer())) }; }
    const keep = Object.keys(out); for (const id of inlineKeys) if (!(id in out)) out[id] = F.deleteField(); inlineKeys = keep; C.lost = lost; return out;
  }
  /* ملفات ما عادت مستخدمة ولها أكثر من أسبوع */
  let swept = false;
  async function sweep(use) { if (swept) return; swept = true; for (const r of await M.db.media.all()) if (r.cl === 1 && r.sp === M.S.space && !use.has(r.id) && Date.now() - r.at > 7 * 864e5) { try { await F.deleteDoc(mref(r.id)); await M.db.media.del(r.id); } catch { return; } } }

  /* صور النسخة القديمة موجودة أصلاً داخل حقل state، فما نرفعها مرتين */
  function old(id) {
    if (!oldState || id[0] !== 'h') return null; if (!oldMedia) { oldMedia = new Map(); for (const s of oldState.subjects || []) for (const m of String(s.body || '').matchAll(/src="(data:[^"]+)"/g)) oldMedia.set(M.mediaHash(m[1]), m[1]); } return oldMedia.get(id) || null;
  }
  const asking = new Map(), miss = new Map();
  function fetchMedia(id) {
    if (asking.has(id)) return asking.get(id); if (Date.now() - (miss.get(id) || 0) < 3500) return Promise.resolve(null);
    const job = (async () => {
      const make = async (d, u) => { const r = { id, t: d.t, w: d.w, h: d.h, d: d.d, at: d.at || Date.now(), sp: M.S.space, cl: inline[id] ? 2 : 1, blob: new Blob(u, { type: d.t }) }; await M.db.media.put(r); return r; };
      if (inline[id] && inline[id].b) return make(inline[id], [inline[id].b.toUint8Array()]);
      const o = old(id); if (o) try { const b = M.media.fromData(o); if (!/^image/.test(b.type)) return M.media.add(b, { id, cl: 2 }); const m = await M.media.image(b), r = { ...m, id, cl: 2 }; await M.db.media.put(r); await M.db.media.del(m.id); M.media.forget(m.id); return r; } catch { return null; }
      if (!C.user || !F) return null;
      try { const s = await F.getDoc(mref(id)); if (!s.exists()) return null; const d = s.data(), u = [d.b.toUint8Array()]; for (let k = 1; k < (d.n || 1); k++) { const p = await F.getDoc(mref(id + '_' + k)); if (!p.exists()) return null; u.push(p.data().b.toUint8Array()); } return await make(d, u); } catch { return null; }
    })().then((r) => { asking.delete(id); if (!r) miss.set(id, Date.now()); return r; }); asking.set(id, job); return job;
  }
}
