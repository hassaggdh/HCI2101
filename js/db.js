/* =========================================================
   db.js — التخزين على الجهاز (IndexedDB)
   rows : كل دفتر وكل صفحة سطر لحاله، فالحفظ يكتب الصفحة اللي تغيرت بس
   media: الصور والتسجيلات كملفات، مو نص داخل المذكرة
   rec  : أجزاء التسجيل الشغّال، عشان ما يضيع لو انقفل المتصفح
   ========================================================= */
'use strict';
{
  const mem = { rows: new Map(), media: new Map(), rec: new Map() };
  let dbp = null, lost = false;

  const open = () => (dbp ||= new Promise((ok, bad) => {
    let r;
    try { r = indexedDB.open('mothakerati', 1); } catch (e) { return bad(e); }
    r.onupgradeneeded = () => {
      const d = r.result;
      d.createObjectStore('rows');
      d.createObjectStore('media', { keyPath: 'id' });
      d.createObjectStore('rec', { autoIncrement: true });
    };
    r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); dbp = null; }; ok(r.result); };
    r.onerror = () => bad(r.error);
    r.onblocked = () => bad(new Error('blocked'));
  }));

  /* تنفيذ عملية على مخزن. لو المتصفح يمنع التخزين نشتغل بالذاكرة ونبلّغ المستخدم */
  async function tx(store, mode, fn, alt) {
    if (lost) return alt(mem[store]);
    let d;
    try { d = await open(); } catch (e) { lost = true; M.db.lost = true; M.emit('db-lost'); return alt(mem[store]); }
    return new Promise((ok, bad) => {
      const t = d.transaction(store, mode), out = fn(t.objectStore(store));
      t.oncomplete = () => ok(out && 'result' in out ? out.result : out);
      t.onerror = t.onabort = () => bad(t.error || new Error('tx'));
    });
  }
  const range = (p) => IDBKeyRange.bound(p, p + '\uffff');
  /* التصفح الخاص بالآيفون ما يحفظ ملفات (Blob)، فلو رفضها نحفظ محتواها خام، ونرجّعها ملف وقت القراءة */
  const full = (r) => (r && r.raw ? { ...r, blob: new Blob([r.raw], { type: r.rt }), raw: undefined } : r);
  const file = (store, put, alt, r) => tx(store, 'readwrite', (s) => { put(s, r); }, alt).catch(async (e) => { if (!r.blob) throw e; const q = { ...r, blob: null, raw: await r.blob.arrayBuffer(), rt: r.blob.type }; return tx(store, 'readwrite', (s) => { put(s, q); }, alt); });

  M.db = {
    lost: false,
    get: (k) => tx('rows', 'readonly', (s) => s.get(k), (m) => m.get(k)),
    /* list: [[مفتاح, قيمة]…] والقيمة null تعني حذف */
    write: (list) => tx('rows', 'readwrite', (s) => { for (const [k, v] of list) v == null ? s.delete(k) : s.put(v, k); }, (m) => { for (const [k, v] of list) v == null ? m.delete(k) : m.set(k, M.copy(v)); }),
    async all(prefix) {
      if (lost) return [...mem.rows].filter(([k]) => k.startsWith(prefix)).map(([k, v]) => [k, M.copy(v)]);
      const [ks, vs] = await Promise.all([
        tx('rows', 'readonly', (s) => s.getAllKeys(range(prefix)), (m) => [...m.keys()].filter((k) => k.startsWith(prefix)).sort()),
        tx('rows', 'readonly', (s) => s.getAll(range(prefix)), (m) => [...m.keys()].filter((k) => k.startsWith(prefix)).sort().map((k) => m.get(k))),
      ]);
      return ks.map((k, i) => [k, vs[i]]);
    },
    clear: (prefix) => tx('rows', 'readwrite', (s) => { s.delete(range(prefix)); }, (m) => { for (const k of [...m.keys()]) if (k.startsWith(prefix)) m.delete(k); }),
    media: {
      get: (id) => tx('media', 'readonly', (s) => s.get(id), (m) => m.get(id)).then(full),
      put: (r) => file('media', (s, x) => s.put(x), (m) => { m.set(r.id, r); }, r),
      del: (id) => tx('media', 'readwrite', (s) => { s.delete(id); }, (m) => { m.delete(id); }),
      all: () => tx('media', 'readonly', (s) => s.getAll(), (m) => [...m.values()]).then((L) => L.map(full)),
    },
    rec: {
      add: (r) => file('rec', (s, x) => s.add(x), (m) => { m.set(m.size + 1, r); }, r),
      all: () => tx('rec', 'readonly', (s) => s.getAll(), (m) => [...m.values()]).then((L) => L.map(full)),
      clear: () => tx('rec', 'readwrite', (s) => { s.clear(); }, (m) => { m.clear(); }),
    },
  };
}

/* ---------- الصور والتسجيلات ---------- */
{
  const urls = new Map();
  const MAX = 900_000;                                   // حد المستند في Firestore ميقا، نخلي هامش

  async function shrink(file) {
    let bmp;
    try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
    catch { bmp = await new Promise((ok, bad) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => bad(new Error('image')); im.src = URL.createObjectURL(file); }); }
    const W = bmp.width || bmp.naturalWidth || 800, H = bmp.height || bmp.naturalHeight || 600;
    let k = Math.min(1, 1600 / Math.max(W, H));
    if (k === 1 && file.size < 260_000 && /webp|png|jpe?g/.test(file.type)) return { blob: file, w: W, h: H };
    for (let q = 0.86, i = 0; i < 7; i++, q -= 0.08) {
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(W * k)); c.height = Math.max(1, Math.round(H * k));
      const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(bmp, 0, 0, c.width, c.height);
      let b = await new Promise((r) => c.toBlob(r, 'image/webp', q));
      if (!b || b.type !== 'image/webp') { g.globalCompositeOperation = 'destination-over'; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); b = await new Promise((r) => c.toBlob(r, 'image/jpeg', q)); }
      if (b && b.size <= MAX) return { blob: b, w: c.width, h: c.height };
      if (q < 0.6) k *= 0.8;
    }
    throw new Error('big');
  }

  M.media = {
    MAX,
    async add(blob, extra = {}) {
      const r = { id: M.uid(), t: blob.type || 'application/octet-stream', blob, at: Date.now(), sp: M.S.space, cl: 0, ...extra };
      await M.db.media.put(r);
      urls.set(r.id, URL.createObjectURL(blob));
      return r;
    },
    /* صورة من المستخدم: تُصغَّر وتُضغط قبل الحفظ */
    async image(file) { const { blob, w, h } = await shrink(file); return this.add(blob, { w, h }); },
    async rec(id) {
      let r = await M.db.media.get(id);
      if (!r && M.cloud && M.cloud.fetchMedia) r = await M.cloud.fetchMedia(id);
      return r || null;
    },
    async url(id) {
      if (urls.has(id)) return urls.get(id);
      const r = await this.rec(id);
      if (!r) return null;
      if (!urls.has(id)) urls.set(id, URL.createObjectURL(r.blob));
      return urls.get(id);
    },
    forget(id) { if (urls.has(id)) { URL.revokeObjectURL(urls.get(id)); urls.delete(id); } },
    toData: (blob) => new Promise((ok, bad) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => bad(r.error); r.readAsDataURL(blob); }),
    fromData(u) {
      const m = /^data:([^;,]*)([^,]*),/.exec(u.slice(0, 200)); if (!m) return null;
      const body = u.slice(m[0].length);
      const bin = /base64/.test(m[2]) ? atob(body.replace(/\s/g, '')) : decodeURIComponent(body);
      const b = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i);
      return new Blob([b], { type: m[1] + (/codecs/.test(m[2]) ? m[2].replace(/;base64/, '') : '') || 'image/png' });
    },
  };
}
