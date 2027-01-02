// The store page's pictures, taken on the same floor as its film (trailer-scenes.cjs): each one's a moment of a shot, with
// words of its own over it. Start the dev server (npx vite --port 5173), then:
//   node scripts/store-shots.cjs [ids, e.g. 1,2,3 | all] [dir] [phone | pad | play]
// phone: 2796 x 1290 (6.7 and 6.9 inch), pad: 2752 x 2064 (13 inch iPad), play: 1024 x 500 (Google Play's banner, one picture).
// About a minute each. The order's the order they go up in: the first is the one people see in a search.
//   node scripts/store-shots.cjs event [dir] [months, e.g. oct,dec | all]
// a month's cards for both stores' events, with nothing written on them: <month>-card.jpg 1920 x 1080, -page.jpg 1080 x 1920,
// -square.jpg 1080 x 1080.
//   node scripts/store-shots.cjs share [dir]
// what a link to the game turns into in a message: share.jpg 1200 x 630 (it lives in public/, index.html points at it).
const fs = require('fs');
const path = require('path');
const { launch, stage, tick } = require('./rig.cjs');

/** Which shot, how many seconds into it, what it says, and where. `all`: every frame's drawn on the way (snow keeps its
 *  tracks that way). `hide`: anything the words would land on. `tall`: where they are on a tablet, if it's somewhere else. `cam`: from
 *  somewhere other than the film sees it (the same as a scene's own: see `cam` in trailer-scenes.cjs). */
const SHOTS = {
  // (down by the far post with him coming at you: the replays' `lens`. The man behind has just swung and missed: without the
  // streak his stick leaves, which would go right across two faces)
  1: { of: 'score', at: 1.6, say: 'HIT. DODGE. *SCORE.*', cls: 'left still', cam: 'const h = m.s.P[2]; m.r.gl.arcs.length = 0; return { e: [88.8, 1.5, 6.6], c: [h.x * 0.75 + 20, 4.3, h.y * 0.85 + 0.6], f: 0.78, at: [h.x, 5, h.y], lag: 0.08 };' },
  // (from alongside: his shoulder's in, and both the other man's feet are off the floor)
  2: { of: 'hit', at: 0.84, say: 'HIT *EVERYTHING.*', cls: 'left slim low', cam: 'const h = m.s.P[1], v = m.s.P[7]; return { e: [h.x - 11, 2.6, h.y - 2], c: [h.x + 1, 5, h.y - (innerWidth < innerHeight * 1.6 ? 0.7 : 1.9)], f: 0.74, at: [v.x, 4, v.y], lag: 0.05 };' },
  // (it's just gone in)
  3: { of: 'rapid', at: 0.34, say: '60 SECONDS. *GO.*', cls: 'left still' },
  4: { of: 'snap', at: 0.77, say: 'TIME IT. *GREEN.*', cls: 'left slim', cam: 'const h = m.s.P[2]; return { e: [56, 7, 17], c: [80, 3.4, 4], f: 0.76, at: [h.x, 4, h.y], lag: 0.05 };' },
  5: { of: 'perks', at: 1.75, say: 'WIN. *STAY* *ON.* MIX PERKS.', cls: 'tiny up right' },
  6: { of: 'call', at: 1.0, say: 'THEY *CALL.* YOU *ANSWER.*', cls: 'left slim low', hide: '.rgbook, .rgx .plate' },
  7: { of: 'map', at: 1.6, say: 'TAKE THE *CITY.*', cls: 'left still up', hide: '.toast' },
  8: { of: 'you', at: 2.3, say: 'MAKE HIM *YOU.*', cls: 'left one low', tall: 'right one side' },
  9: { of: 'snow', at: 1.0, say: 'REAL *WEATHER.*', cls: 'left still', all: true },
  10: { of: 'end', at: 0.8, say: 'LIFT *IT.*', cls: 'right still' },
};
const LOGO = '<div class="logo"><div class="l1">CONCRETE</div><div class="l2">LAX</div><div class="tag">box lacrosse. no mercy.</div></div>';
const SIZE = { phone: { w: 932, h: 430, dpr: 3 }, pad: { w: 1376, h: 1032, dpr: 2 } };
/** The two with the game's name on them instead of words: the first picture's dive, and where the name goes. In the banner he's a
 *  bit further over, clear of the middle: that's where Google puts the play button once there's a video. */
const NAMED = {
  share: { file: 'share.jpg', w: 800, h: 420, dpr: 1.5, out: [1200, 630], logo: 'inset:auto auto 16px 20px;transform:scale(1.02)' },
  play: { file: 'play-1024x500.jpg', w: 1024, h: 500, dpr: 2, out: [1024, 500], logo: 'inset:auto auto 20px 32px;transform:scale(1.08)', cam: SHOTS[1].cam.replace('4.3, h.y * 0.85 + 0.6]', '4.05, h.y * 0.85 + 3.6]') },
};
/** The three a month's event wants, and how far into the scene they're taken. */
const EVENT = { card: { w: 960, h: 540 }, page: { w: 540, h: 960 }, square: { w: 540, h: 540 } };
const EVENT_AT = 1.12;
/** Nobody's caught with his eyes shut. */
const cheese = (p) => p.evaluate(() => {
  const g = window.__m?.r.gl;
  if (g) Object.defineProperty(g, 'cheese', { get: () => true, set() {} });
});
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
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
  const ids = which === 'share' ? ['share'] : kind === 'play' ? ['play'] : which === 'all' ? Object.keys(SHOTS) : which.split(',');
  fs.mkdirSync(dir, { recursive: true });
  const b = await launch();
  if (which === 'event') {
    for (const mon of !process.argv[4] || process.argv[4] === 'all' ? MONTHS : process.argv[4].split(',')) {
      // (set up on a page the size of a stamp, which is quick, and grown for each of the three)
      const { p, ctx } = await stage(b, 'event', { w: 320, h: 180, dpr: 2, qs: `?month=${mon}` });
      await cheese(p);
      let i = 0;
      for (const n = Math.round(EVENT_AT * FPS) - 3; i < n; i++) await tick(p, i, 1000 / FPS, true);
      for (const [k, Z] of Object.entries(EVENT)) {
        await p.setViewportSize({ width: Z.w, height: Z.h });
        await p.evaluate(() => window.__frame());
        // (word of the new size can come late, and it empties the glass till the next tick: an empty one's a tenth the size)
        let png = Buffer.alloc(0);
        for (let go = 0; go < 4 && png.length < 2e5; go++) {
          for (const n = i + 2; i < n; i++) await tick(p, i, 1000 / FPS);
          png = await p.screenshot({ timeout: 90000 });
        }
        const out = path.join(dir, `${mon}-${k}.jpg`);
        await write(b, png, Z.w * 2, Z.h * 2, out);
        console.log(out, fs.statSync(out).size);
      }
      await ctx.close();
    }
    await b.close();
    return;
  }
  for (const id of ids) {
    const N = NAMED[id];
    const S = N ? { ...SHOTS[1], say: '', cam: N.cam || SHOTS[1].cam } : SHOTS[id];
    const Z = N || SIZE[kind];
    const { p, ctx } = await stage(b, S.of, Z);
    await cheese(p);
    await p.evaluate(() => {
      window.__words = window.__say;
      window.__say = () => {};
    });
    if (S.cam) await p.evaluate((f) => window.__shoot(new Function('m', 't', 'c', 'S', f)), S.cam);
    if (S.hide) await p.addStyleTag({ content: `${S.hide} { visibility: hidden !important; }` });
    const n = Math.round(S.at * FPS);
    // (the words are in place well before it's taken)
    if (S.say) await p.evaluate(([t, s, c]) => window.__at(t, () => window.__words(s, c, 40)), [Math.max(0, S.at - 0.7), S.say, (kind === 'pad' && S.tall) || S.cls]);
    for (let i = 0; i <= n; i++) await tick(p, i, 1000 / FPS, !S.all && i < n);
    if (N) {
      await p.evaluate(([logo, at]) => {
        const el = Object.assign(document.createElement('div'), { className: 'scr title still', innerHTML: logo });
        el.style.cssText = `display:block;padding:0;z-index:99;background:none;transform-origin:0 100%;${at}`;
        document.body.appendChild(el);
      }, [LOGO, N.logo]);
      await p.waitForTimeout(300);
    }
    const out = path.join(dir, N ? N.file : `${kind === 'pad' ? 'pad' : 'shot'}-${id}.jpg`);
    await write(b, await p.screenshot({ timeout: 90000 }), ...(Z.out || [Z.w * Z.dpr, Z.h * Z.dpr]), out);
    await ctx.close();
    console.log(out, fs.statSync(out).size);
  }
  await b.close();
})();
