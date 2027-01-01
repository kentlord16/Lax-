import { describe, expect, it } from 'vitest';
import type { Look } from '../sim/types';
import { GEAR, gearOf } from './gear';
import { BEARDS, DYES, EYEWEAR, HAIR, HAIRS, N_FACE, PAINTS, TOP, TOPS, crownOf, faceId, fixLook, headgear, putOn, rollLook } from './looks';
import { TEAMS } from './teams';
import { BONES } from '../game/crew3';

const ok = (l: Look) => {
  expect(HAIRS[l.hair]).toBeTruthy();
  expect(TOPS[l.top]).toBeTruthy();
  expect(BEARDS[l.beard]).toBeTruthy();
  expect(EYEWEAR[l.eyes]).toBeTruthy();
  expect(PAINTS[l.paint]).toBeTruthy();
  expect(DYES[l.dye]).toBeDefined();
  expect(l.face).toBeLessThan(N_FACE);
  expect(l.build).toBeGreaterThanOrEqual(0.9);
  expect(l.build).toBeLessThanOrEqual(1.2);
};

describe('looks', () => {
  it('keeps its numbers: saves and online opponents know them by place', () => {
    expect(HAIRS.map((x) => x.name).slice(0, 12)).toEqual(['BALD', 'BUZZ', 'FADE', 'CROP', 'FLAT TOP', 'AFRO', 'LOCKS', 'MOHAWK', 'FLOW', 'CURLS', 'TOP KNOT', 'CORNROWS']);
    expect(TOPS.map((x) => x.id).slice(0, 8)).toEqual(['lid', 'bare', 'cap', 'beanie', 'rag', 'band', 'bucket', 'crown']);
    for (const [k, i] of Object.entries(TOP)) if (k !== 'RING' && k !== 'MONTH') expect(TOPS[i].id, k).toBe(k.toLowerCase());
    // (the ten crews' own come after everybody's, in the crews' order; then what's lying about after hours)
    expect(TOPS.map((x) => x.id).slice(TOP.RING, TOP.MONTH)).toEqual(['binlid', 'dogears', 'hardhat', 'hood', 'horns', 'fedora', 'headlamp', 'cans', 'straw', 'topper', 'nightcap', 'souwester', 'sleepmask', 'rooster']);
    // (and one for every month, January first)
    expect(TOPS.map((x) => x.id).slice(TOP.MONTH)).toEqual(['earflaps', 'halo', 'bowler', 'jester', 'blooms', 'gradcap', 'rocket', 'dropped', 'pencil', 'pumpkin', 'turkey', 'antlers']);
    expect(HAIRS[HAIR.ROWS].name).toBe('CORNROWS');
  });

  it('fixes up whatever an old save or a stranger sends', () => {
    // from before heads were bare: every old haircut turns into a real one, and he keeps his skin
    for (let hair = 0; hair < 4; hair++) for (let s = 0; s < 12; s++) {
      const l = fixLook({ skin: 4, build: 1.05, helmet: 2, gloves: 1, hair }, s);
      ok(l);
      expect([l.skin, l.build, l.helmet, l.gloves]).toEqual([4, 1.05, 2, 1]);
      if (hair === 3) expect(l.beard).toBe(3);
    }
    for (const bad of [null, undefined, {}, { hair: 99, top: 99, beard: -4, face: 7, eyes: 9, paint: 1e9, dye: NaN, build: 40, mass: 12, skin: -1 }, { top: 'x', hair: {} } as unknown as Look]) ok(fixLook(bad as Look, 3));
    const l = fixLook({ skin: 1, build: 1, helmet: 0, gloves: 0, hair: 7, top: 7, beard: 1, face: 2, eyes: 1, paint: 4, dye: 5, mass: -0.5 }, 0);
    expect(fixLook(l, 9)).toEqual(l);
  });

  it('puts the right things on his head', () => {
    const l = fixLook({ skin: 0, build: 1, helmet: 0, gloves: 0, hair: HAIR.LOCKS, top: TOP.CAP, beard: 3, face: 1, eyes: 0, paint: 0, dye: 0 }, 0);
    expect(headgear(l, false)).toEqual({ lid: false, face: 'face_b', on: ['locks_u', 'full_b', 'cap'] });
    expect(headgear({ ...l, top: TOP.BAND }, false).on).toEqual(['locks', 'full_b', 'band']);
    // a bandana over the mouth goes over the beard; a helmet has its own way of doing eyes
    expect(headgear({ ...l, eyes: 2 }, false).on).toEqual(['locks_u', 'cap', 'mask']);
    expect(headgear({ ...l, eyes: 1, top: TOP.LID }, false)).toEqual({ lid: true, face: 'face_b', on: ['locks_u', 'full_b'] });
    // (a beard's cut to fit his face, a moustache fits anybody)
    expect(headgear({ ...l, face: 2, beard: 2 }, false).on).toContain('goat_c');
    expect(headgear({ ...l, face: 2, beard: 4 }, false).on).toContain('tache');
    // and nobody goes in goal without one
    expect(headgear(l, true).lid).toBe(true);
    expect(crownOf({ ...l, top: TOP.CROWN }, false, { c1: '#111111', c2: '#222222' }, '#333333', '#444444')).toBe('#f4bd32');
  });

  it('has a mesh for everything he can have on, near and far', async () => {
    const fs = await import(/* @vite-ignore */ 'node:fs' as string);
    const b: Uint8Array = fs.readFileSync('public/models/crew.bin');
    const head = new TextDecoder().decode(b.subarray(8, 8 + new DataView(b.buffer, b.byteOffset).getUint32(4, true)));
    const pack = JSON.parse(head) as { order: string[]; meshes: { name: string }[] };
    const have = new Set(pack.meshes.map((m) => m.name));
    // (a pack made for other bones than the game's hangs everything on the wrong ones)
    expect(pack.order).toEqual([...BONES]);
    const want = new Set<string>();
    for (const k of ['sk', 'gk']) for (const n of ['_body0', '_body1', '_body2', '_lid0', '_lid1', '_lid2']) want.add(k + n);
    for (const k of ['sk', 'gk']) for (const lv of [0, 1]) want.add('stick_' + k + lv);
    for (const gk of [false, true]) for (let hair = 0; hair < HAIRS.length; hair++) for (let top = 0; top < TOPS.length; top++) for (let beard = 0; beard < BEARDS.length; beard++) for (let eyes = 0; eyes < EYEWEAR.length; eyes++) for (let face = 0; face < N_FACE; face++) {
      const h = headgear({ ...fixLook({}, 1), hair, top, beard, eyes, face }, gk);
      for (const lv of [0, 1, 2]) want.add(h.face + lv);
      for (const n of h.on) for (const lv of [0, 1]) want.add(n + lv);
    }
    expect([...want].filter((n) => !have.has(n))).toEqual([]);
  });

  it('dresses him off the shelf', () => {
    const l = fixLook({ top: 1, eyes: 0, paint: 0 }, 2);
    for (const g of GEAR.filter((q) => q.k === 'face')) expect(faceId(putOn(l, 'face', g.id)), g.name).toBe(g.id);
    for (const g of GEAR.filter((q) => q.k === 'top')) expect(putOn(l, 'top', g.id).top, g.name).toBe(+g.id);
    // everything there is to wear can be got somewhere
    for (let i = 0; i < TOPS.length; i++) expect(gearOf('top', String(i)), TOPS[i].name).toBeTruthy();
    for (let i = 1; i < PAINTS.length; i++) expect(gearOf('face', 'p' + i), PAINTS[i]).toBeTruthy();
    for (let i = 1; i < EYEWEAR.length; i++) expect(gearOf('face', 'e' + i), EYEWEAR[i].name).toBeTruthy();
  });

  it('gives every crew faces of its own', () => {
    const seen = new Set<string>();
    for (const t of TEAMS) for (const p of t.roster) {
      ok(p.look);
      const { hair, top, beard, face, eyes, paint, dye, skin } = p.look;
      seen.add([hair, top, beard, face, eyes, paint, dye, skin].join());
    }
    expect(seen.size).toBeGreaterThan(TEAMS.length * 5);
    let at = 0;
    const r = () => (at = (at * 16807 + 11) % 2147483647) / 2147483647;
    for (let i = 0; i < 300; i++) ok(rollLook(r, { skin: i % 6, build: 1, helmet: 0, gloves: 0 }));
  });
});
