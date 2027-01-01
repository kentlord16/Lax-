import { readdirSync, readFileSync } from 'node:fs';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { shared } from './packs';

let up: boolean;
let asked: string[];
beforeEach(() => {
  vi.useFakeTimers();
  up = true;
  asked = [];
  vi.stubGlobal('fetch', async (u: string) => {
    asked.push(u);
    if (!up) throw new TypeError('no network');
    return new Response(u.includes('nowhere') ? 'no' : 'seven', { status: u.includes('nowhere') ? 404 : 200 });
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const five = (b: ArrayBuffer) => b.byteLength;

it('comes down once for everybody', async () => {
  const p = shared('crew', five);
  expect(p.now()).toBe(null);
  expect(await Promise.all([p.get(), p.get()])).toEqual([5, 5]);
  expect(await p.get()).toBe(5);
  expect(p.now()).toBe(5);
  expect(asked.length).toBe(1);
});

it('is sent for again when it never arrived, but not at every turn', async () => {
  up = false;
  const p = shared('crew', five);
  expect(await p.get()).toBe(null);
  up = true;
  expect(await p.get()).toBe(null);
  expect(asked.length).toBe(1);
  await vi.advanceTimersByTimeAsync(5100);
  expect(await p.get()).toBe(5);
  expect(p.now()).toBe(5);
  expect(asked.length).toBe(2);
});

it('is nothing, not a crash, when it’s not there or no good', async () => {
  expect(await shared('nowhere', five).get()).toBe(null);
  const bad = shared('crew', () => {
    throw new Error('bad model file');
  });
  expect(await bad.get()).toBe(null);
});

it('has what’s in it in its address', async () => {
  await shared('crew', five).get();
  expect(asked[0]).toBe(`models/crew.bin?v=${__PACKS__.crew}`);
  expect(Object.keys(__PACKS__).sort()).toEqual(readdirSync('public/models').map((f) => f.replace('.bin', '')).sort());
  for (const v of Object.values(__PACKS__)) expect(v).toMatch(/^[0-9a-f]{8}$/);
  // and everything that's asked for is there
  const names = readdirSync('src/game')
    .filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'))
    .flatMap((f) => [...readFileSync(`src/game/${f}`, 'utf8').matchAll(/= (?:shared|meshes)\('(\w+)'/g)].map((m) => m[1]));
  expect(names.sort()).toEqual(Object.keys(__PACKS__).sort());
});
