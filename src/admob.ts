// AdMob: the ads when the game's running as an app. The same two kinds as on the web (ads.ts), and the same rules about when.
// One of each is kept loaded, so there's never a wait; a phone that can't get one is asked again later, less and less often.
// Built with VITE_ADMOB_REWARDED / VITE_ADMOB_BETWEEN (see ADS.md). Without them, or without the plugin, there are none.

type Kind = 'reward' | 'between';
export interface Units {
  reward: string;
  between: string;
}
type Heard = (e?: unknown) => void;
/** What we use of `@capacitor-community/admob`. */
export interface AdPlug {
  initialize(o?: object): Promise<void>;
  requestConsentInfo(): Promise<{ status: string; isConsentFormAvailable?: boolean; canRequestAds?: boolean; privacyOptionsRequirementStatus?: string }>;
  showConsentForm(): Promise<{ canRequestAds?: boolean }>;
  showPrivacyOptionsForm(): Promise<void>;
  trackingAuthorizationStatus(): Promise<{ status: string }>;
  requestTrackingAuthorization(): Promise<void>;
  prepareRewardVideoAd(o: object): Promise<unknown>;
  showRewardVideoAd(): Promise<unknown>;
  prepareInterstitial(o: object): Promise<unknown>;
  showInterstitial(): Promise<void>;
  addListener(ev: string, f: Heard): unknown;
}
const EV = {
  reward: { up: 'onRewardedVideoAdLoaded', no: 'onRewardedVideoAdFailedToLoad', bad: 'onRewardedVideoAdFailedToShow', shut: 'onRewardedVideoAdDismissed' },
  between: { up: 'interstitialAdLoaded', no: 'interstitialAdFailedToLoad', bad: 'interstitialAdFailedToShow', shut: 'interstitialAdDismissed' },
};
const EARNED = 'onRewardedVideoAdReward';
/** They go off after an hour. */
const STALE = 50 * 60e3;
/** Seconds before asking again, by how many times it's said no. */
export const again = (n: number) => Math.min(600, 20 * 2 ** n);

interface Slot {
  st: 'none' | 'loading' | 'ready' | 'on';
  at: number;
  no: number;
  /** Somebody wants to know when there's one. */
  wait: (() => void)[];
  /** It's up: what to do when it comes down. */
  done?: (earned: boolean) => void;
  earned: boolean;
}
const slot = (): Slot => ({ st: 'none', at: 0, no: 0, wait: [], earned: false });

export class AppAds {
  private on = false;
  private asked = false;
  private s: Record<Kind, Slot> = { reward: slot(), between: slot() };
  /** Somewhere they have to be able to change their mind about it (Settings). */
  choices = false;

  constructor(
    private p: AdPlug,
    private u: Units,
    /** The sound down while there's one up. */
    private quiet: (on: boolean) => void,
    private later: (f: () => void, ms: number) => unknown = (f, ms) => setTimeout(f, ms),
    private now: () => number = () => performance.now(),
  ) {}

  /** Ask what has to be asked, once, and get the first ones in. */
  async start() {
    if (this.asked) return;
    this.asked = true;
    let ok = true;
    try {
      let c = await this.p.requestConsentInfo();
      this.choices = c.privacyOptionsRequirementStatus === 'REQUIRED';
      if (c.status === 'REQUIRED' && c.isConsentFormAvailable) c = { ...c, ...(await this.p.showConsentForm()) };
      ok = c.canRequestAds !== false;
    } catch {
      // (no form's been set up for the game, or there's no signal: Google shows the plain ones)
    }
    try {
      if ((await this.p.trackingAuthorizationStatus()).status === 'notDetermined') await this.p.requestTrackingAuthorization();
    } catch {
      /* not an iPhone */
    }
    if (!ok) return;
    for (const k of ['reward', 'between'] as Kind[]) {
      const e = EV[k];
      this.p.addListener(e.up, () => this.got(k));
      this.p.addListener(e.no, () => this.missed(k));
      this.p.addListener(e.shut, () => this.down(k, this.s[k].earned));
      this.p.addListener(e.bad, () => this.down(k, false));
    }
    this.p.addListener(EARNED, () => (this.s.reward.earned = true));
    try {
      await this.p.initialize({ maxAdContentRating: 'Teen' });
      this.on = true;
      this.load('reward');
      this.load('between');
    } catch {
      this.asked = false;
    }
  }

  private load(k: Kind) {
    const s = this.s[k];
    if (!this.on || !this.u[k] || s.st === 'loading' || s.st === 'on') return;
    s.st = 'loading';
    s.earned = false;
    const o = { adId: this.u[k], immersiveMode: true };
    (k === 'reward' ? this.p.prepareRewardVideoAd(o) : this.p.prepareInterstitial(o)).catch(() => this.missed(k));
  }
  private got(k: Kind) {
    const s = this.s[k];
    if (s.st !== 'loading') return;
    s.st = 'ready';
    s.at = this.now();
    s.no = 0;
    for (const f of s.wait.splice(0)) f();
  }
  private missed(k: Kind) {
    const s = this.s[k];
    // (it says so twice: once as an event, once as a promise)
    if (s.st !== 'loading') return;
    s.st = 'none';
    this.later(() => this.load(k), again(s.no++) * 1000);
  }
  private down(k: Kind, earned: boolean) {
    const s = this.s[k];
    if (s.st !== 'on') return;
    s.st = 'none';
    this.quiet(false);
    const f = s.done;
    s.done = undefined;
    f?.(earned);
    this.load(k);
  }

  /** Is there one in hand? (One that's been there too long is swapped for a new one.) */
  has(k: Kind): boolean {
    const s = this.s[k];
    if (s.st === 'ready' && this.now() - s.at > STALE) {
      s.st = 'none';
      this.load(k);
    }
    return s.st === 'ready';
  }
  /** Say when there is. */
  when(k: Kind, f: () => void) {
    if (this.has(k)) return f();
    const w = this.s[k].wait;
    w.push(f);
    // (offers on screens that have been and gone)
    if (w.length > 6) w.shift();
  }
  /** Up it goes: `done` hears whether they earned it. */
  show(k: Kind, done: (earned: boolean) => void) {
    if (!this.has(k)) {
      // two offers on one screen and the other one had it: hang on for the next, but not for long
      let went = false;
      const once = (f: () => void) => () => {
        if (went) return;
        went = true;
        f();
      };
      this.when(k, once(() => this.show(k, done)));
      this.later(once(() => done(false)), 7000);
      return;
    }
    const s = this.s[k];
    s.st = 'on';
    s.earned = false;
    s.done = done;
    this.quiet(true);
    (k === 'reward' ? this.p.showRewardVideoAd() : this.p.showInterstitial()).catch(() => this.down(k, false));
  }
  change() {
    void this.p.showPrivacyOptionsForm().catch(() => {});
  }
}
