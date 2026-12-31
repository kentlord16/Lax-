// JUST YOU, on the glass: the letter he's on, how far through it he is, and whatever's just moved it.
import { type Grade, type GradeNews, LETTERS, markText } from '../grade';

const FONT = '"Anton", "Lax Marks", Impact, "Arial Black", sans-serif';
/** A letter's colour: F's red, A's green, and everything between. */
export const gradeCol = (at: number) => (at >= 10 ? '#2bd65b' : at >= 7 ? '#a6e23a' : at >= 4 ? '#ffe14a' : at >= 1 ? '#ff9a2e' : '#ff4a3a');

export class GradeHud {
  private readonly rows: { text: string; up: boolean; t: number }[] = [];
  private bar = -1;
  /** When the letter last changed, and which way. */
  private turned = -9;
  private way = 0;

  /** How far in from its corner it reaches just now, with whatever's slid out from behind it. */
  wide = 0;

  /** When it first got as far as somebody wanted it to. */
  private met = -1;

  /** `want`: the letter somebody's told you they want to see, as a place in LETTERS. */
  constructor(
    readonly g: Grade,
    private readonly want = -1,
  ) {}

  add(n: GradeNews, t: number) {
    if (n.turn) {
      this.turned = t;
      this.way = n.turn;
    }
    const text = markText(n.k);
    if (!text) return;
    this.rows.unshift({ text, up: n.n > 0, t });
    if (this.rows.length > 3) this.rows.pop();
  }

  /** What he wants, under it: it goes green when you're there (and back again if you slip). */
  private wants(c: CanvasRenderingContext2D, x: number, y: number, ui: number, t: number, k: number, ok: boolean) {
    if (!ok) this.met = -1;
    else if (this.met < 0) this.met = t;
    const pop = ok ? Math.max(0, 1 - (t - this.met) * 2.4) ** 2 : 0;
    const L = LETTERS[this.want].replace('-', '–');
    c.save();
    c.globalAlpha = k;
    c.translate(x, y);
    c.scale(1 + pop * 0.5, 1 + pop * 0.5);
    c.font = `${Math.round(9.5 * ui)}px ${FONT}`;
    const text = ok ? L : `WANTS ${L}`;
    const tw = c.measureText(text).width;
    const w = tw + (ok ? 21 : 10) * ui;
    const h = 14 * ui;
    c.fillStyle = ok ? '#2bd65b' : 'rgba(12,13,16,0.74)';
    c.beginPath();
    c.roundRect(-w / 2, -h / 2, w, h, 4 * ui);
    c.fill();
    c.textAlign = 'left';
    c.textBaseline = 'middle';
    c.fillStyle = ok ? '#06270f' : '#e8eaef';
    c.fillText(text, -w / 2 + 5 * ui, 0.6 * ui);
    if (ok) {
      c.strokeStyle = '#06270f';
      c.lineWidth = 1.8 * ui;
      c.beginPath();
      const q = w / 2 - 9 * ui;
      c.moveTo(q - 3.2 * ui, 0);
      c.lineTo(q - 0.8 * ui, 2.6 * ui);
      c.lineTo(q + 3.8 * ui, -3 * ui);
      c.stroke();
    }
    c.restore();
  }

  /** `x`, `y`: its top corner, on the side the map's on. `flip`: that's the right. */
  draw(c: CanvasRenderingContext2D, x: number, y: number, ui: number, t: number, dt: number, flip: boolean, k: number) {
    if (k < 0.02) return;
    const G = this.g;
    const w = 42 * ui;
    const h = 45 * ui;
    const at = G.at;
    const col = gradeCol(at);
    const age = t - this.turned;
    const pop = age < 0.5 ? (1 - age / 0.5) ** 2 : 0;
    this.bar = this.bar < 0 || age < dt * 1.5 ? G.part : this.bar + (G.part - this.bar) * Math.min(1, dt * 7);
    c.save();
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    // what's just counted, sliding out from behind it
    const lh = 17 * ui;
    this.wide = w;
    this.rows.forEach((r, i) => {
      const a = t - r.t;
      const life = 1.9;
      if (a > life) return;
      const inn = 1 - (1 - Math.min(1, a * 6)) ** 3;
      const out = Math.min(1, (life - a) * 4);
      c.font = `${Math.round(11 * ui)}px ${FONT}`;
      const tw = c.measureText(r.text).width;
      const rw = tw + 27 * ui;
      this.wide = Math.max(this.wide, w + 5 * ui + rw);
      const x0 = flip ? x - 5 * ui - rw + (1 - inn) * 30 * ui : x + w + 5 * ui - (1 - inn) * 30 * ui;
      const y0 = y + 3 * ui + i * lh;
      const cc = r.up ? '#2bd65b' : '#ff5a48';
      c.globalAlpha = k * inn * out * (i ? 0.8 : 1);
      c.fillStyle = 'rgba(12,13,16,0.82)';
      c.fillRect(x0, y0, rw, lh - 2 * ui);
      c.fillStyle = cc;
      c.fillRect(flip ? x0 + rw - 3 * ui : x0, y0, 3 * ui, lh - 2 * ui);
      // up or down
      const ax = x0 + (flip ? rw - 13 * ui : 12 * ui);
      const ay = y0 + lh / 2 - 1 * ui;
      const q = (r.up ? -1 : 1) * 4 * ui;
      c.beginPath();
      c.moveTo(ax, ay + q);
      c.lineTo(ax - 4.5 * ui, ay - q * 0.7);
      c.lineTo(ax + 4.5 * ui, ay - q * 0.7);
      c.closePath();
      c.fill();
      c.fillStyle = '#fff';
      c.fillText(r.text, x0 + (flip ? 5 * ui + tw / 2 : 21 * ui + tw / 2), ay + 0.5 * ui);
    });
    c.globalAlpha = k;
    c.translate(x + w / 2, y + h / 2);
    const z = 1 + pop * 0.45;
    c.scale(z, z);
    // (a knock when it goes down, not just a jump when it goes up)
    if (this.way < 0 && pop > 0) c.rotate(Math.sin(age * 60) * 0.12 * pop);
    c.fillStyle = pop > 0 ? `rgba(${this.way > 0 ? '20,64,34' : '74,20,16'},0.94)` : 'rgba(12,13,16,0.74)';
    c.beginPath();
    c.roundRect(-w / 2, -h / 2, w, h, 8 * ui);
    c.fill();
    c.lineWidth = (1.5 + pop * 2) * ui;
    c.strokeStyle = col;
    c.stroke();
    const L = LETTERS[at];
    c.font = `italic ${Math.round(26 * ui)}px ${FONT}`;
    const lw = c.measureText(L[0]).width;
    const sw = L[1] ? 9 * ui : 0;
    c.fillStyle = col;
    c.fillText(L[0], -sw / 2 - 1 * ui, -4 * ui);
    if (L[1]) {
      c.font = `${Math.round(17 * ui)}px ${FONT}`;
      c.fillText(L[1] === '-' ? '–' : '+', lw / 2 + 2.5 * ui, -10 * ui);
    }
    const bw = w - 12 * ui;
    c.fillStyle = 'rgba(255,255,255,0.18)';
    c.fillRect(-bw / 2, h / 2 - 9 * ui, bw, 3.5 * ui);
    c.fillStyle = col;
    c.fillRect(-bw / 2, h / 2 - 9 * ui, bw * this.bar, 3.5 * ui);
    c.restore();
    if (this.want >= 0) this.wants(c, x + w / 2, y + h + 10 * ui, ui, t, k, at >= this.want);
  }
}
