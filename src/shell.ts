// The phone itself, for when the game's running as an app and not in a browser. Each of these is a Capacitor plugin: used
// if the app was built with it (see STORE.md), quietly skipped if it wasn't. (The buzz in the hand is game/haptics.ts.)
import type { Nudge } from './nudge';

const cap = () => (globalThis as any).Capacitor;
export const native = (): boolean => !!cap()?.isNativePlatform?.();
export const platform = (): 'android' | 'ios' | 'web' => (native() ? cap().getPlatform?.() || 'web' : 'web');
export const plug = (name: string): any => (native() ? cap().Plugins?.[name] || null : null);

/** Where the game is on the web: what a link sent from inside the app has to point at. */
const SITE: string = (import.meta as any).env?.VITE_SITE || 'https://kentlord16.github.io/Lax-/';
export const site = () => (native() ? SITE : location.origin + location.pathname);

/** `@capacitor/splash-screen`: the title's up, down it comes. */
export const splashDown = () => void plug('SplashScreen')?.hide?.({ fadeOutDuration: 260 })?.catch?.(() => {});

/** Our own, in both apps (scripts/phone): is there a game on? While there is the screen stays lit, because a long wind-up on a face-off isn't
 *  somebody who's gone to bed, and an Android lets a thumb run in from the edge of the glass without taking it for the way back. Anywhere
 *  else the phone goes by its own rules: left on a table with a page up, it'd be lit till it was flat. */
export const gameOn = (on: boolean) => void plug('GameOn')?.turn?.({ on })?.catch?.(() => {});

/** `@capacitor/app`: the BACK an Android has (ui/back.ts says what it does), and out of the way without shutting it. */
export const onBack = (f: () => void) => void plug('App')?.addListener?.('backButton', f);
export const leave = () => void plug('App')?.minimizeApp?.()?.catch?.(() => {});

/** The same plugin: something of the phone's own has come down over the game (an iPhone's Control Center, a question from Apple). The page
 *  isn't told: as far as it knows it's still being looked at. */
export const onCovered = (f: () => void) => void plug('App')?.addListener?.('appStateChange', (e: { isActive?: boolean }) => e?.isActive || f())?.catch?.(() => {});

/** And again: a link of ours that opened the app, or arrived while it was up (`concretelax://party`; links.ts reads it). */
export function onLink(f: (url: string) => void) {
  const app = plug('App');
  let last = '';
  // (one that starts the app can be told to us twice)
  const take = (url?: string) => {
    if (!url || url === last) return;
    last = url;
    setTimeout(() => (last = ''), 8000);
    f(url);
  };
  void app?.addListener?.('appUrlOpen', (e: { url?: string }) => take(e?.url))?.catch?.(() => {});
  void app?.getLaunchUrl?.()?.then?.((e?: { url?: string }) => take(e?.url), () => {});
}

/** `@capacitor/local-notifications`: a shout when there's something waiting. */
export const canNudge = () => !!plug('LocalNotifications');
export async function askNudge(): Promise<boolean> {
  try {
    return (await plug('LocalNotifications').requestPermissions()).display === 'granted';
  } catch {
    return false;
  }
}
/** They've tapped one: whatever it was about. */
export const onNudge = (f: (go: string) => void) =>
  void plug('LocalNotifications')?.addListener?.('localNotificationActionPerformed', (e: { notification?: { extra?: { go?: string } } }) => f(e?.notification?.extra?.go || ''))?.catch?.(() => {});
/** These, and nothing that was planned before. */
export async function setNudges(list: Nudge[]) {
  const p = plug('LocalNotifications');
  if (!p) return;
  try {
    const was = (await p.getPending()).notifications as { id: number }[];
    if (was.length) await p.cancel({ notifications: was.map((q) => ({ id: q.id })) });
    if (list.length) await p.schedule({ notifications: list.map((q) => ({ id: q.id, title: q.title, body: q.body, schedule: { at: new Date(q.at), allowWhileIdle: true }, extra: q.go ? { go: q.go } : undefined })) });
  } catch {
    /* turned off in the phone's own settings */
  }
}

/** `@capacitor-community/in-app-review`: the phone's own five stars. It decides whether to show them. */
export const canRate = () => !!plug('InAppReview');
export const askRating = () => void plug('InAppReview')?.requestReview?.().catch?.(() => {});

/** `@capacitor/preferences`: somewhere the phone backs up with everything else. */
export const keepNative = (key: string, value: string) => void plug('Preferences')?.set?.({ key, value })?.catch?.(() => {});
export async function keptNative(key: string): Promise<string | null> {
  try {
    return (await plug('Preferences')?.get?.({ key }))?.value ?? null;
  } catch {
    return null;
  }
}

/**
 * The phone's own scoreboards (what goes on them: boards.ts). `@bavrk/capacitor-game-center` on an iPhone, where the ids are
 * ours; `@openforge/capacitor-game-connect` on an Android, where Google hands them out: copy them in here from the Play Console.
 */
const PLAY_IDS: Record<string, string> = {};
const center = () => plug('GameCenter');
const games = () => plug('CapacitorGameConnect');
export const hasBoards = () => !!(center() || games());
/** Apple wants this done as the game opens. `on` hears how it went, and again if they sign in or out later. */
export async function signIn(on: (ok: boolean) => void) {
  try {
    const c = center();
    if (c) {
      void c.addListener?.('signedIn', (s: { signedIn: boolean }) => on(!!s.signedIn))?.catch?.(() => {});
      on(!!(await c.signIn()).signedIn);
    } else if (games()) {
      await games().signIn();
      on(true);
    }
  } catch {
    on(false);
  }
}
/** True once it's up there. */
export async function sendScore(id: string, value: number, ids = PLAY_IDS): Promise<boolean> {
  try {
    if (center()) await center().submitScore({ leaderboard: id, value });
    else if (games() && ids[id]) await games().submitScore({ leaderboardID: ids[id], totalScoreAmount: value });
    else return false;
    return true;
  } catch {
    return false;
  }
}
export async function sendStickers(list: string[], ids = PLAY_IDS): Promise<boolean> {
  try {
    if (center()) await center().reportAchievements({ ids: list });
    else if (games()) for (const id of list.filter((q) => ids[q])) await games().unlockAchievement({ achievementID: ids[id] });
    else return false;
    return true;
  } catch {
    return false;
  }
}
/** Up they come, over the top of the game. */
export function openBoards(what: 'scores' | 'stickers', id = '') {
  const quiet = (p?: Promise<void>) => void p?.catch?.(() => {});
  if (center()) quiet(center().show(what === 'stickers' ? { view: 'achievements' } : id ? { leaderboard: id } : { view: 'leaderboards' }));
  else if (games()) quiet(what === 'stickers' ? games().showAchievements() : games().showLeaderboard({ leaderboardID: PLAY_IDS[id] || '' }));
}
