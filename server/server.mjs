// Concrete Lax online server: accounts-by-device, name search, friends,
// invites (with cash stakes), random matchmaking, a rating ladder, and a relay
// for the two players in a game.
// The game itself is simulated on the host player's device; this server only
// introduces players and forwards their messages.
//
//   node server/server.mjs            (PORT defaults to 8787)
//
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';

const PORT = +(process.env.PORT || 8787);
const DATA_DIR = process.env.DATA_DIR || join(dirname(fileURLToPath(import.meta.url)), 'data');
const DB_FILE = join(DATA_DIR, 'users.json');
const ARENAS = ['lot', 'docks', 'frost', 'subway', 'roof', 'barn'];
const MAX_MSG = 64 * 1024;
const RT0 = 1000;
const MAX_STAKE = 1000;

/** rt: ladder rating (Elo, from games both players agree on); g: rated games; rep: the REP the client reports, for its badge.
 * @type {Record<string, {secret: string, name: string, friends: string[], w: number, l: number, rt?: number, g?: number, rep?: number}>} */
let users = {};
try {
  if (existsSync(DB_FILE)) users = JSON.parse(readFileSync(DB_FILE, 'utf8'));
} catch {
  users = {};
}
let dirty = false;
setInterval(() => {
  if (!dirty) return;
  dirty = false;
  try {
    mkdirSync(DATA_DIR, { recursive: true });
    writeFileSync(DB_FILE, JSON.stringify(users));
  } catch (e) {
    console.error('save failed', e.message);
  }
}, 5000).unref();

/** id -> live connection */
const online = new Map();
/** ids waiting for a random game */
let queue = [];

const cleanName = (n) =>
  String(n || '')
    .replace(/[^\p{L}\p{N} _.\-']/gu, '')
    .trim()
    .slice(0, 16);

function tagOf(id) {
  let h = 0;
  for (const c of id) h = (h * 33 + c.charCodeAt(0)) >>> 0;
  return String(1000 + (h % 9000));
}

function pub(id) {
  const u = users[id];
  const c = online.get(id);
  return { id, name: u?.name || '???', tag: tagOf(id), online: !!c, inGame: !!c?.opp, w: u?.w || 0, l: u?.l || 0, rt: Math.round(u?.rt ?? RT0), g: u?.g || 0, rep: u?.rep || 0 };
}

function send(ws, m) {
  if (ws.readyState === 1) ws.send(JSON.stringify(m));
}

function friendsOf(id) {
  return (users[id]?.friends || []).filter((f) => users[f]).map(pub);
}

const stakeOf = (v) => Math.max(0, Math.min(MAX_STAKE, Math.floor(+v || 0)));
const repOf = (v) => Math.max(0, Math.min(99999, Math.floor(+v || 0)));

function pair(a, b, stake = 0) {
  const ca = online.get(a);
  const cb = online.get(b);
  if (!ca || !cb || ca.opp || cb.opp) return false;
  queue = queue.filter((q) => q !== a && q !== b);
  ca.opp = b;
  cb.opp = a;
  ca.invite = cb.invite = null;
  // one record per game: both sides report into it, even after one of them has left
  ca.game = cb.game = { a, b, claims: {}, counted: false };
  const seed = (Math.random() * 1e9) | 0;
  const arena = ARENAS[Math.floor(Math.random() * ARENAS.length)];
  send(ca.ws, { t: 'match', role: 'host', opp: pub(b), seed, arena, stake });
  send(cb.ws, { t: 'match', role: 'guest', opp: pub(a), seed, arena, stake });
  return true;
}

/** Elo on a result both players agreed on. New players move faster. */
function rate(w, l) {
  const A = users[w];
  const B = users[l];
  if (!A || !B) return;
  const ra = A.rt ?? RT0;
  const rb = B.rt ?? RT0;
  const ea = 1 / (1 + Math.pow(10, (rb - ra) / 400));
  const k = (u) => ((u.g || 0) < 10 ? 48 : 32);
  A.rt = ra + k(A) * (1 - ea);
  B.rt = rb - k(B) * (1 - ea);
  A.g = (A.g || 0) + 1;
  B.g = (B.g || 0) + 1;
}

/** The ladder: top 50 by rating among players with a rated game, and where you stand. */
function ladder(id) {
  const all = Object.keys(users)
    .filter((u) => users[u].g)
    .sort((x, y) => (users[y].rt ?? RT0) - (users[x].rt ?? RT0));
  const at = all.indexOf(id);
  return { t: 'top', list: all.slice(0, 50).map(pub), rank: at < 0 ? 0 : at + 1, of: all.length };
}

function leaveGame(id, why) {
  const c = online.get(id);
  if (!c || !c.opp) return;
  // walking out before reporting a result: the one left behind can claim it alone
  if (c.game && !c.game.claims[id] && !c.game.left) c.game.left = id;
  const o = online.get(c.opp);
  c.opp = null;
  if (o && o.opp === id) {
    o.opp = null;
    send(o.ws, { t: 'oppLeft', why });
  }
}

function handle(c, m) {
  const ws = c.ws;
  if (m.t === 'hello') {
    const id = String(m.id || '').slice(0, 40);
    const secret = String(m.secret || '').slice(0, 80);
    if (id.length < 8 || secret.length < 8) return send(ws, { t: 'error', msg: 'bad credentials' });
    const u = users[id];
    if (u && u.secret !== secret) return send(ws, { t: 'error', msg: 'bad credentials' });
    if (!u) {
      users[id] = { secret, name: cleanName(m.name) || 'Rookie', friends: [], w: 0, l: 0, rt: RT0, g: 0, rep: repOf(m.rep) };
      dirty = true;
    } else {
      if (m.name && cleanName(m.name) && cleanName(m.name) !== u.name) u.name = cleanName(m.name);
      if (m.rep !== undefined) u.rep = repOf(m.rep);
      dirty = true;
    }
    const old = online.get(id);
    if (old && old !== c) {
      leaveGame(id, 'left');
      send(old.ws, { t: 'error', msg: 'signed in somewhere else' });
      old.id = null;
      old.ws.close();
    }
    c.id = id;
    online.set(id, c);
    send(ws, { t: 'welcome', me: pub(id), friends: friendsOf(id), online: online.size });
    return;
  }
  if (!c.id) return;
  const id = c.id;
  switch (m.t) {
    case 'ping':
      send(ws, { t: 'pong', online: online.size });
      break;
    case 'name': {
      const n = cleanName(m.name);
      if (n) {
        users[id].name = n;
        dirty = true;
      }
      send(ws, { t: 'me', me: pub(id) });
      break;
    }
    case 'search': {
      const q = cleanName(m.q).toLowerCase();
      const list = [];
      if (q.length >= 2) {
        // people who are on right now first
        for (const pass of [true, false]) {
          for (const uid in users) {
            if (uid === id || list.length >= 20) continue;
            if (online.has(uid) !== pass) continue;
            const u = users[uid];
            if (u.name.toLowerCase().includes(q) || (u.name + '#' + tagOf(uid)).toLowerCase() === q) list.push(pub(uid));
          }
        }
      }
      send(ws, { t: 'results', list });
      break;
    }
    case 'friend': {
      const f = String(m.id || '');
      if (!users[f] || f === id) break;
      const fr = users[id].friends;
      const i = fr.indexOf(f);
      if (m.add && i < 0 && fr.length < 100) fr.push(f);
      if (!m.add && i >= 0) fr.splice(i, 1);
      // opened their shared link: both ways, and they hear about it
      if (m.add && m.link) {
        const back = users[f].friends;
        if (!back.includes(id) && back.length < 100) back.push(id);
        const o = online.get(f);
        if (o) {
          send(o.ws, { t: 'friends', list: friendsOf(f) });
          send(o.ws, { t: 'linked', who: pub(id) });
        }
      }
      dirty = true;
      send(ws, { t: 'friends', list: friendsOf(id) });
      break;
    }
    case 'friends':
      send(ws, { t: 'friends', list: friendsOf(id) });
      break;
    case 'rep':
      users[id].rep = repOf(m.rep);
      dirty = true;
      break;
    case 'top':
      send(ws, ladder(id));
      break;
    case 'queue': {
      queue = queue.filter((q) => q !== id);
      if (m.on && !c.opp) {
        const other = queue.find((q) => online.get(q) && !online.get(q).opp);
        if (other) pair(other, id);
        else queue.push(id);
      }
      break;
    }
    case 'invite': {
      const to = online.get(String(m.to || ''));
      if (!to || to.opp || c.opp) {
        send(ws, { t: 'inviteReply', from: String(m.to || ''), ok: false, why: to ? 'busy' : 'offline' });
        break;
      }
      c.invite = to.id;
      c.stake = stakeOf(m.stake);
      send(to.ws, { t: 'invite', from: pub(id), stake: c.stake });
      break;
    }
    case 'cancelInvite': {
      if (c.invite) {
        const to = online.get(c.invite);
        if (to) send(to.ws, { t: 'inviteGone', from: id });
        c.invite = null;
      }
      break;
    }
    case 'answer': {
      const from = online.get(String(m.from || ''));
      if (!from || from.invite !== id) break;
      if (m.ok) {
        if (!pair(from.id, id, from.stake || 0)) send(ws, { t: 'inviteGone', from: from.id });
      } else {
        from.invite = null;
        send(from.ws, { t: 'inviteReply', from: id, ok: false, why: 'declined' });
      }
      break;
    }
    case 'g': {
      // relay to whoever we're playing
      const o = c.opp && online.get(c.opp);
      if (o) send(o.ws, { t: 'g', m: m.m });
      break;
    }
    case 'result': {
      // both clients report; only count when they agree on who won
      const g = c.game;
      if (!g || g.counted || (g.a !== id && g.b !== id)) break;
      const other = g.a === id ? g.b : g.a;
      g.claims[id] = m.won ? id : other;
      // they walked out (or dropped) before reporting: a win claimed against a leaver stands
      const theirs = g.claims[other] || (g.left === other && g.claims[id] === id ? id : undefined);
      if (!theirs) break;
      if (theirs !== g.claims[id]) {
        g.counted = true; // they disagree: count nothing
        break;
      }
      const w = theirs;
      const l = w === id ? other : id;
      if (users[w]) users[w].w = (users[w].w || 0) + 1;
      if (users[l]) users[l].l = (users[l].l || 0) + 1;
      rate(w, l);
      dirty = true;
      g.counted = true;
      // both sides see their new rating straight away
      for (const u of [w, l]) {
        const cc = online.get(u);
        if (cc) send(cc.ws, { t: 'me', me: pub(u) });
      }
      break;
    }
    case 'leave':
      leaveGame(id, 'left');
      break;
  }
}

const http = createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/plain', 'access-control-allow-origin': '*' });
  res.end(`concrete-lax server ok · ${online.size} online\n`);
});
const wss = new WebSocketServer({ server: http, maxPayload: MAX_MSG });

wss.on('connection', (ws) => {
  const c = { ws, id: null, opp: null, invite: null, stake: 0, game: null, alive: true };
  ws.on('pong', () => (c.alive = true));
  ws.on('message', (data) => {
    let m;
    try {
      m = JSON.parse(data.toString());
    } catch {
      return;
    }
    if (!m || typeof m.t !== 'string') return;
    try {
      handle(c, m);
    } catch (e) {
      console.error('handler error', e);
    }
  });
  ws.on('close', () => {
    if (!c.id) return;
    if (online.get(c.id) === c) {
      leaveGame(c.id, 'disconnected');
      queue = queue.filter((q) => q !== c.id);
      online.delete(c.id);
    }
  });
});

// drop dead sockets so nobody waits on a ghost
setInterval(() => {
  for (const ws of wss.clients) {
    const c = [...online.values()].find((x) => x.ws === ws);
    if (c && !c.alive) {
      ws.terminate();
      continue;
    }
    if (c) c.alive = false;
    try {
      ws.ping();
    } catch {
      /* closing */
    }
  }
}, 25000).unref();

http.listen(PORT, () => console.log(`concrete-lax server listening on :${PORT}`));
