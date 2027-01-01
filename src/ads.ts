// Ads: the game's only income, so they are placed where they cost the player least.
//
// The web build uses Google's Ad Placement API (H5 Games Ads: `adBreak` / `adConfig`), switched on by
// building with VITE_ADSENSE_CLIENT=ca-pub-... (see ADS.md). Without it there are no ads at all, and the
// rewarded offers don't show. `?adtest` on the URL (or a dev build) puts a stand-in ad card in their place
// so the flow can be seen and tested before an account exists.
//
// Rules the game keeps, whatever the network would allow:
// - never during play, never in a player's first three games, never straight after they quit a game
// - a between-games ad at most every third finished game and never inside 3 minutes of the last ad
// - rewarded ads are always the player's choice, and pay something worth the 30 seconds

import { AppAds, type AdPlug } from './admob';
import { audio } from './game/audio';
import { native, plug } from './shell';
import { save } from './store';

/** `came`: false if there wasn't one after all. */
type Done = (ok: boolean, came?: boolean) => void;
type Info = { breakStatus?: string };
type Placement = {
  type: 'reward' | 'next' | 'start' | 'pause' | 'browse' | 'preroll';
  name: string;
  beforeAd?: () => void;
  afterAd?: () => void;
  beforeReward?: (show: () => void) => void;
  adViewed?: () => void;
  adDismissed?: () => void;
  adBreakDone?: (i: Info) => void;
};

const env = (import.meta as any).env || {};
/** (The web's ads aren't allowed inside an app, and the app's don't run on the web.) */
const CLIENT: string = native() ? '' : env.VITE_ADSENSE_CLIENT || '';
const SLOT: string = env.VITE_ADSENSE_SLOT || '';
const TEST = typeof location !== 'undefined' && /[?&]adtest\b/.test(location.search);
/** No account yet: a stand-in card, only for a dev build or `?adtest`. */
const MOCK = !CLIENT && (!!env.DEV || TEST);

let api: ((o: Placement) => void) | null = null;
let loaded = false;
let busy = false;
let lastAd = 0;
let gamesSince = 0;
let ups = 0;

const UNITS = { reward: env.VITE_ADMOB_REWARDED || '', between: env.VITE_ADMOB_BETWEEN || '' };
/** The app's, if it was built with some. */
const app: AppAds | null = (UNITS.reward || UNITS.between) && plug('AdMob') ? new AppAds(plug('AdMob') as AdPlug, UNITS, (on) => quiet(on)) : null;

/** Is anything going to show? The rewarded buttons hide when not. */
export const adsOn = () => !!app || !!CLIENT || MOCK;

/** The app's have to be asked about first (Google's form where the law wants one, Apple's question on an iPhone), and nobody
 *  should be asked anything before they know whether they like the game. */
export function readyAds() {
  if (save.stats.games >= 2) void app?.start();
}
/** Is there something they can change their mind about, and somewhere to do it? */
export function adChoices(open = false): boolean {
  if (open) app?.change();
  return !!app?.choices;
}

/** Load the ad script once, early. Nothing happens without a client id. */
export function initAds() {
  if (!CLIENT || api) return;
  const w = window as any;
  w.adsbygoogle = w.adsbygoogle || [];
  api = (o) => w.adsbygoogle.push(o);
  const s = document.createElement('script');
  s.async = true;
  s.crossOrigin = 'anonymous';
  s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(CLIENT)}`;
  s.setAttribute('data-ad-client', CLIENT);
  if (TEST) s.setAttribute('data-adbreak-test', 'on');
  s.setAttribute('data-ad-frequency-hint', '180s');
  s.onload = () => (loaded = true);
  document.head.appendChild(s);
  (w.adsbygoogle as any[]).push({ preloadAdBreaks: 'on', sound: 'on' });
}

const quiet = (on: boolean) => {
  busy = on;
  if (on) ups++;
  audio.hush(on);
  if (!on) lastAd = performance.now();
};

/** Is one on its way, or up? The phone's own BACK has to wait too. */
export const adComing = () => !!document.querySelector('.adhold');

/** From the press to the end of the advert there's nothing else to press: a page that's been left can't be paid, and a second
 *  tap would start the next game underneath it. `free`: what to do if none comes. */
function hold(free: () => void = () => {}): () => void {
  const el = document.createElement('div');
  el.className = 'adhold';
  el.textContent = 'ONE SECOND…';
  document.body.appendChild(el);
  const off = () => el.parentNode?.removeChild(el);
  const t0 = performance.now();
  const give = () => (off(), free());
  // (a thumb that can reach this has no advert over it)
  el.addEventListener('pointerdown', () => performance.now() - t0 > 4000 && give());
  setTimeout(() => el.isConnected && !busy && give(), 9000);
  return off;
}
const held = (play: (done: Done) => void) => (done: Done) => {
  const off = hold();
  const n = ups;
  play((ok) => (off(), done(ok, ups > n)));
};

/**
 * A rewarded ad, if one is ready: `onReady(play)` is called with a function that plays it,
 * which the caller puts behind its own button. `play(done)` reports whether they watched to the end.
 */
export function rewarded(name: string, onReady: (play: (done: Done) => void) => void) {
  if (busy) return;
  if (app) return app.when('reward', () => onReady(held((done) => app.show('reward', done))));
  if (MOCK) return onReady(held((done) => mockAd(name, true, done)));
  if (!api) return;
  let cb: Done | null = null;
  const fin = (ok: boolean) => {
    const f = cb;
    cb = null;
    f?.(ok);
  };
  api({
    type: 'reward',
    name,
    beforeAd: () => quiet(true),
    afterAd: () => quiet(false),
    beforeReward: (show) =>
      onReady(
        held((done) => {
          cb = done;
          show();
        }),
      ),
    adViewed: () => fin(true),
    adDismissed: () => fin(false),
    adBreakDone: () => fin(false),
  });
}

/** A finished game: counts toward the between-games ad. */
export function gamePlayed() {
  gamesSince++;
}

/** A natural break (leaving the results screen): maybe an ad, then `then`. Always calls `then`. */
export function between(name: string, then: () => void) {
  const due = save.stats.games >= 3 && gamesSince >= 3 && performance.now() - lastAd > 180_000;
  // an ad blocker leaves the script unloaded: then there is nothing to wait for
  if (busy || !due || (app ? !app.has('between') : !MOCK && !(api && loaded))) return then();
  gamesSince = 0;
  let went = false;
  const go = () => {
    if (went) return;
    went = true;
    off();
    then();
  };
  const off = hold(go);
  if (app) return app.show('between', go);
  if (MOCK) return mockAd(name, false, go);
  api!({ type: 'next', name, beforeAd: () => quiet(true), afterAd: () => quiet(false), adBreakDone: go });
  // adBreakDone always comes; this is only a guard against a network that never answers
  setTimeout(() => {
    if (!busy) go();
  }, 4000);
}

/** A display slot for a menu (never in play). Empty without a slot id, a dashed box under `?adtest`. */
export function bannerSlot(): HTMLElement | null {
  if (CLIENT && SLOT) {
    const box = document.createElement('div');
    box.className = 'adslot';
    const ins = document.createElement('ins');
    ins.className = 'adsbygoogle';
    ins.style.cssText = 'display:block;width:100%;height:60px';
    ins.setAttribute('data-ad-client', CLIENT);
    ins.setAttribute('data-ad-slot', SLOT);
    ins.setAttribute('data-ad-format', 'horizontal');
    ins.setAttribute('data-full-width-responsive', 'false');
    box.appendChild(ins);
    requestAnimationFrame(() => {
      try {
        ((window as any).adsbygoogle = (window as any).adsbygoogle || []).push({});
      } catch {
        box.remove();
      }
    });
    return box;
  }
  if (!MOCK || !TEST) return null;
  const box = document.createElement('div');
  box.className = 'adslot mock';
  box.textContent = 'AD SPACE';
  return box;
}

/** The stand-in: a card with a countdown, a close button, and the outcome. */
function mockAd(name: string, reward: boolean, done: Done) {
  quiet(true);
  const len = reward ? 5 : 3;
  const ov = document.createElement('div');
  ov.className = 'adcard';
  ov.innerHTML = `<div><small>${reward ? 'REWARDED AD' : 'AD BREAK'} · ${name}</small><b>YOUR SPONSOR HERE</b><span class="t">${len}</span><button class="x">✕</button></div>`;
  document.body.appendChild(ov);
  let t = len;
  const end = (ok: boolean) => {
    clearInterval(iv);
    ov.remove();
    quiet(false);
    done(ok);
  };
  const iv = setInterval(() => {
    t--;
    (ov.querySelector('.t') as HTMLElement).textContent = t > 0 ? String(t) : '✔';
    if (t <= 0) end(true);
  }, 1000);
  (ov.querySelector('.x') as HTMLElement).onclick = () => end(!reward);
}

if (env.DEV)
  (window as any).__ads = {
    due() {
      gamesSince = 9;
      lastAd = -1e9;
    },
  };
