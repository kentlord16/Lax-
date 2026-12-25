import { describe, expect, it } from 'vitest';
import { type AdPlug, AppAds, again } from './admob';

/** A phone with ads on it that do as they're told. */
function phone(consent: object = { status: 'NOT_REQUIRED', canRequestAds: true }) {
  const on: Record<string, ((e?: unknown) => void)[]> = {};
  const log: string[] = [];
  const say = (what: string) => async () => void log.push(what);
  const plug: AdPlug = {
    initialize: say('init'),
    requestConsentInfo: async () => (log.push('consent'), consent as { status: string }),
    showConsentForm: async () => (log.push('form'), { canRequestAds: true }),
    showPrivacyOptionsForm: say('choices'),
    trackingAuthorizationStatus: async () => ({ status: 'notDetermined' }),
    requestTrackingAuthorization: say('track'),
    prepareRewardVideoAd: say('load reward'),
    showRewardVideoAd: say('show reward'),
    prepareInterstitial: say('load between'),
    showInterstitial: say('show between'),
    addListener: (ev, f) => (on[ev] ||= []).push(f),
  };
  const later: [() => void, number][] = [];
  const t = { now: 0 };
  let quiet = 0;
  const ads = new AppAds(plug, { reward: 'r', between: 'b' }, (q) => (quiet += q ? 1 : -1), (f, ms) => later.push([f, ms]), () => t.now);
  const fire = (ev: string) => (on[ev] || []).forEach((f) => f());
  return { ads, log, fire, later, t, quiet: () => quiet };
}
const REW = 'onRewardedVideoAd';

describe('the ads in the app', () => {
  it('asks first, then gets one of each in', async () => {
    const p = phone();
    await p.ads.start();
    expect(p.log).toEqual(['consent', 'track', 'init', 'load reward', 'load between']);
    await p.ads.start();
    expect(p.log.length).toBe(5);
    expect(p.ads.has('reward')).toBe(false);
    p.fire(REW + 'Loaded');
    expect(p.ads.has('reward')).toBe(true);
    expect(p.ads.has('between')).toBe(false);
  });

  it('shows the form where the law wants one, and says so in Settings', async () => {
    const p = phone({ status: 'REQUIRED', isConsentFormAvailable: true, canRequestAds: false, privacyOptionsRequirementStatus: 'REQUIRED' });
    await p.ads.start();
    expect(p.log.slice(0, 2)).toEqual(['consent', 'form']);
    expect(p.log).toContain('load reward');
    expect(p.ads.choices).toBe(true);
  });

  it('leaves it alone if they may not be shown any', async () => {
    const p = phone({ status: 'REQUIRED', isConsentFormAvailable: false, canRequestAds: false });
    await p.ads.start();
    expect(p.log).not.toContain('init');
    expect(p.ads.has('reward')).toBe(false);
  });

  it('pays only for one that was watched, with the sound down while it’s up', async () => {
    const p = phone();
    await p.ads.start();
    const got: boolean[] = [];
    p.fire(REW + 'Loaded');
    p.ads.show('reward', (ok) => got.push(ok));
    expect(p.quiet()).toBe(1);
    p.fire(REW + 'Reward');
    p.fire(REW + 'Dismissed');
    expect(got).toEqual([true]);
    expect(p.quiet()).toBe(0);
    // the next one's on its way, and nobody's earned that yet
    expect(p.log.filter((x) => x === 'load reward').length).toBe(2);
    p.fire(REW + 'Loaded');
    p.ads.show('reward', (ok) => got.push(ok));
    p.fire(REW + 'Dismissed');
    expect(got).toEqual([true, false]);
  });

  it('tells an offer when there’s one to be had, and waits a moment when another offer’s had it', async () => {
    const p = phone();
    await p.ads.start();
    let ready = 0;
    p.ads.when('reward', () => ready++);
    expect(ready).toBe(0);
    p.fire(REW + 'Loaded');
    expect(ready).toBe(1);
    const got: string[] = [];
    p.ads.show('reward', (ok) => got.push('a' + ok));
    p.fire(REW + 'Dismissed');
    // nothing in hand now: this one hangs on for it
    p.ads.show('reward', (ok) => got.push('b' + ok));
    expect(got).toEqual(['afalse']);
    p.fire(REW + 'Loaded');
    p.fire(REW + 'Reward');
    p.fire(REW + 'Dismissed');
    expect(got).toEqual(['afalse', 'btrue']);
    // …and gives up if it never comes
    p.ads.show('reward', (ok) => got.push('c' + ok));
    p.later.filter(([, ms]) => ms === 7000).pop()![0]();
    expect(got).toEqual(['afalse', 'btrue', 'cfalse']);
  });

  it('asks again later when there isn’t one, less and less often, and swaps one that’s gone off', async () => {
    const p = phone();
    await p.ads.start();
    p.fire(REW + 'FailedToLoad');
    p.fire(REW + 'FailedToLoad');
    expect(p.later.length).toBe(1);
    expect(p.later[0][1]).toBe(again(0) * 1000);
    p.later[0][0]();
    p.fire(REW + 'FailedToLoad');
    expect(p.later[1][1]).toBeGreaterThan(p.later[0][1]);
    expect(again(99)).toBe(600);
    p.later[1][0]();
    p.fire(REW + 'Loaded');
    const n = p.log.length;
    p.t.now += 61 * 60e3;
    expect(p.ads.has('reward')).toBe(false);
    expect(p.log.slice(n)).toEqual(['load reward']);
  });
});
