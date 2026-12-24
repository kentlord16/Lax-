// A second copy of the save. localStorage is quick and it's what the game runs on, but browsers do throw it out now and
// then, so every change goes into IndexedDB as well (and the phone's own store, in the app), and that's where a lost one
// is looked for.
import { keepNative, keptNative } from './shell';

const KEY = 'save';
let db: Promise<IDBDatabase> | null = null;
const open = () =>
  (db ??= new Promise<IDBDatabase>((ok, no) => {
    const r = indexedDB.open('concrete-lax', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
    r.onblocked = () => no(new Error('blocked'));
  }));

let next: string | null = null;
let timer = 0;
/** Put this by. Only the last of a flurry gets written. */
export function keep(json: string) {
  if (typeof window === 'undefined') return;
  next = json;
  timer ||= window.setTimeout(flush, 1200);
}
function flush() {
  clearTimeout(timer);
  timer = 0;
  const v = next;
  next = null;
  if (v === null) return;
  keepNative(KEY, v);
  if (typeof indexedDB === 'undefined') return;
  open()
    .then((d) => void d.transaction('kv', 'readwrite').objectStore('kv').put(v, KEY))
    .catch(() => (db = null));
}
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => document.hidden && flush());

/** The last one put by, if there is one. */
export async function kept(): Promise<string | null> {
  const n = await keptNative(KEY);
  if (n) return n;
  if (typeof indexedDB === 'undefined') return null;
  try {
    const d = await open();
    return await new Promise((ok) => {
      const r = d.transaction('kv').objectStore('kv').get(KEY);
      r.onsuccess = () => ok(typeof r.result === 'string' ? r.result : null);
      r.onerror = () => ok(null);
    });
  } catch {
    return null;
  }
}

let asked = false;
/** Ask the browser not to throw it out when it's short of room. (Firefox puts a box up for this, so it isn't asked.) */
export function holdOn() {
  if (asked || typeof navigator === 'undefined' || /firefox/i.test(navigator.userAgent)) return;
  asked = true;
  void navigator.storage?.persist?.().catch(() => {});
}
