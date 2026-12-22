// App Store screenshots, straight from the running game: npx vite --port 5173, then
//   node scripts/store-shots.cjs [ids, e.g. 1,2,3] [out dir]      (needs Playwright)
// Each one is staged in the dev build, frozen, and set under a caption at 2796 x 1290 (6.7 inch, landscape).
const { chromium } = require('playwright');
const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ids = (process.argv[2] || '1,2,3,4,5').split(',');
const out = process.argv[3] || 'store';
const URL0 = 'http://127.0.0.1:5173/';
const day = new Date().toISOString().slice(0, 10);
const SAVE = { seenIntro: true, cash: 2480, rep: 940, repPeak: 940, stats: { games: 31, wins: 21, losses: 10, goals: 190, hits: 310, streak: 4, best: 7, onW: 0, onL: 0 }, daily: { day, streak: 5, best: 5 } };

const CAP = {
  1: ['HIT. DODGE. SCORE.', 'Street box lacrosse with no brakes'],
  2: ['PICK UP. PLAY.', 'One thumb to move, one to do damage'],
  3: ['WIN AND STAY ON', 'Draft a perk after every win. How far can you run?'],
  4: ['RULE THE ROOFTOPS', 'Six gritty arenas, ten crews to beat'],
  5: ['BUILD YOUR CREW', 'Recruit, upgrade, unlock. All of it by playing'],
};

/** Run the sim with the computer on both sides until `stop` says so. */
const ahead = (p, n, stop) =>
  p.evaluate(([n, stop]) => {
    const m = window.__m;
    const st = window.__dev.step;
    const ni = () => ({ mx: 0, my: 0, a: false, b: false, c: false, g: false, spr: false, ay: 0, az: -1, to: -1 });
    m.s.cfg.human = [false, false];
    const f = new Function('s', 'i', `return ${stop}`);
    for (let i = 0; i < n; i++) {
      st(m.s, [ni(), ni()]);
      if (f(m.s, i)) return i;
    }
    return -1;
  }, [n, stop]);

const start = async (p, arena, opp) => {
  await p.evaluate(([a, o]) => {
    const d = window.__dev;
    d.play({ kind: 'quick', teams: [d.save.crew, d.TEAMS[o]], arena: d.ARENAS.find((x) => x.id === a), diff: 1, qLen: 120, street: false }, true);
  }, [arena, opp]);
  await p.waitForFunction(() => window.__m && window.__m.me === 0 && window.__m.t > 0.05, null, { timeout: 40000 });
};

/** The follow camera, settled on the play as it stands. */
const settle = (p) =>
  p.evaluate(() => {
    const m = window.__m;
    m.freeze = 1e9;
    m.s.score = [4, 3];
    const b = m.s.ball;
    for (let i = 0; i < 200; i++) m.r.gl.follow(b.x + 6, b.y * 0.9, 0.03, false, 0);
  });

const SCENE = {
  async 1(p) {
    await start(p, 'docks', 5);
    // play the game out and keep the goal with the cleanest look at the scorer, face on, mates behind him
    await p.evaluate(() => {
      const m = window.__m;
      const st = window.__dev.step;
      const ni = () => ({ mx: 0, my: 0, a: false, b: false, c: false, g: false, spr: false, ay: 0, az: -1, to: -1 });
      m.s.cfg.human = [false, false];
      let best = null;
      let since = -1;
      for (let i = 0; i < 40000 && m.s.phase !== 5; i++) {
        st(m.s, [ni(), ni()]);
        const s = m.s;
        since = s.phase === 2 && s.lastScorer < 5 && !s.ps ? since + 1 : -1;
        if (since < 40 || since > 110 || since % 10) continue;
        const q = s.P[s.lastScorer];
        for (let k = 0; k < 72; k++) {
          const a = (k / 72) * Math.PI * 2;
          const front = Math.cos(a - q.face);
          if (front < 0.8) continue;
          let clear = 3.5;
          let behind = 0;
          for (const o of s.P) {
            if (o === q) continue;
            const dx = o.x - q.x;
            const dy = o.y - q.y;
            const along = dx * Math.cos(a) + dy * Math.sin(a);
            const off = Math.abs(dy * Math.cos(a) - dx * Math.sin(a));
            if (along > -2 && along < 17) clear = Math.min(clear, off);
            else if (along < 0 && along > -30 && off > 2 && off < 12) behind += o.team === 0 ? 1 : 0.4;
          }
          const v = clear * 1.5 + front + Math.min(3, behind) * 0.8;
          if (!best || v > best.v) best = { v, a, clear, behind, s: structuredClone(s) };
        }
      }
      Object.assign(m.s, best.s);
      const q = m.s.P[m.s.lastScorer];
      const a = best.a;
      // stick over his head in both hands (the celebration goes by scorer and score)
      m.s.score = [3 + ((4 - (m.s.lastScorer % 3)) % 3), 0];
      m.freeze = 1e9;
      m.r.gl.camOverride = { e: [q.x + Math.cos(a) * 15, 4, q.y + Math.sin(a) * 15], c: [q.x, 5.3, q.y] };
      document.getElementById('game').style.visibility = 'hidden';
      console.log('best', best.v.toFixed(1), best.clear.toFixed(1), best.behind.toFixed(1));
    });
  },
  async 2(p) {
    await start(p, 'lot', 5);
    await p.touchscreen.tap(800, 330);
    await ahead(p, 9000, 'i > 700 && s.phase === 1 && s.ball.owner >= 0 && s.ball.owner < 5 && s.ball.owner === s.ctrl[0] && s.ball.x > 44 && s.ball.x < 62 && Math.abs(s.ball.y) < 16');
    await settle(p);
  },
  async 3(p) {
    await p.locator('.tile', { hasText: 'WINNER STAYS' }).click();
    await sleep(700);
    await p.locator('.btn.pri', { hasText: 'GAME' }).click();
    await sleep(900);
    await p.locator('.btn', { hasText: 'PLAY · FIRST' }).click();
    await p.waitForFunction(() => window.__m && !window.__m.done && window.__m.me === 0, null, { timeout: 40000 });
    await p.evaluate(() => {
      const m = window.__m;
      m.s.score = [5, 3];
      m.s.winner = 0;
      m.s.phase = 5;
      m.s.pt = 0;
      m.endAt = m.t + 0.05;
    });
    await p.waitForSelector('.scr.draft', { timeout: 40000 });
    await sleep(1500);
  },
  async 4(p) {
    await start(p, 'roof', 5);
    await p.touchscreen.tap(800, 330);
    await ahead(p, 9000, 'i > 700 && s.phase === 1 && s.ball.mode === 3 && s.ball.from < 5 && s.ball.x > 62 && s.ball.x < 78');
    await settle(p);
  },
  async 5() {
    await sleep(2500);
  },
};

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  await Promise.all(
    ids.map(async (id) => {
      try {
        const ctx = await b.newContext({ viewport: { width: 932, height: 430 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2.5 });
        const run = { best: 9, runs: 5, wins: 20, cur: { seed: 77, spun: 0, redraws: 1, back: false, down: false, draft: false, gf: 22, ga: 11, cash: 210, n: 4, perks: { legs: 1, heater: 2, wallrat: 1 }, order: ['legs', 'heater', 'heater', 'wallrat'], log: [] } };
        await ctx.addInitScript((s) => {
          window.__fixedRes = true;
          localStorage.setItem('concrete-lax-gfx', s.run ? '0' : '2');
          localStorage.setItem('concrete-lax-save-v1', JSON.stringify(s));
        }, id === '3' ? { ...SAVE, run } : SAVE);
        const p = await ctx.newPage();
        p.setDefaultTimeout(60000);
        await p.goto(URL0);
        await sleep(2500);
        if (id === '3' || id === '5') {
          await p.mouse.click(460, 215);
          await p.waitForSelector('.tiles');
          await sleep(1500);
        }
        await SCENE[id](p);
        await sleep(6000);
        const pic = (await p.screenshot({ timeout: 90000 })).toString('base64');
        await ctx.close();
        // the caption sheet, set in the game's own type
        const c2 = await b.newContext({ viewport: { width: 1398, height: 645 }, deviceScaleFactor: 2 });
        await c2.addInitScript(() => localStorage.setItem('concrete-lax-gfx', '0'));
        const q = await c2.newPage();
        await q.goto(URL0);
        await sleep(800);
        await q.evaluate(async ([pic, big, small]) => {
          await document.fonts.load('italic 90px Anton');
          document.body.innerHTML = `<div style="position:fixed;inset:0;z-index:99999;overflow:hidden;background:radial-gradient(circle at 50% 60%,#ffe85c,#ffb218 60%,#f45410)">
            <div style="position:absolute;inset:-20% 58% -20% -30%;background:#0c0d10;transform:skewX(-14deg);opacity:.08"></div>
            <div style="position:absolute;left:0;right:0;top:20px;text-align:center;font:italic 400 82px/1 Anton,sans-serif;color:#0c0d10;letter-spacing:.5px">${big}</div>
            <div style="position:absolute;left:0;right:0;top:108px;text-align:center;font:600 24px/1.2 Inter,sans-serif;color:#33200a">${small}</div>
            <img src="data:image/png;base64,${pic}" style="position:absolute;left:50%;top:150px;width:1120px;margin-left:-560px;border:9px solid #0c0d10;border-radius:30px;box-shadow:0 18px 50px rgba(90,30,0,.5)">
          </div>`;
          await new Promise((r) => setTimeout(r, 400));
        }, [pic, ...CAP[id]]);
        await q.screenshot({ path: `${out}/shot-${id}.jpg`, type: 'jpeg', quality: 88, timeout: 90000 });
        await c2.close();
        console.log(id, 'ok');
      } catch (e) {
        console.log(id, 'FAIL', String(e).split('\n')[0]);
      }
    }),
  );
  await b.close();
})();
