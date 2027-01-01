// node scripts/phone/look.mjs android|ios <where the pictures go> [again]
//
// Goes round the game on a pretend phone that's already up, with the app that's been built: tour.js drives it from the inside and
// says what it wants, this takes the pictures and presses what only a hand can. `pack` first puts the tour in the project (then
// build it): node scripts/phone/look.mjs android pack
import { execFileSync, spawn } from 'node:child_process';
import { appendFileSync, copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');
const [what, out, again] = process.argv.slice(2);
const web = join(ROOT, what === 'ios' ? 'ios/App/App/public' : 'android/app/src/main/assets/public');

if (out === 'pack') {
  copyFileSync(join(HERE, 'tour.js'), join(web, 'tour.js'));
  const f = join(web, 'index.html');
  const s = readFileSync(f, 'utf8');
  if (!s.includes('tour.js')) writeFileSync(f, s.replace('<head>', '<head>\n    <script src="./tour.js"></script>'));
  process.exit(0);
}

mkdirSync(out, { recursive: true });
const APP = what === 'ios' ? 'app.concretelax' : 'app.concretelax.test';
const run = (cmd, ...a) => execFileSync(cmd, a, { maxBuffer: 1 << 27, timeout: 120000 });
const quiet = (cmd, ...a) => {
  try {
    return run(cmd, ...a);
  } catch (e) {
    note(`(${cmd} ${a.join(' ')}: ${String(e.message).split('\n')[0]})`);
    return Buffer.alloc(0);
  }
};
const note = (s) => {
  console.log(s);
  appendFileSync(join(out, 'said.txt'), s + '\n');
};

const phone = {
  android: {
    start() {
      // (kill() needs it, and asking for it later cuts the line)
      quiet('adb', 'root');
      quiet('adb', 'wait-for-device');
      if (!again) quiet('adb', 'shell', 'pm', 'clear', APP);
      quiet('adb', 'logcat', '-c');
      setTimeout(() => note(String(quiet('adb', 'shell', 'am', 'start', '-W', '-n', `${APP}/app.concretelax.MainActivity`)).trim()), 1000);
      return spawn('adb', ['logcat', '-v', 'brief', '*:I']);
    },
    // (a pretend phone this busy drops the line now and then: ring it back, and carry on from the last thing it said)
    again() {
      quiet('adb', 'wait-for-device');
      return spawn('adb', ['logcat', '-v', 'brief', '-T', '1', '*:I']);
    },
    shot: (f) => writeFileSync(f, quiet('adb', 'exec-out', 'screencap', '-p')),
    back: () => quiet('adb', 'shell', 'input', 'keyevent', '4'),
    // (twice: with the phone's own bars away, the first one in from the edge only fetches them, and it's the next that's BACK. A pretend
    // phone takes its time over that. First of all, which edges the phone's been told to leave alone: the lot in a game, none on a page)
    edge(w, h, k) {
      const one = 'input swipe ' + [2, h * 0.6, w * 0.45, h * 0.6].map((q) => Math.round(q * k)).join(' ') + ' 150';
      const said = quiet('adb', 'shell', 'dumpsys', 'window', 'displays').toString();
      note('hands off: ' + (/mSystemGestureExclusion=(.*)/.exec(said)?.[1] || 'it doesn’t say').slice(0, 120));
      quiet('adb', 'shell', `${one}; sleep 1.5; ${one}`);
    },
    link: (url) => quiet('adb', 'shell', 'am', 'start', '-a', 'android.intent.action.VIEW', '-d', url, '-p', APP),
    tap: (x, y, k) => quiet('adb', 'shell', 'input', 'tap', String(Math.round(x * k)), String(Math.round(y * k))),
    stop: () => quiet('adb', 'shell', 'am', 'force-stop', APP),
    // (the page's process gone from under the app, the way a phone short of memory does it)
    kill() {
      for (const l of String(quiet('adb', 'shell', 'ps', '-A', '-o', 'PID,NAME')).split('\n')) {
        const m = /^\s*(\d+)\s+\S*sandboxed_process/.exec(l);
        if (m) quiet('adb', 'shell', 'kill', '-9', m[1]);
      }
    },
    // (it's gone quiet: what each part of it's in the middle of, which only the phone's owner gets to ask)
    stuck() {
      quiet('adb', 'root');
      quiet('adb', 'wait-for-device');
      for (const l of String(quiet('adb', 'shell', 'ps', '-A', '-o', 'PID,NAME')).split('\n')) {
        const m = /^\s*(\d+)\s+(\S*(?:concretelax|sandboxed_process)\S*)/.exec(l);
        if (!m) continue;
        const all = String(quiet('adb', 'shell', 'debuggerd', '-b', m[1]));
        appendFileSync(join(out, 'stacks.txt'), all);
        note(`== ${m[2]}`);
        for (const t of all.split(/\n(?=")/)) {
          if (!/^"(CrRendererMain|CrGpuMain|Chrome_InProcGp|Compositor|VizCompositor|main|Chrome_InProcRe)/.test(t)) continue;
          note(t.split('\n').slice(0, 26).map((q) => q.replace(/^\s*(#\d+) pc \S+\s+/, '  $1 ').slice(0, 170)).join('\n'));
        }
      }
      // (and what the phone's maker has to say about it)
      try {
        note(readFileSync(join(process.env.RUNNER_TEMP || '/tmp', 'emulator.log'), 'utf8').split('\n').slice(-30).join('\n'));
      } catch {}
    },
  },
  ios: {
    start: () => spawn('xcrun', ['simctl', 'launch', '--console-pty', '--terminate-running-process', 'booted', APP]),
    shot: (f) => quiet('xcrun', 'simctl', 'io', 'booted', 'screenshot', f),
    link: (url) => quiet('xcrun', 'simctl', 'openurl', 'booted', url),
    // (no BACK on an iPhone, and no hand here to touch it with)
    back() {},
    tap() {},
    stop: () => quiet('xcrun', 'simctl', 'terminate', 'booted', APP),
    kill: () => quiet('pkill', '-9', '-f', 'CoreSimulator.*com.apple.WebKit.WebContent'),
  },
}[what];

let n = 0;
const pics = {};
let rest = '';
let over = false;
let drops = 0;
let log = phone.start();
const end = (why) => {
  if (over) return;
  over = true;
  note(why);
  phone.stop();
  log.kill();
  process.exit(why === 'done' ? 0 : 1);
};
const late = setTimeout(() => {
  phone.shot(join(out, '99-stuck.png'));
  phone.stuck?.();
  end('RAN OUT OF TIME');
}, (what === 'ios' ? 12 : 22) * 60e3);
late.unref();
const hear = (b) => {
  const lines = (rest + b).split(/\r?\n/);
  rest = lines.pop();
  for (const l of lines) {
    appendFileSync(join(out, 'log.txt'), l + '\n');
    const m = /\[tour\] (.*)$/.exec(l);
    if (!m) {
      // anything that went wrong, near enough
      if (/FATAL EXCEPTION|JavaScript Error|Uncaught|⚡️  \[error\]|AndroidRuntime|has crashed/i.test(l)) note('!! ' + l.slice(0, 300));
      continue;
    }
    // (some of them put quotes round it, or say where it came from after)
    const say = m[1].replace(/"?, source: .*$/, '').replace(/"$/, '');
    const [k, ...a] = say.split(' ');
    if (k === 'pic') {
      // (one of the page's own: it comes in pieces)
      if (a[1] !== 'END') pics[a[0]] = (pics[a[0]] || '') + (a[1] || '');
      else {
        note(`pic ${a[0]}`);
        writeFileSync(join(out, `${String(++n).padStart(2, '0')}-${a[0]}.jpg`), Buffer.from(pics[a[0]] || '', 'base64'));
      }
      continue;
    }
    note(say);
    if (k === 'shot') phone.shot(join(out, `${String(++n).padStart(2, '0')}-${a[0]}.png`));
    else if (k === 'back') phone.back();
    else if (k === 'edge') phone.edge?.(+a[0], +a[1], +a[2]);
    else if (k === 'link') phone.link(a[0]);
    else if (k === 'tap') phone.tap(+a[0], +a[1], +a[2]);
    else if (k === 'kill') {
      phone.kill();
      phone.shot(join(out, `${String(++n).padStart(2, '0')}-fell.png`));
    } else if (k === 'done') end('done');
  }
};
const listen = () => {
  log.stdout.on('data', hear);
  log.stderr.on('data', hear);
  log.on('close', () => {
    if (over) return;
    if (!phone.again || ++drops > 8) return end('IT STOPPED TALKING');
    note(`(lost the line, ringing back: ${drops})`);
    setTimeout(() => {
      log = phone.again();
      listen();
    }, 2000);
  });
};
listen();
