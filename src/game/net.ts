// Client side of the online lobby (see server/server.mjs).
import { LID_NAMES, blastById, headById, trailById } from '../data/gear';
import { fixLook } from '../data/looks';
import { MASKS } from '../data/masks';
import { native } from '../shell';
import { TRAITS, isTrait } from '../sim/traits';
import { CUT_NAMES } from './crew3';
import type { TeamDef } from '../sim/types';
import type { NetLink } from './match';

export interface Peer {
  id: string;
  name: string;
  tag: string;
  online: boolean;
  inGame: boolean;
  w: number;
  l: number;
  /** Ladder rating and rated games (servers before the ladder leave these out). */
  rt?: number;
  g?: number;
  /** Their REP, for the rank badge. */
  rep?: number;
}

export interface MatchInfo {
  role: 'host' | 'guest';
  opp: Peer;
  seed: number;
  arena: string;
  /** Cash each side put up on a challenge; the winner takes both. */
  stake?: number;
  /** House rules the host picked: league (default), three (3 ON 3) or so (shootout). */
  rules?: string;
}

type Handler = (m: any) => void;

export function defaultServer(): string {
  const env = (import.meta as any).env?.VITE_SERVER_URL as string | undefined;
  if (env) return env;
  // (in the phone app everything's off the phone itself, which calls itself localhost)
  if (native()) return '';
  const h = location.hostname;
  if (h === 'localhost' || h === '127.0.0.1') return 'ws://' + h + ':8787';
  return '';
}

export class Net {
  ws: WebSocket | null = null;
  state: 'off' | 'connecting' | 'on' = 'off';
  me: Peer | null = null;
  friends: Peer[] = [];
  onlineCount = 0;
  handlers = new Map<string, Handler>();
  onState: () => void = () => {};
  link: NetLink | null = null;
  private pingT = 0;
  private wantOpen = false;
  private creds = { id: '', secret: '', name: '', rep: 0 };
  private url = '';

  on(t: string, f: Handler) {
    this.handlers.set(t, f);
  }

  connect(url: string, id: string, secret: string, name: string, rep = 0) {
    this.url = url;
    this.creds = { id, secret, name, rep };
    this.wantOpen = true;
    this.open();
  }

  private open() {
    if (this.ws || !this.url) return;
    this.state = 'connecting';
    this.onState();
    let ws: WebSocket;
    try {
      ws = new WebSocket(this.url);
    } catch {
      this.state = 'off';
      this.onState();
      return;
    }
    this.ws = ws;
    ws.onopen = () => this.send({ t: 'hello', ...this.creds });
    ws.onmessage = (e) => {
      let m: any;
      try {
        m = JSON.parse(e.data);
      } catch {
        return;
      }
      this.handle(m);
    };
    ws.onclose = () => {
      this.ws = null;
      clearInterval(this.pingT);
      const was = this.state;
      this.state = 'off';
      if (this.link) {
        const l = this.link;
        this.link = null;
        l.onDrop();
      }
      this.onState();
      if (this.wantOpen && was === 'on') setTimeout(() => this.wantOpen && this.open(), 1500);
    };
    ws.onerror = () => {
      /* onclose follows */
    };
  }

  close() {
    this.wantOpen = false;
    this.ws?.close();
  }

  send(m: any) {
    if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(m));
  }

  private handle(m: any) {
    switch (m.t) {
      case 'welcome':
        this.state = 'on';
        this.me = m.me;
        this.friends = m.friends || [];
        this.onlineCount = m.online || 1;
        clearInterval(this.pingT);
        this.pingT = window.setInterval(() => this.send({ t: 'ping' }), 20000);
        this.onState();
        break;
      case 'me':
        this.me = m.me;
        this.onState();
        break;
      case 'pong':
        this.onlineCount = m.online || this.onlineCount;
        break;
      case 'friends':
        this.friends = m.list || [];
        this.onState();
        break;
      case 'g':
        this.link?.onMsg(m.m);
        break;
      case 'oppLeft':
        if (this.link) {
          const l = this.link;
          this.link = null;
          l.onDrop();
        }
        break;
    }
    this.handlers.get(m.t)?.(m);
  }

  /** A relay channel to the current opponent, for the match to use. */
  openLink(): NetLink {
    const l: NetLink = { send: (m) => this.send({ t: 'g', m }), onMsg: () => {}, onDrop: () => {} };
    this.link = l;
    return l;
  }

  leaveGame() {
    this.link = null;
    this.send({ t: 'leave' });
  }
}

const HEX = /^#[0-9a-fA-F]{6}$/;

/** What somebody's crew has on besides their kit: sticks, how their shots burn, what goes up when they score. */
export interface Wear {
  head?: string;
  trail?: string;
  blast?: string;
}
export const sanitizeWear = (w: any): Wear => ({ head: headById(w?.head).id, trail: trailById(w?.trail).id, blast: blastById(w?.blast).id });

/** Never trust a roster that came over the wire. */
export function sanitizeTeam(t: any): TeamDef | null {
  try {
    if (!t || !Array.isArray(t.roster) || t.roster.length !== 6) return null;
    const str = (v: any, n: number, d: string) => (typeof v === 'string' && v.trim() ? v.replace(/[<>]/g, '').slice(0, n) : d);
    const col = (v: any, d: string) => (typeof v === 'string' && HEX.test(v) ? v : d);
    const num = (v: any, a: number, b: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : d);
    const POS = ['T', 'F', 'F', 'F', 'D', 'G'];
    // at most three traits, each one a player in that spot could actually learn
    let tn = 0;
    const trait = (v: any, i: number) => (isTrait(v) && TRAITS[v].gk === (i === 5) && tn++ < 3 ? { trait: v } : {});
    return {
      id: 'opp',
      name: str(t.name, 22, 'Rivals'),
      abbr: str(t.abbr, 3, 'OPP').toUpperCase(),
      hood: str(t.hood, 24, ''),
      c1: col(t.c1, '#c22a2a'),
      c2: col(t.c2, '#f2ead8'),
      c3: col(t.c3, '#1b1b1b'),
      cap: 'opp-' + t.roster.findIndex((p: any) => p && p.id === t.cap),
      // (they've earned those: let them show them off)
      cut: Math.round(num(t.cut, 0, CUT_NAMES.length - 1, 0)),
      lid: Math.round(num(t.lid, 0, LID_NAMES.length - 1, 0)),
      mask: Math.round(num(t.mask, 0, MASKS.length - 1, 0)),
      roster: t.roster.map((p: any, i: number) => ({
        id: 'opp-' + i,
        name: str(p?.name, 28, 'Player ' + (i + 1)),
        num: Math.round(num(p?.num, 0, 99, i + 1)),
        pos: (i === 5 ? 'G' : ['F', 'T', 'D'].includes(p?.pos) ? p.pos : POS[i]) as any,
        hand: p?.hand === -1 ? -1 : 1,
        ...trait(p?.trait, i),
        a: {
          spd: num(p?.a?.spd, 40, 99, 70),
          sht: num(p?.a?.sht, 40, 99, 70),
          pow: num(p?.a?.pow, 40, 99, 70),
          stk: num(p?.a?.stk, 40, 99, 70),
          def: num(p?.a?.def, 40, 99, 70),
          tgh: num(p?.a?.tgh, 40, 99, 70),
          gk: num(p?.a?.gk, 40, 99, 70),
        },
        look: fixLook(p?.look, i * 3 + 2),
      })),
    };
  } catch {
    return null;
  }
}

export const net = new Net();
