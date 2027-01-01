// The game with no signal, and up at once on a phone it's been on before.
//
// Everything built, and every pack of models, has what's in it as part of its address (assets/index-Bi_IK_Z7.js,
// models/crew.bin?v=0a1b2c3d). Those never change, so last time's copy will do. The page itself comes off the network,
// unless that's slow or gone, and carries the names of all it's made of (`files`: vite.config.ts). A new one's kept once
// every one of those is here, and only then does what's left of the last version go: what's on a phone is always one
// whole game, never half of each.
const CACHE = 'concrete-lax-v1';
const HOME = new URL('./', self.location).href;
/** Where a new page waits for the rest of its things. */
const NEXT = HOME + '?next';
/** How long the network gets to come up with the page (ms) before it's last time's. */
const WAIT = 2000;

const home = new URL(HOME).pathname;
const box = () => caches.open(CACHE);
const good = (res) => res.ok && res.type === 'basic';
const built = (u) => u.pathname.startsWith(home + 'assets/') || u.pathname.startsWith(home + 'models/');
/** What's on its way in, so nothing's sent for twice. */
const going = new Map();

async function once(e) {
  const url = e.request.url;
  const c = await box().catch(() => null);
  const hit = c && (await c.match(url, { ignoreVary: true }));
  if (hit) return hit;
  const res = await fetch(e.request);
  if (c && good(res)) {
    going.set(url, c.put(url, res.clone()).catch(() => {}).then(() => going.delete(url)));
    e.waitUntil(going.get(url));
  }
  return res;
}

async function page(e) {
  const c = await box().catch(() => null);
  const last = c && (await c.match(HOME));
  const net = fetch(e.request);
  e.waitUntil(net.then((res) => c && good(res) && c.put(NEXT, res.clone())).catch(() => {}));
  if (!last) return net;
  const res = await Promise.race([net.catch(() => null), new Promise((ok) => setTimeout(ok, WAIT))]);
  // (sent somewhere else is an answer: the site's moved. Only the browser can follow that)
  return res && (res.ok || res.type === 'opaqueredirect') ? res : last;
}

async function rest(e) {
  try {
    const res = await fetch(e.request);
    if (good(res)) {
      const copy = res.clone();
      e.waitUntil(box().then((c) => c.put(e.request, copy)).catch(() => {}));
    }
    return res;
  } catch {
    return (await caches.match(e.request).catch(() => null)) || Response.error();
  }
}

/** The game's up and has what it wanted (main.ts says so, and what it's made of): get the rest in, and clear out. */
async function keep(files) {
  const c = await box();
  const next = (await c.match(NEXT)) || (await fetch(HOME));
  if (!good(next)) return;
  const html = await next.clone().text();
  const all = (/<meta name="files" content="([^"]+)"/.exec(html)?.[1] || '').split(' ').filter(Boolean).map((f) => new URL(f, HOME).href);
  for (const f of all) {
    await going.get(f);
    if (await c.match(f, { ignoreVary: true })) continue;
    const res = await fetch(f);
    if (!good(res)) return;
    await c.put(f, res);
  }
  await c.put(HOME, next);
  await c.delete(NEXT);
  // (somebody who's in the last one because the new one was late might still want something out of it)
  if (!all.length || !html.includes(`content="${files}"`)) return;
  for (const k of await c.keys()) {
    const u = new URL(k.url);
    if (!all.includes(k.url) && (built(u) || (u.search && u.pathname === home))) await c.delete(k);
  }
}

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('message', (e) => typeof e.data === 'string' && e.waitUntil(keep(e.data).catch(() => {})));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== self.location.origin) return;
  const front = e.request.mode === 'navigate' && (u.pathname === home || u.pathname === home + 'index.html');
  e.respondWith((front ? page : built(u) ? once : rest)(e));
});
