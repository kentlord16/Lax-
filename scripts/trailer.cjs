// THE STORE PAGE'S FILM, shot from the running game a frame at a time. Start the dev server (npx vite --port 5173), then:
//   node scripts/trailer.cjs shoot <scene csv | all> <dir> [draft | dry]   every frame of those scenes, and what was heard
//                                             when (draft: quick and rough; dry: no pictures, only a list of what happens, for LEN seconds)
//   node scripts/trailer.cjs cut <dir> <out.mp4>                       put together, with the game's own music under it
// What's in it is in trailer-scenes.cjs, how it's done in rig.cjs. 1920 x 886 at 30 a second is what App Store Connect wants
// from a landscape phone; `W`, `H` and `DPR` in the environment change that (960x540 at 2 for a 16:9 one). About two seconds
// a frame at full quality, so leave it running; several scenes can be shot at once. Needs Playwright and ffmpeg.
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { URL0, launch, stage, tick } = require('./rig.cjs');
const { SCENES, ORDER } = require('./trailer-scenes.cjs');

const [, , what = 'shoot', a1 = 'all', a2 = 'trailer', a3 = ''] = process.argv;
const W = +(process.env.W || 960);
const H = +(process.env.H || 443);
const FPS = 30;
const BEAT = 60 / 96;

/** How many frames a scene of so many beats gets, starting so many beats in: the odd half frames even out over the film. */
const frames = (at, beats) => Math.round((at + beats) * BEAT * FPS) - Math.round(at * BEAT * FPS);

async function shoot(b, name, dir, draft, dry) {
  const S = SCENES[name];
  const out = path.join(dir, name);
  if (!dry) fs.mkdirSync(out, { recursive: true });
  const { p, ctx } = await stage(b, name, { w: W, h: H, dpr: draft ? 1 : +(process.env.DPR || 2), gfx: draft ? '1' : '2' });
  if (dry)
    await p.evaluate(() => {
      const m = window.__m;
      window.__log = [];
      if (!m) return;
      const t0 = window.__now();
      const at = () => ((window.__now() - t0) / 1000).toFixed(2);
      const ev = m.events.bind(m);
      m.events = (e) => {
        for (const x of e) if (!/^(bounce|read)$/.test(x.k)) window.__log.push([at(), x.k, x.t ?? '', x.p ?? '', x.p2 ?? '', x.v ?? '', x.s ?? ''].join(' ').trim());
        return ev(e);
      };
      const R = m.o.rapid?.run;
      const see = R && R.see.bind(R);
      if (R)
        R.see = (s) => {
          const l = see(s);
          for (const x of l) if (x.k !== 'tick') window.__log.push(`${at()} -- ${x.k} ${x.name || x.why || x.v || ''} x${R.mult} row ${R.row}`);
          return l;
        };
    });
  const n = Math.ceil((dry && process.env.LEN ? +process.env.LEN / BEAT : S.beats) * BEAT * FPS);
  const from = await p.evaluate(() => window.__now());
  const every = draft ? 3 : 1;
  const t0 = Date.now();
  for (let i = 0; i < n; i++) {
    await tick(p, i, 1000 / FPS, dry || i % every !== 0);
    if (!dry && i % every === 0) await p.screenshot({ path: path.join(out, `${String(i / every).padStart(4, '0')}.jpg`), type: 'jpeg', quality: draft ? 80 : 96 });
  }
  if (dry) {
    console.log(`${name} (${(S.beats * BEAT).toFixed(2)} s)\n  ` + (await p.evaluate(() => window.__log)).join('\n  '));
    return ctx.close();
  }
  const log = await p.evaluate((from) => ({ cues: window.__cues.map((c) => ({ ...c, t: (c.t - from) / 1000 })), loud: window.__loud.map(([t, v]) => [(t - from) / 1000, v]) }), from);
  fs.writeFileSync(path.join(dir, name + '.json'), JSON.stringify({ n, len: S.beats * BEAT, ...log }));
  console.log(name, n, 'frames,', ((Date.now() - t0) / n).toFixed(0), 'ms each');
  await ctx.close();
}

/** The sound: every noise the game made while it was being filmed, where it made it, over its own beat. */
async function mix(dir, names, wav) {
  const b = await chromium.launch();
  const p = await b.newPage();
  await p.goto(URL0);
  const cues = [];
  const loud = [];
  let at = 0;
  for (const n of names) {
    const q = JSON.parse(fs.readFileSync(path.join(dir, n + '.json'), 'utf8'));
    const S = SCENES[n];
    for (const c of q.cues) if (c.t < q.len) cues.push({ ...c, t: at + c.t, vol: (c.vol ?? 1) * (S.vol ?? 0.8) });
    for (const c of S.cues || []) cues.push({ ...c, t: at + c.t });
    loud.push([at + 0.02, S.crowd ?? 0.4]);
    loud.push([at + q.len - 0.05, S.crowd2 ?? S.crowd ?? 0.4]);
    at += q.len;
  }
  const b64 = await p.evaluate(async ([len, cues, loud]) => {
    const { audio } = await import('/src/game/audio.ts');
    const buf = await audio.bounce(len, cues, loud, 0);
    const n = buf.length;
    const v = new DataView(new ArrayBuffer(44 + n * 4));
    const s = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
    s(0, 'RIFF');
    v.setUint32(4, 36 + n * 4, true);
    s(8, 'WAVEfmt ');
    v.setUint32(16, 16, true);
    v.setUint16(20, 1, true);
    v.setUint16(22, 2, true);
    v.setUint32(24, buf.sampleRate, true);
    v.setUint32(28, buf.sampleRate * 4, true);
    v.setUint16(32, 4, true);
    v.setUint16(34, 16, true);
    s(36, 'data');
    v.setUint32(40, n * 4, true);
    let top = 0;
    const ch = [0, 1].map((k) => buf.getChannelData(Math.min(k, buf.numberOfChannels - 1)));
    for (const c of ch) for (const x of c) top = Math.max(top, Math.abs(x));
    const g = 0.93 / Math.max(top, 0.01);
    for (let i = 0; i < n; i++) for (const k of [0, 1]) v.setInt16(44 + i * 4 + k * 2, Math.max(-1, Math.min(1, ch[k][i] * g)) * 32767, true);
    const u = new Uint8Array(v.buffer);
    let out = '';
    for (let i = 0; i < u.length; i += 32768) out += String.fromCharCode(...u.subarray(i, i + 32768));
    return btoa(out);
  }, [at, cues, loud]);
  fs.writeFileSync(wav, Buffer.from(b64, 'base64'));
  await b.close();
}

(async () => {
  const names = (what === 'shoot' && a1 !== 'all' ? a1.split(',') : ORDER).filter((n) => SCENES[n]);
  if (what === 'shoot') {
    const b = await launch();
    for (const n of names) await shoot(b, n, a2, a3 === 'draft', a3 === 'dry');
    await b.close();
    return;
  }
  // cut <dir> <out>
  const dir = a1;
  const out = a2.endsWith('.mp4') ? a2 : a2 + '.mp4';
  const have = names.filter((n) => fs.existsSync(path.join(dir, n + '.json')));
  const wav = path.join(dir, 'sound.wav');
  await mix(dir, have, wav);
  // what the App Store asks for: H.264 High 4.0 at up to 12 Mbit/s, HD colour, stereo AAC at 256. As loud as everything else on a phone.
  const ff = spawn(
    'ffmpeg',
    [
      ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(FPS), '-i', '-', '-i', wav],
      ['-vf', 'scale=in_range=pc:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p', '-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709'],
      ['-c:v', 'libx264', '-profile:v', 'high', '-level', '4.0', '-crf', '16', '-maxrate', '11.5M', '-bufsize', '16M'],
      ['-af', 'volume=8.5dB,alimiter=limit=0.8:level=false:attack=3:release=80', '-c:a', 'aac', '-b:a', '256k', '-ar', '48000'],
      ['-shortest', '-movflags', '+faststart', out],
    ].flat(),
    { stdio: ['pipe', 'inherit', 'inherit'] },
  );
  const done = new Promise((r, no) => ff.on('close', (c) => (c ? no(new Error('ffmpeg ' + c)) : r())));
  let at = 0;
  let total = 0;
  for (const n of have) {
    const { n: shot, len } = JSON.parse(fs.readFileSync(path.join(dir, n + '.json'), 'utf8'));
    const beats = len / BEAT;
    const fr = fs.readdirSync(path.join(dir, n)).filter((f) => f.endsWith('.jpg')).sort();
    // (a draft's only got every third one)
    const every = Math.max(1, Math.round(shot / fr.length));
    const want = frames(at, beats);
    for (let i = 0; i < want; i++) {
      const jpg = fs.readFileSync(path.join(dir, n, fr[Math.min(fr.length - 1, Math.floor(i / every))]));
      if (!ff.stdin.write(jpg)) await new Promise((r) => ff.stdin.once('drain', r));
    }
    at += beats;
    total += want;
  }
  ff.stdin.end();
  await done;
  console.log(out, total, 'frames,', (total / FPS).toFixed(2), 's,', fs.statSync(out).size, 'bytes');
})();
