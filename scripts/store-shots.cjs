// The store page's pictures, taken on the same floor as its film (trailer-scenes.cjs): each one's a moment of a shot, with
// words of its own over it. Start the dev server (npx vite --port 5173), then:
//   node scripts/store-shots.cjs [ids, e.g. 1,2,3 | all] [dir] [phone | pad | play]
// phone: 2796 x 1290 (6.7 and 6.9 inch), pad: 2752 x 2064 (13 inch iPad), play: 1024 x 500 (Google Play's banner, one picture).
// About a minute each. The order's the order they go up in: the first is the one people see in a search.
const fs = require('fs');
const path = require('path');
const { launch, stage, tick } = require('./rig.cjs');

/** Which shot, how many seconds into it, what it says, and where. `all`: every frame's drawn on the way (snow keeps its
 *  tracks that way). `hide`: anything the words would land on. */
const SHOTS = {
  1: { of: 'hit', at: 1.0, say: 'HIT. DODGE. *SCORE.*', cls: 'left still' },
  2: { of: 'rapid', at: 1.35, say: '60 SECONDS. *GO.*', cls: 'left still' },
  3: { of: 'perks', at: 1.0, say: 'WIN. *STAY* *ON.* STACK PERKS.', cls: 'tiny up right' },
  4: { of: 'score', at: 1.6, say: 'LEAVE YOUR *FEET.*', cls: 'left still' },
  5: { of: 'map', at: 1.6, say: 'TAKE THE *CITY.*', cls: 'left still up', hide: '.toast' },
  6: { of: 'you', at: 2.3, say: 'MAKE HIM|*YOU.*', cls: 'left pair', hide: '.yoplate' },
  7: { of: 'snow', at: 1.0, say: 'REAL *WEATHER.*', cls: 'left still', all: true },
  8: { of: 'end', at: 0.95, say: 'LIFT *IT.*', cls: 'right still' },
};
const SIZE = { phone: { w: 932, h: 430, dpr: 3 }, pad: { w: 1376, h: 1032, dpr: 2 }, play: { w: 1024, h: 500, dpr: 1 } };
const FPS = 30;

/** Written out at exactly the size the shop asks for, or it's turned away: a tablet's page is blown up to fit, and can come out a dot short. */
async function write(b, png, w, h, out) {
  const p = await b.newPage();
  const jpg = await p.evaluate(async ([png, w, h]) => {
    const pic = await createImageBitmap(await (await fetch('data:image/png;base64,' + png)).blob());
    const cv = Object.assign(document.createElement('canvas'), { width: w, height: h });
    cv.getContext('2d').drawImage(pic, 0, 0, w, h);
    return cv.toDataURL('image/jpeg', 0.88).split(',')[1];
  }, [png.toString('base64'), w, h]);
  await p.close();
  fs.writeFileSync(out, Buffer.from(jpg, 'base64'));
}

(async () => {
  const [, , which = 'all', dir = 'store', kind = 'phone'] = process.argv;
  const ids = kind === 'play' ? ['play'] : which === 'all' ? Object.keys(SHOTS) : which.split(',');
  fs.mkdirSync(dir, { recursive: true });
  const b = await launch();
  for (const id of ids) {
    // (the banner is the end of the film: the cup, the crew and the name)
    const S = id === 'play' ? { of: 'end', at: 2.4 } : SHOTS[id];
    const { p, ctx } = await stage(b, S.of, SIZE[kind]);
    await p.evaluate((own) => {
      if (own) return;
      window.__words = window.__say;
      window.__say = () => {};
    }, id === 'play');
    if (S.hide) await p.addStyleTag({ content: `${S.hide} { visibility: hidden !important; }` });
    const n = Math.round(S.at * FPS);
    // (the words are in place well before it's taken)
    if (S.say) await p.evaluate(([t, s, c]) => window.__at(t, () => window.__words(s, c, 40)), [Math.max(0, S.at - 0.7), S.say, S.cls]);
    for (let i = 0; i <= n; i++) await tick(p, i, 1000 / FPS, !S.all && i < n);
    const out = path.join(dir, id === 'play' ? 'play-1024x500.jpg' : `${kind === 'pad' ? 'pad' : 'shot'}-${id}.jpg`);
    const Z = SIZE[kind];
    await write(b, await p.screenshot({ timeout: 90000 }), Z.w * Z.dpr, Z.h * Z.dpr, out);
    await ctx.close();
    console.log(out, fs.statSync(out).size);
  }
  await b.close();
})();
