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
      if (!again) quiet('adb', 'shell', 'pm', 'clear', APP);
      quiet('adb', 'logcat', '-c');
      const log = spawn('adb', ['logcat', '-v', 'brief', '*:I']);
      setTimeout(() => note(String(quiet('adb', 'shell', 'am', 'start', '-W', '-n', `${APP}/app.concretelax.MainActivity`)).trim()), 1000);
      return log;
    },
    shot: (f) => writeFileSync(f, quiet('adb', 'exec-out', 'screencap', '-p')),
    back: () => quiet('adb', 'shell', 'input', 'keyevent', '4'),
    tap: (x, y, k) => quiet('adb', 'shell', 'input', 'tap', String(Math.round(x * k)), String(Math.round(y * k))),
    stop: () => quiet('adb', 'shell', 'am', 'force-stop', APP),
  },
  ios: {
    start: () => spawn('xcrun', ['simctl', 'launch', '--console-pty', '--terminate-running-process', 'booted', APP]),
    shot: (f) => quiet('xcrun', 'simctl', 'io', 'booted', 'screenshot', f),
    // (no BACK on an iPhone, and no hand here to touch it with)
    back() {},
    tap() {},
    stop: () => quiet('xcrun', 'simctl', 'terminate', 'booted', APP),
  },
}[what];

let n = 0;
let rest = '';
let over = false;
const log = phone.start();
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
  end('RAN OUT OF TIME');
}, 12 * 60e3);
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
    note(say);
    const [k, ...a] = say.split(' ');
    if (k === 'shot') phone.shot(join(out, `${String(++n).padStart(2, '0')}-${a[0]}.png`));
    else if (k === 'back') phone.back();
    else if (k === 'tap') phone.tap(+a[0], +a[1], +a[2]);
    else if (k === 'done') end('done');
  }
};
log.stdout.on('data', hear);
log.stderr.on('data', hear);
log.on('close', () => end('IT STOPPED TALKING'));
