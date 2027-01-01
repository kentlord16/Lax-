// public/sw.js, run against a made-up network and a made-up phone: what's kept has to be one whole version of the game, whatever happens.
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const AT = 'https://somewhere.example/Lax-/';
const code = readFileSync('public/sw.js', 'utf8');

class Res {
  constructor(
    public body: string,
    public status = 200,
    public type = 'basic',
  ) {}
  get ok() {
    return this.status >= 200 && this.status < 300;
  }
  clone() {
    return new Res(this.body, this.status, this.type);
  }
  async text() {
    return this.body;
  }
  static error() {
    return new Res('', 0, 'error');
  }
}
type Req = { url: string; method: string; mode: string };
const key = (r: string | Req) => (typeof r === 'string' ? r : r.url);

/** What the site's got up, and how it's behaving. */
let site: Record<string, string>;
let net: { down: boolean; slow: number; asked: string[]; break?: string; moved?: boolean };
let kept: Map<string, Res>;
let on: Record<string, (e: unknown) => void>;

const html = (v: string, files: string[]) => `<html><meta name="files" content="${files.join(' ')}">the page, ${v}</html>`;
const version = (v: string) => {
  const files = [`assets/index-${v}.js`, `assets/index-${v}.css`, 'assets/anton-AAAAAAAA.woff2', `models/crew.bin?v=${v}`, 'models/city.bin?v=00000000'];
  // (what hasn't changed between two of them has the same address in both)
  return { files, all: Object.fromEntries([['', html(v, files)], ...files.map((f) => [f.split('?')[0], f.includes(v) ? `as of ${v}` : 'the same as ever'])]) as Record<string, string> };
};
const A = version('1111aaaa');
const B = version('2222bbbb');
/** What the page is given for the first four things it asks for. */
const all = (v: string) => [`as of ${v}`, `as of ${v}`, 'the same as ever', `as of ${v}`];

async function fetched(r: string | Req): Promise<Res> {
  const u = new URL(key(r));
  net.asked.push(u.pathname.replace('/Lax-/', '') + u.search);
  if (net.slow) await new Promise((ok) => setTimeout(ok, net.slow));
  if (net.down || (net.break && u.href.includes(net.break))) throw new TypeError('no network');
  if (net.moved) return new Res('', 0, 'opaqueredirect');
  const hit = site[u.pathname.replace('/Lax-/', '')];
  return hit === undefined ? new Res('not here', 404) : new Res(hit);
}

beforeEach(() => {
  kept = new Map();
  on = {};
  net = { down: false, slow: 0, asked: [] };
  site = A.all;
  const box = {
    match: async (r: string | Req) => kept.get(key(r))?.clone(),
    put: async (r: string | Req, v: Res) => void kept.set(key(r), v.clone()),
    delete: async (r: string | Req) => kept.delete(key(r)),
    keys: async () => [...kept.keys()].map((url) => ({ url })),
  };
  const self = { location: new URL(AT + 'sw.js'), addEventListener: (k: string, f: (e: unknown) => void) => void (on[k] = f), skipWaiting() {}, clients: { claim: async () => {} } };
  new Function('self', 'caches', 'fetch', 'Response', code)(self, { open: async () => box, match: box.match }, fetched, Res);
});

/** Something the page asks for, and everything that sets off. */
async function ask(path: string, mode = 'cors') {
  const more: Promise<unknown>[] = [];
  let said: Promise<Res> | undefined;
  on.fetch({ request: { url: AT + path, method: 'GET', mode }, respondWith: (p: Promise<Res>) => void (said = p), waitUntil: (p: Promise<unknown>) => void more.push(p) });
  const res = await said!.catch(() => null);
  return { body: res?.body ?? null, res, after: () => Promise.all(more) };
}
/** Opening it: the page, what the page needs at once, and a while later "I'm up". */
async function visit(link = '') {
  const p = await ask(link, 'navigate');
  const files = /content="([^"]+)"/.exec(p.body || '')?.[1] || '';
  const got: (string | null)[] = [];
  for (const f of files.split(' ').slice(0, 4)) got.push((await ask(f)).body);
  await p.after();
  return { page: p.body, got, files };
}
async function settle(files: string) {
  const more: Promise<unknown>[] = [];
  on.message({ data: files, waitUntil: (p: Promise<unknown>) => void more.push(p) });
  await Promise.all(more);
}
const play = async (link = '') => {
  const v = await visit(link);
  await settle(v.files);
  return v;
};
const names = () => [...kept.keys()].map((k) => k.replace(AT, '')).sort();

describe('the game kept on the phone', () => {
  it('is all there after the first visit, signal or no signal', async () => {
    // (the first time there's nobody listening till the page is up)
    await settle(A.files.join(' '));
    expect(names()).toEqual(['', ...A.files].sort());
    net.down = true;
    const v = await visit();
    expect(v.page).toContain('1111aaaa');
    expect(v.got).toEqual(all('1111aaaa'));
    // and on a friend's link
    expect((await visit('?ch=abc&f=friend')).page).toContain('1111aaaa');
  });

  it('asks for nothing twice', async () => {
    await play();
    net.asked = [];
    await play();
    expect(net.asked).toEqual(['']);
  });

  it('is the new one the next time there is one, and nothing of the last is left', async () => {
    await play();
    site = B.all;
    const v = await play();
    expect(v.page).toContain('2222bbbb');
    expect(v.got).toEqual(all('2222bbbb'));
    expect(names()).toEqual(['', ...B.files].sort());
  });

  it('doesn’t wait for a bad signal: last time’s goes up, and the new one is there the time after', async () => {
    await play();
    site = B.all;
    vi.useFakeTimers();
    net.slow = 9000;
    const p = ask('', 'navigate');
    await vi.advanceTimersByTimeAsync(2100);
    const v = await p;
    expect(v.body).toContain('1111aaaa');
    // it comes in behind it, and the one being played keeps all of its own
    const late = settle(A.files.join(' '));
    await vi.advanceTimersByTimeAsync(90000);
    await late;
    await v.after();
    vi.useRealTimers();
    for (const f of A.files) expect(names()).toContain(f);
    net.slow = 0;
    net.down = true;
    const next = await visit();
    expect(next.page).toContain('2222bbbb');
    expect(next.got).toEqual(all('2222bbbb'));
  });

  it('stays whole when the new one only half arrives', async () => {
    await play();
    site = B.all;
    net.break = 'crew.bin?v=2222bbbb';
    await play();
    net.break = undefined;
    net.down = true;
    const v = await visit();
    expect(v.page).toContain('1111aaaa');
    expect(v.got).toEqual(all('1111aaaa'));
  });

  it('sits out trouble at the other end, but follows when the site’s moved', async () => {
    await play();
    site = {};
    const v = await play();
    expect(v.page).toContain('1111aaaa');
    expect(names()).toEqual(['', ...A.files].sort());
    net.moved = true;
    expect((await ask('', 'navigate')).res?.type).toBe('opaqueredirect');
  });

  it('puts the last way of keeping it in order', async () => {
    // (what's on the phones of everybody who played before this: no versions on the models, and a page for every link they opened)
    for (const f of ['', '?ch=abc', 'assets/index-0000old0.js', 'models/crew.bin', 'icon.svg']) kept.set(AT + f, new Res(f + ' from before'));
    await play();
    expect(names()).toEqual(['', ...A.files, 'icon.svg'].sort());
  });
});
