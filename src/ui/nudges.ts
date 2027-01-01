// Keeping the phone up to date with what's worth a shout (../nudge plans them, ../shell hands them over), and asking first.
import { dayKey, daysLeft, myPlayoff } from '../league';
import { TEAMS } from '../data/teams';
import { gearOf } from '../data/gear';
import { planNudges } from '../nudge';
import { isOpen } from '../opens';
import { PASS_TIERS, tierOf } from '../pass';
import { monthOf } from '../season';
import { goodTime, type Moment } from '../rate';
import { askNudge, askRating, canNudge, canRate, setNudges } from '../shell';
import { dropState, nemesis, owedSix, owns, passState, persist, save, threeToday } from '../store';
import { STAMPS } from '../three';
import { h, modal, toast } from './dom';
import { trio } from './today';

/** What's coming on the first, and what goes with it. */
const month = () => {
  if (!isOpen(save.modes, 'pass')) return undefined;
  const d = new Date();
  const next = new Date(d.getFullYear(), d.getMonth() + 1, 1);
  const N = monthOf(next);
  const hat = gearOf('top', monthOf(d).hat)!;
  const tiers = PASS_TIERS - tierOf(passState().xp);
  return { at: next.getTime(), cal: N.cal, name: N.name, loot: N.loot[1], hat: tiers > 0 && !owns(hat) ? { name: hat.name, tiers } : undefined };
};

const plan = () => {
  const d = dropState();
  const foe = nemesis();
  const L = save.league;
  const p = L && myPlayoff(L);
  return planNudges({
    now: Date.now(),
    crates: d.n,
    crate: d.wait,
    streak: save.daily.streak,
    today: save.daily.day === dayKey(),
    crew: save.crew.name,
    card: trio() ? threeToday().card % STAMPS : undefined,
    owe: owedSix()?.n,
    month: month(),
    foe: foe ? TEAMS.find((t) => t.id === foe.key)?.name : undefined,
    po: p ? { final: p.final, foe: TEAMS.find((t) => t.id === L.ids[p.g.a || p.g.b])?.name || 'They', last: Date.now() + (daysLeft() - 1) * 24 * 3600e3 } : undefined,
  });
};

// off they go: line them up. Back again: never mind
if (typeof document !== 'undefined')
  document.addEventListener('visibilitychange', () => {
    if (save.settings.nudge && canNudge()) void setNudges(document.hidden ? plan() : []);
  });

/** Once, when a crate's just been opened and they know what one's worth: do they want telling? */
export function nudgeAsk() {
  if (!canNudge() || save.settings.nudge !== undefined || save.stats.games < 2) return;
  modal('WANT A HEADS-UP WHEN THE NEXT ONE LANDS?', [h('p', null, 'One a day at most, and never at night. Turn it off in Settings whenever you like.')], [
    ['NO THANKS', () => ((save.settings.nudge = false), persist()), 'ghost'],
    [
      'GIVE ME A HEADS-UP',
      () =>
        void askNudge().then((ok) => {
          save.settings.nudge = ok;
          persist();
          if (ok) toast('YOU’LL HEAR FROM US');
        }),
      'pri',
    ],
  ]);
}

/** That went well: a good time to be asked what they think of it, if it's been long enough. */
export function rateMoment(m: Moment) {
  if (!canRate() || !goodTime(m, save.stats.games, save.rate, Date.now())) return;
  save.rate = { at: Date.now(), g: save.stats.games, n: (save.rate?.n || 0) + 1 };
  persist();
  // (once the numbers have stopped going round)
  setTimeout(askRating, 2600);
}
