// Something new to do: the card when it opens, the same card while it's still shut, and a nudge towards it after a game.
import { LOOK_PAY, type Open, type OpenId, dueOpen, nextOpen } from '../opens';
import { TEAMS, capOf } from '../data/teams';
import { THREE } from '../three';
import { audio } from '../game/audio';
import { lookedIn, openNow, save } from '../store';
import { barrageScreen } from './barrage';
import { circuitScreen } from './citymap';
import { clutchScreen } from './clutch';
import { cupScreen } from './cup';
import { btn, h, ico, root, sting, toast } from './dom';
import { leagueScreen } from './league';
import { mainMenu } from './menus';
import { partyScreen } from './party';
import { passScreen } from './pass';
import { perkPic } from './perkpic';
import { rapidScreen } from './rapid';
import { ringerScreen } from './ringer';
import type { TeamDef } from '../sim/types';
import { keeperNow, sixScreen } from './six';
import { trio } from './today';

const GO: Record<OpenId, () => void> = {
  circuit: () => sting(() => circuitScreen(), '#2f7dff'),
  rapid: () => sting(rapidScreen, '#ff4a3a'),
  six: () => sting(sixScreen, '#35e0ff'),
  pass: () => passScreen(mainMenu),
  barrage: () => sting(barrageScreen, '#9be82b'),
  league: () => leagueScreen(),
  ring: () => sting(ringerScreen, '#38d6ff'),
  clutch: () => clutchScreen(),
  party: () => partyScreen(),
  cup: () => cupScreen(),
};

/** In you go. The first time, there's a bit in it for you. */
export function visit(id: OpenId) {
  const got = lookedIn(id);
  if (got) {
    audio.play('cash');
    toast(`+$${got} FOR COMING TO LOOK`);
  }
  GO[id]();
}

/** One of your own men (or somebody else's) doing what it's all about. */
export function poster(id: OpenId, team: TeamDef = save.crew) {
  const back = h('canvas', { class: 'pab' });
  const him = h('canvas', { class: 'pah' });
  const el = h('i', { class: 'part' }, h('i', { class: 'pabox' }, back), him);
  requestAnimationFrame(() => el.isConnected && perkPic('m:' + id, back, him, team, capOf(team), TEAMS[4]));
  return el;
}

/** The card itself. Any of its buttons takes it down, then does what it says. */
function card(o: Open, tag: string, cls: string, foot: [string, () => void, string, string?][], also?: HTMLElement | null) {
  const ov = h('div', { class: 'over opener ' + cls, style: `--rc:${o.c}` });
  const off = () => root.removeChild(ov);
  ov.append(
    h(
      'div',
      { class: 'opn' },
      h('div', { class: 'opic' }, poster(o.id, o.id === 'six' ? keeperNow() : undefined), cls === 'shut' ? h('i', { class: 'oplock' }, ico('lock')) : null),
      h(
        'div',
        { class: 'optx' },
        h('small', null, tag),
        h('h2', null, o.name),
        h('p', null, o.d),
        also || null,
        h('div', { class: 'foot' }, foot.map(([l, f, c, sub]) => btn(l, () => (off(), f()), c, sub))),
      ),
    ),
  );
  root.appendChild(ov);
  return { ov, off };
}

export function openCard(o: Open) {
  audio.play('win');
  audio.buzz([20, 40, 80]);
  // (the last of today's three: they've just gone in together at home, so say so)
  const set = trio() && THREE.some((id) => id === o.id);
  card(
    o,
    'JUST OPENED',
    '',
    [
      ['LATER', () => {}, 'ghost'],
      ['TAKE A LOOK ▶', () => visit(o.id), 'pri', `+$${LOOK_PAY} for coming`],
    ],
    set ? h('div', { class: 'opset' }, THREE.map((id) => ico(id)), h('span', null, h('b', null, 'THAT MAKES THREE'), 'All of them in a day gets you a stamp.')) : null,
  );
}

/** Still shut: what it is, what it'll take, and a way in for anybody who can't wait. */
export function shutCard(o: Open, left: number, play: () => void) {
  audio.play('click');
  const early = () => {
    openNow(o.id);
    mainMenu();
    openCard(o);
  };
  const c = card(o, left === 1 ? 'ONE MORE GAME OPENS' : `OPENS AFTER ${left} MORE GAMES`, 'shut', [
    ['OPEN IT NOW', early, 'ghost'],
    ['PLAY A GAME ▶', play, 'pri'],
  ]);
  c.ov.addEventListener('pointerdown', (e) => e.target === c.ov && c.off());
}

/** On the results: what one more game would open. Nothing once it's all open. */
export function soonPanel() {
  const g = save.stats.games;
  const d = dueOpen(save.modes, g);
  const n = d ? { o: d, left: 0 } : nextOpen(save.modes, g);
  if (!n) return null;
  return h(
    'div',
    { class: 'panel opsoon' + (d ? ' now' : ''), style: `--rc:${n.o.c}` },
    ico('lock'),
    h('div', { class: 'grow' }, h('small', null, d ? 'WAITING FOR YOU AT HOME' : n.left === 1 ? 'ONE MORE GAME OPENS' : `${n.left} MORE GAMES OPEN`), h('b', null, n.o.name)),
  );
}
