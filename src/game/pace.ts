// How often a picture's drawn, and what to do when they come too slowly: in a game, over the city and in the clip theatre.

/** `on`: every other one, for a battery that's got to last. `all`: as many as the screen can show. */
export const SAVER = { on: false, all: false };

/** Is another one due, `ms` after the last? A screen that shows 120 a second gets 60: twice the pictures is twice the heat, and a hot phone's
 *  a slow one ten minutes later. (One that shows 90 gets 90: half of that looks jerky.) BEST and SMOOTH, asked for by hand, mean all of them. */
export const due = (ms: number) => ms <= 0 || ms >= (SAVER.on ? 26 : SAVER.all ? 0 : 10);

/** What's been found out about this phone. `held`: it shows 30 a second whatever's in them, as an iPhone does to save its battery.
 *  `ask`: how long (ms) till it's worth finding out again. */
export const PHONE = { held: false, ask: 0 };
/** How many pictures are left out to find that out. */
const OUT = 6;

/** Keeps an eye on how long pictures take, and says when it's time for plainer ones. */
export class Watch {
  private raw = PHONE.held ? 33.3 : 16.7;
  private avg = 16.7;
  private slow = 0;
  private fast = 0;
  private long = 0;
  private out = 0;
  private gap = 99;
  constructor(private wait = 1500) {}

  /** `ms` since the last picture; `more`: there's something left to do without. Back comes what to do about it:
   *  - `slow`: over 21 ms for a good while. Time for a plainer one.
   *  - `skip`: leave this one out. Plainer pictures only help if it's us that's slow, and a phone that's holding everybody to 30 a second looks
   *    just the same. So half a dozen go by with nothing drawn: if they're still a thirtieth of a second apart, it isn't us.
   *  - `lost`: five on end took over a quarter of a second each. It's never going to manage: the plainest there is, now. (One's a phone call, or
   *    whatever was being put together behind a wipe.)
   *  - `fast`: there's been time to spare for eight seconds. */
  see(ms: number, more = true): '' | 'slow' | 'skip' | 'lost' | 'fast' {
    PHONE.ask -= ms;
    if (this.out) {
      // (the first two still had the last picture to wait for)
      if (this.out < OUT - 1) this.gap = Math.min(this.gap, ms);
      if (--this.out) return 'skip';
      PHONE.held = this.gap > 28;
      if (!PHONE.held) return this.over('slow');
      this.raw = 33.3;
      return this.over('');
    }
    this.raw += (ms - this.raw) * 0.1;
    if (this.raw < 24) PHONE.held = false;
    // every other one left out on purpose isn't slow
    if (SAVER.on || PHONE.held) ms /= 2;
    if (ms > 250) return ++this.long < 5 ? '' : this.over('lost');
    this.long = 0;
    this.avg += (ms - this.avg) * 0.05;
    this.slow = this.avg > 21 ? this.slow + ms : 0;
    this.fast = this.avg < 14.5 ? this.fast + ms : 0;
    if (this.fast > 8000) return this.over('fast');
    if (this.slow < this.wait) return '';
    if (!more || SAVER.on || PHONE.held || PHONE.ask > 0 || Math.abs(this.avg - 33) > 5) return this.over('slow');
    PHONE.ask = 60000;
    this.out = OUT;
    this.gap = 99;
    return 'skip';
  }
  /** Said, and it starts counting afresh: what it's just changed shouldn't be blamed for what was there before. */
  private over<T>(say: T) {
    this.slow = this.fast = this.long = 0;
    this.avg = 16.7;
    return say;
  }
}
