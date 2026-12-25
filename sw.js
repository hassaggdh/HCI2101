/* =========================================================
   sw.js — الموقع يفتح بدون نت
   الشبكة أول، فأي تحديث ترفعه يوصل مباشرة. لو ما فيه نت (أو بطيء مرة) نفتح آخر نسخة.
   ما نلمس إلا ملفات مذكرتي. المشاريع الثانية بنفس المستودع (hajj، spelling…) تمر عادي.
   ========================================================= */
'use strict';
const NAME = 'mz-1', ROOT = new URL('./', self.location).pathname, SDK = 'https://www.gstatic.com/firebasejs/';
const rest = (u) => (u.origin === self.location.origin && u.pathname.startsWith(ROOT) ? u.pathname.slice(ROOT.length) : null);
const mine = (u) => { const p = rest(u); return p !== null && /^(|index\.html|manifest\.webmanifest|(css|js|art|fonts)\/.+)$/.test(p); };
const key = (u) => (/^(|index\.html)$/.test(rest(u)) ? new URL(ROOT, u).href : u.origin + u.pathname);

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => { for (const k of await caches.keys()) if (k.startsWith('mz-') && k !== NAME) await caches.delete(k); await self.clients.claim(); })()));

/* أول زيارة: الصفحة ترسل لنا الملفات اللي حمّلتها، ونحفظها عشان الزيارة الجاية */
self.addEventListener('message', (e) => {
  if (!e.data || !Array.isArray(e.data.keep)) return;
  e.waitUntil(caches.open(NAME).then((c) => Promise.all(e.data.keep.map((x) => new URL(x, self.location)).filter((u) => mine(u) || u.href.startsWith(SDK)).map(async (u) => { const k = u.href.startsWith(SDK) ? u.href : key(u); if (!(await c.match(k))) try { const r = await fetch(u.href); if (r.ok) await c.put(k, r); } catch { /* المرة الجاية */ } }))));
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return; const u = new URL(e.request.url), sdk = u.href.startsWith(SDK);
  if (sdk) return e.respondWith(first(u.href, e.request)); if (!mine(u)) return;
  e.respondWith(/^fonts\//.test(rest(u)) ? first(key(u), e.request) : net(u));
});
/* ما تتغير أبداً: المحفوظ أول */
async function first(k, req) { const c = await caches.open(NAME), hit = await c.match(k); if (hit) return hit; const r = await fetch(req); if (r.ok) c.put(k, r.clone()); return r; }
async function net(u) {
  const c = await caches.open(NAME), k = key(u), old = await c.match(k);
  const go = fetch(u.href, { cache: 'no-cache' }).then((r) => { if (r.ok) c.put(k, r.clone()); return r; });
  if (!old) return go; go.catch(() => {});
  return Promise.race([go.then((r) => (r.ok ? r : old)), new Promise((ok) => setTimeout(() => ok(old), 3500))]).catch(() => old);
}
