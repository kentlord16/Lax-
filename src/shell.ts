// The phone itself, for when the game's running as an app and not in a browser. Each of these is a Capacitor plugin: used
// if the app was built with it (see STORE.md), quietly skipped if it wasn't. (The buzz in the hand is game/haptics.ts.)
import type { Nudge } from './nudge';

const cap = () => (globalThis as any).Capacitor;
export const native = (): boolean => !!cap()?.isNativePlatform?.();
const plug = (name: string): any => (native() ? cap().Plugins?.[name] || null : null);

/** `@capacitor/local-notifications`: a shout when there's something waiting. */
export const canNudge = () => !!plug('LocalNotifications');
export async function askNudge(): Promise<boolean> {
  try {
    return (await plug('LocalNotifications').requestPermissions()).display === 'granted';
  } catch {
    return false;
  }
}
/** These, and nothing that was planned before. */
export async function setNudges(list: Nudge[]) {
  const p = plug('LocalNotifications');
  if (!p) return;
  try {
    const was = (await p.getPending()).notifications as { id: number }[];
    if (was.length) await p.cancel({ notifications: was.map((q) => ({ id: q.id })) });
    if (list.length) await p.schedule({ notifications: list.map((q) => ({ id: q.id, title: q.title, body: q.body, schedule: { at: new Date(q.at), allowWhileIdle: true } })) });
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
