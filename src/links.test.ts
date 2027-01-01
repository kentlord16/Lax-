import { describe, expect, it, vi } from 'vitest';
import { linkParts, placeOf } from './links';
import { planNudges } from './nudge';

describe('links that open the game on something', () => {
  it('reads the web kind and the app kind the same way', () => {
    expect(linkParts('https://somewhere.example/Lax-/?go=party').get('go')).toBe('party');
    expect(linkParts('concretelax://party').get('go')).toBe('party');
    expect(linkParts('CONCRETELAX://Party/').get('go')).toBe('Party');
    expect(placeOf(linkParts('CONCRETELAX://Party/').get('go'))).toBe('party');
    expect(linkParts('concretelax://?ch=abc&f=def').get('ch')).toBe('abc');
    expect(linkParts('concretelax://rapid?rf=xyz').get('rf')).toBe('xyz');
    expect(linkParts('concretelax://rapid?rf=xyz').get('go')).toBe('rapid');
  });
  it('takes no notice of anything else', () => {
    for (const u of ['', 'party', 'concretelax:party', 'concretelax://nowhere', 'https://party/', 'mailto:a@b.example']) expect(placeOf(linkParts(u).get('go'))).toBe('');
    expect(placeOf('constructor')).toBe('');
    expect(placeOf('today')).toBe('today');
    expect(placeOf('DUEL')).toBe('duel');
    expect(placeOf(null)).toBe('');
  });
  it('one of a friend’s that’s been cut short is owned up to', async () => {
    vi.stubGlobal('localStorage', { getItem: () => null, setItem() {} });
    vi.stubGlobal('location', { origin: 'https://somewhere.example', pathname: '/Lax-/' });
    const st = await import('./store');
    const whole = st.barrageLink({ id: 'abcd1234', n: 'SAM', s: 77, p: 4200 });
    expect(st.takeLink(linkParts(whole))).toBe(true);
    expect([st.takeCutShort(), st.takeBarrageDare()?.p]).toEqual([false, 4200]);
    // (the end of it's gone, and so is who sent it)
    expect(st.takeLink(linkParts(whole.slice(0, -40)))).toBe(true);
    expect([st.takeCutShort(), st.takeBarrageDare()]).toEqual([true, null]);
    expect(st.takeCutShort()).toBe(false);
    // and there's nothing wrong with one that's only somewhere to go
    expect(st.takeLink(linkParts('concretelax://party'))).toBe(true);
    expect([st.takeCutShort(), st.takeGo()]).toEqual([false, 'party']);
    expect(st.takeLink(linkParts('https://somewhere.example/Lax-/?utm=abc'))).toBe(false);
    vi.unstubAllGlobals();
  });
  it('a reminder on the phone opens what it was about', () => {
    const now = new Date(2026, 5, 10, 12).getTime();
    const l = planNudges({ now, crates: 2, crate: 0, streak: 3, today: true, crew: 'Us', foe: 'Alley Rats', po: { final: true, foe: 'Ghosts', last: now + 4 * 86400e3 } });
    expect(l.length).toBeGreaterThan(3);
    for (const n of l) if (n.go) expect(placeOf(n.go)).toBe(n.go);
    expect(l.find((n) => /FINAL/.test(n.title))!.go).toBe('league');
    expect(l.find((n) => /^DAY/.test(n.title))!.go).toBe('rapid');
  });
});
