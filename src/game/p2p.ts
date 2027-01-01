// Online without a lobby server: a public WebRTC broker (PeerJS) introduces the two phones, then the game
// runs over a direct data channel. Same host-authoritative link the lobby server relays (see net.ts), so the
// match code doesn't know the difference. Used when the build has no VITE_SERVER_URL.
//
// Friend games: the host makes a room with a four-letter code (peer id PFX + 'f' + code) and the guest dials it.
// Quick match: a handful of well-known slot ids (PFX + 'q' + k). A searcher first dials every slot looking for
// somebody waiting; if nobody answers it parks on the lowest free slot and waits, checking the slots below its own
// now and then so two people parked on different slots still find each other.
import { ARENAS } from './arenas';
import type { NetLink } from './match';
import type { MatchInfo, Peer } from './net';

/** Bump when the wire format between two phones changes, so old and new builds don't pair. */
export const P2P_PROTO = 4;
const PFX = 'concretelax-v' + P2P_PROTO + '-';
const SLOTS = 6;
const CODE_ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

type PJ = typeof import('peerjs');
let lib: Promise<PJ> | null = null;
/** What does the talking, fetched the first time somebody wants a game. With no signal it says so, and it can be tried again. */
const load = () =>
  (lib ??= import('peerjs').catch(() => {
    lib = null;
    throw { type: 'network' };
  }));

export interface Me {
  id: string;
  name: string;
  rep: number;
  w: number;
  l: number;
}

type Phase = 'off' | 'hosting' | 'joining' | 'searching' | 'paired';

function brokerOpts(): any {
  // dev: a local broker (npx peer --port 9000) so two tabs can be tested without the internet
  try {
    const o = (import.meta as any).env?.DEV ? localStorage.getItem('lax.p2pBroker') : null;
    if (o) return JSON.parse(o);
  } catch {
    /* fall through */
  }
  return {};
}

export function newCode() {
  let c = '';
  for (let i = 0; i < 4; i++) c += CODE_ABC[Math.floor(Math.random() * CODE_ABC.length)];
  return c;
}

export function cleanCode(s: string) {
  return s
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .replace(/[IL]/g, '1')
    .replace(/O/g, '0')
    .slice(0, 4);
}

function tagOf(id: string) {
  let h = 7;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return String(1000 + (h % 9000));
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class P2P {
  phase: Phase = 'off';
  code = '';
  stake = 0;
  /** Seconds spent looking, for the quick match screen. */
  since = 0;
  opp: Peer | null = null;
  role: 'host' | 'guest' = 'host';
  link: NetLink | null = null;
  /** Rematch: both sides tap it, then the host deals a new game. */
  againMe = false;
  againThem = false;
  onState: () => void = () => {};
  onPaired: (info: MatchInfo) => void = () => {};
  /** House rules for a friend room (the host's pick; quick matches play league rules). */
  rules = 'league';
  onError: (msg: string) => void = () => {};
  /** A friend's room put money on it: say yes or no before the game is dealt. */
  onOffer: (stake: number, opp: Peer, answer: (ok: boolean) => void) => void = (_s, _o, a) => a(true);
  onAgain: () => void = () => {};
  /** The other phone hung up between games. */
  onGone: () => void = () => {};
  private me: Me = { id: '', name: '', rep: 0, w: 0, l: 0 };
  private peer: any = null; // the parked / hosting peer
  private dial: any = null; // the peer we call out from
  private conn: any = null;
  private run = 0; // bumps on every cancel so stale async steps bail out
  private tick = 0;
  private beat = 0;
  private lastRx = 0;

  private set(p: Phase) {
    this.phase = p;
    this.onState();
  }

  private async mk(id?: string): Promise<any> {
    const { Peer: PJPeer } = await load();
    return new Promise((res, rej) => {
      const p = id ? new PJPeer(id, { ...brokerOpts(), debug: 0 }) : new PJPeer({ ...brokerOpts(), debug: 0 });
      let done = false;
      p.on('open', () => {
        done = true;
        res(p);
      });
      p.on('error', (e: any) => {
        if (done) return;
        done = true;
        try {
          p.destroy();
        } catch {
          /* already gone */
        }
        rej(e);
      });
      setTimeout(() => {
        if (done) return;
        done = true;
        try {
          p.destroy();
        } catch {
          /* already gone */
        }
        rej({ type: 'network' });
      }, 12000);
    });
  }

  private hello() {
    return { t: 'hi', v: P2P_PROTO, ...this.me };
  }

  private peerFrom(m: any): Peer {
    const id = String(m.id || '').slice(0, 40) || 'anon';
    return { id, name: String(m.name || 'Player').replace(/[<>]/g, '').slice(0, 16), tag: tagOf(id), online: true, inGame: true, w: m.w | 0, l: m.l | 0, rep: Math.max(0, +m.rep || 0) };
  }

  /** Host side: somebody dialled in. Take the first one; anyone after that hears "full". */
  private accept(c: any, run: number) {
    c.on('open', () => {
      if (run !== this.run || this.conn) {
        c.send({ t: 'full' });
        setTimeout(() => c.close(), 300);
        return;
      }
    });
    c.on('data', (m: any) => {
      if (run !== this.run) return;
      if (this.conn && this.conn !== c) return;
      if (m?.t === 'hi') {
        if (this.conn) return;
        if (m.v !== P2P_PROTO) {
          c.send({ t: 'old' });
          setTimeout(() => c.close(), 300);
          return;
        }
        this.conn = c;
        this.opp = this.peerFrom(m);
        this.role = 'host';
        this.bind(c);
        c.send(this.hello());
        c.send({ t: 'room', stake: this.stake });
      }
    });
  }

  /** Both sides: control messages and the game stream on one channel. */
  private bind(c: any) {
    c.removeAllListeners?.('data');
    c.on('data', (m: any) => {
      this.lastRx = performance.now();
      this.onData(m);
    });
    const drop = () => {
      if (this.conn !== c) return;
      clearInterval(this.beat);
      this.conn = null;
      // fell through before the game was dealt: keep looking / keep the room open
      if (this.phase === 'searching' || this.phase === 'hosting') {
        this.opp = null;
        return;
      }
      if (this.phase === 'joining') {
        this.onError('LOST THEM. TRY AGAIN');
        this.cancel();
        return;
      }
      const l = this.link;
      this.link = null;
      if (l) l.onDrop();
      else this.onGone();
      if (this.phase === 'paired') this.set('off');
    };
    c.on('close', drop);
    c.on('error', drop);
    // a phone that dies or loses signal doesn't say goodbye: ping, and call it gone after a few silent seconds
    this.lastRx = performance.now();
    clearInterval(this.beat);
    this.beat = window.setInterval(() => {
      if (this.conn !== c) return clearInterval(this.beat);
      if (c.open) c.send({ t: 'p' });
      if (performance.now() - this.lastRx > 7000) drop();
    }, 1000);
    c.peerConnection?.addEventListener?.('connectionstatechange', () => {
      const st = c.peerConnection?.connectionState;
      if (st === 'failed' || st === 'closed') drop();
    });
  }

  private onData(m: any) {
    if (!m || typeof m !== 'object') return;
    if ('g' in m) {
      this.link?.onMsg(m.g);
      return;
    }
    switch (m.t) {
      case 'hi':
        if (this.role === 'guest') this.opp = this.peerFrom(m);
        break;
      case 'room':
        // guest: the host's terms
        this.onOffer(Math.max(0, Math.floor(+m.stake || 0)), this.opp!, (ok) => {
          if (!ok) {
            this.conn?.send({ t: 'no' });
            this.cancel();
            return;
          }
          this.conn?.send({ t: 'ok' });
        });
        break;
      case 'ok':
        if (this.role === 'host') this.deal();
        break;
      case 'no':
        this.onError('THEY PASSED');
        this.cancel();
        break;
      case 'go':
        if (this.role === 'guest') {
          this.rules = ['league', 'three', 'so'].includes(m.rules) ? m.rules : 'league';
          this.paired(m.seed >>> 0, String(m.arena || 'roof'), Math.max(0, Math.floor(+m.stake || 0)));
        }
        break;
      case 'again':
        this.againThem = true;
        this.stake = Math.max(0, Math.floor(+m.stake || 0));
        this.onAgain();
        if (this.againMe && this.role === 'host') this.deal();
        break;
      case 'full':
        this.onError('ROOM IS FULL');
        break;
      case 'old':
        this.onError('ONE OF YOU NEEDS TO REFRESH THE GAME');
        break;
    }
  }

  private deal() {
    const seed = (Math.random() * 2 ** 31) >>> 0;
    const arena = ARENAS[Math.floor(Math.random() * ARENAS.length)].id;
    this.conn?.send({ t: 'go', seed, arena, stake: this.stake, rules: this.rules });
    this.paired(seed, arena, this.stake);
  }

  private paired(seed: number, arena: string, stake: number) {
    this.againMe = this.againThem = false;
    // the broker isn't needed once the channel is up: free the slot / room code for the next people
    for (const p of [this.peer, this.dial]) {
      try {
        p?.disconnect();
      } catch {
        /* fine */
      }
    }
    this.set('paired');
    const conn = this.conn;
    this.link = { send: (g) => conn?.open && conn.send({ g }), onMsg: () => {}, onDrop: () => {} };
    this.onPaired({ role: this.role, opp: this.opp!, seed, arena, stake, rules: this.rules });
  }

  /** The match is over but the line is still open: ask for another one. */
  again(stake: number) {
    if (!this.conn) return false;
    this.againMe = true;
    this.stake = stake;
    this.conn.send({ t: 'again', stake });
    if (this.againThem && this.role === 'host') this.deal();
    return true;
  }

  /** The match is over: the line stays up for a rematch, but the old game no longer listens. */
  endGame() {
    this.link = null;
  }

  get connected() {
    return !!this.conn?.open;
  }

  /** Make a room for a friend. Resolves with the code to share. */
  async host(me: Me, stake: number, rules = 'league'): Promise<string> {
    this.cancel();
    const run = ++this.run;
    this.me = me;
    this.stake = stake;
    this.rules = rules;
    this.set('hosting');
    for (let tries = 0; tries < 5; tries++) {
      const code = newCode();
      try {
        const p = await this.mk(PFX + 'f' + code);
        if (run !== this.run) {
          p.destroy();
          return '';
        }
        this.peer = p;
        this.code = code;
        p.on('connection', (c: any) => this.accept(c, run));
        p.on('disconnected', () => run === this.run && this.phase === 'hosting' && p.reconnect?.());
        this.onState();
        return code;
      } catch (e: any) {
        if (run !== this.run) return '';
        if (e?.type !== 'unavailable-id') {
          this.fail(e);
          return '';
        }
      }
    }
    this.fail({ type: 'server-error' });
    return '';
  }

  /** Dial a friend's room. */
  async join(me: Me, code: string) {
    this.cancel();
    const run = ++this.run;
    this.me = me;
    this.code = code;
    this.set('joining');
    try {
      this.dial = await this.mk();
    } catch (e) {
      if (run === this.run) this.fail(e);
      return;
    }
    if (run !== this.run) return;
    const r = await this.call(PFX + 'f' + code, run, 14000);
    if (run !== this.run) return;
    if (r === 'none') {
      this.onError('NO ROOM WITH THAT CODE');
      this.cancel();
    } else if (r === 'timeout') {
      this.onError("COULDN’T CONNECT. TRY WI-FI, OR SWAP WHO HOSTS");
      this.cancel();
    }
  }

  /** Dial an id and say hi. 'ok' once their hi comes back (the room / offer follows on the channel). */
  private call(id: string, run: number, ms: number): Promise<'ok' | 'none' | 'timeout' | 'full'> {
    return new Promise((res) => {
      let done = false;
      const end = (v: 'ok' | 'none' | 'timeout' | 'full') => {
        if (done) return;
        done = true;
        this.dial?.off?.('error', onErr);
        clearTimeout(t);
        if (v !== 'ok') {
          try {
            c.close();
          } catch {
            /* fine */
          }
        }
        res(v);
      };
      const onErr = (e: any) => {
        if (e?.type === 'peer-unavailable' && String(e.message || '').includes(id)) end('none');
      };
      this.dial.on('error', onErr);
      const c = this.dial.connect(id, { reliable: true, serialization: 'json' });
      const t = setTimeout(() => end('timeout'), ms);
      c.on('open', () => {
        if (run !== this.run) return end('timeout');
        c.send(this.hello());
      });
      c.on('data', (m: any) => {
        if (done) return;
        if (m?.t === 'full') return end('full');
        if (m?.t === 'old') {
          this.onError('ONE OF YOU NEEDS TO REFRESH THE GAME');
          return end('full');
        }
        if (m?.t === 'hi') {
          // somebody dialled our own parked slot first: we're their host now
          if (run !== this.run || this.conn) return end('full');
          this.conn = c;
          this.role = 'guest';
          this.opp = this.peerFrom(m);
          this.bind(c);
          end('ok');
        }
      });
      c.on('error', () => end('timeout'));
    });
  }

  /** Find anybody else looking right now. */
  async quick(me: Me) {
    this.cancel();
    const run = ++this.run;
    this.me = me;
    this.stake = 0;
    this.rules = 'league';
    this.since = 0;
    this.set('searching');
    const t0 = performance.now();
    this.tick = window.setInterval(() => {
      this.since = (performance.now() - t0) / 1000;
      this.onState();
    }, 1000);
    try {
      this.dial = await this.mk();
    } catch (e) {
      if (run === this.run) this.fail(e);
      return;
    }
    // Claim the lowest free slot and wait there; a slot that's taken has somebody waiting in it, so call them.
    // (Dialling an empty slot is slow: the broker only says nobody's there after ~5s. Claiming answers at once.)
    let mine = -1;
    const park = (p: any, k: number) => {
      this.peer = p;
      mine = k;
      p.on('connection', (c: any) => this.accept(c, run));
      p.on('disconnected', () => run === this.run && this.phase === 'searching' && this.peer === p && p.reconnect?.());
    };
    /** Claim slot k, or if somebody's in it, call them. 'parked' | 'paired' | 'busy' (try the next one). */
    const tryOne = async (k: number): Promise<'parked' | 'paired' | 'busy'> => {
      try {
        const p = await this.mk(PFX + 'q' + k);
        if (run !== this.run || this.conn) {
          // somebody dialled our old slot while we were moving down: keep that one
          p.destroy();
          return this.conn ? 'paired' : 'busy';
        }
        const old = this.peer;
        park(p, k);
        try {
          old?.destroy();
        } catch {
          /* fine */
        }
        return 'parked';
      } catch (e: any) {
        if (run !== this.run) return 'busy';
        if (e?.type !== 'unavailable-id') throw e;
      }
      if (this.conn) return 'paired';
      const r = await this.call(PFX + 'q' + k, run, 8000);
      return r === 'ok' ? 'paired' : 'busy';
    };
    try {
      while (run === this.run && this.phase === 'searching' && !this.conn) {
        // lower slots first: from scratch that's all of them, once parked just the ones below us
        const top = mine < 0 ? SLOTS : mine;
        for (let k = 0; k < top; k++) {
          if (run !== this.run || this.conn) return;
          const r = await tryOne(k);
          if (run !== this.run) return;
          if (r === 'paired') {
            if (this.peer && this.role === 'guest') {
              this.peer.destroy();
              this.peer = null;
            }
            return; // their room message deals the game
          }
          if (r === 'parked') break;
        }
        if (this.conn) return;
        if (mine < 0) {
          // every slot taken by people mid-handshake: go round again shortly
          await wait(2000);
          continue;
        }
        if (mine === 0) {
          // the bottom slot never needs to look down: whoever comes next finds us first
          while (run === this.run && !this.conn && this.phase === 'searching') await wait(1000);
          return;
        }
        // parked higher up (somebody was busy below): look down again now and then
        await wait(3000 + Math.random() * 3000);
      }
    } catch (e) {
      if (run === this.run) this.fail(e);
    }
  }

  private fail(e: any) {
    const t = e?.type;
    this.onError(t === 'browser-incompatible' ? "THIS BROWSER CAN’T PLAY ONLINE" : t === 'network' || t === 'server-error' || t === 'socket-error' || t === 'socket-closed' ? "CAN’T REACH THE MATCHMAKER. CHECK YOUR CONNECTION" : 'ONLINE HICCUP. TRY AGAIN');
    this.cancel();
  }

  /** Stop looking / close the room / hang up. */
  cancel() {
    this.run++;
    clearInterval(this.tick);
    clearInterval(this.beat);
    this.againMe = this.againThem = false;
    const c = this.conn;
    this.conn = null;
    this.link = null;
    try {
      c?.close();
    } catch {
      /* fine */
    }
    for (const p of [this.peer, this.dial]) {
      try {
        p?.destroy();
      } catch {
        /* fine */
      }
    }
    this.peer = this.dial = null;
    this.code = '';
    if (this.phase !== 'off') this.set('off');
  }
}

export const p2p = new P2P();
if (import.meta.env.DEV) (window as any).__p2p = p2p;
