// A thump in the hand. Android browsers have navigator.vibrate; iPhones only feel it through the native shell's
// Haptics plugin (`npm i @capacitor/haptics`), which is picked up here if the app was built with it.

interface Plug {
  impact(o: { style: 'LIGHT' | 'MEDIUM' | 'HEAVY' }): Promise<void>;
}

const plug = (): Plug | null => {
  const C = (globalThis as any).Capacitor;
  return C?.isNativePlatform?.() ? C.Plugins?.Haptics || null : null;
};

/** How hard a buzz of this many milliseconds ought to land. */
export const weight = (ms: number): 'LIGHT' | 'MEDIUM' | 'HEAVY' => (ms <= 14 ? 'LIGHT' : ms <= 40 ? 'MEDIUM' : 'HEAVY');

/** One length, or on/off/on/off lengths, the way navigator.vibrate takes them. */
export function thump(ms: number | number[]) {
  try {
    const h = plug();
    if (!h) {
      navigator.vibrate?.(ms);
      return;
    }
    const list = typeof ms === 'number' ? [ms] : ms;
    let at = 0;
    list.forEach((n, i) => {
      if (i % 2 === 0) {
        const go = () => void h.impact({ style: weight(n) }).catch(() => {});
        if (at) setTimeout(go, at);
        else go();
      }
      at += n;
    });
  } catch {
    /* nothing to shake */
  }
}
