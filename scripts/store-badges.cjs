// The stickers as Game Center and Play Games want them: a picture each, 1024 x 1024, and a list of what to call them (id, name,
// what to do, what you did, points). Start the dev server (npx vite --port 5173), then:
//   node scripts/store-badges.cjs <dir>
// They get cut to a circle over there, so there's a bit of floor all round. Not kept in the repo: 40 pictures nobody'd read.
const fs = require('fs');
const path = require('path');
const { URL0, launch } = require('./rig.cjs');

const csv = (row) => row.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',');

(async () => {
  const dir = process.argv[2] || 'badges';
  fs.mkdirSync(dir, { recursive: true });
  const b = await launch();
  const p = await b.newPage({ viewport: { width: 1024, height: 1024 } });
  await p.goto(URL0);
  await p.waitForSelector('.tap');
  const list = await p.evaluate(async () => {
    const [{ TROPHIES }, { stickerId }, { sticker }, { STICKERS }] = await Promise.all(['/src/trophies.ts', '/src/boards.ts', '/src/ui/stickers.ts', '/src/data/stickers.ts'].map((f) => import(f)));
    const at = document.createElement('div');
    at.style.cssText = 'position:fixed;inset:0;z-index:999;display:grid;place-items:center;overflow:hidden';
    document.body.append(at);
    // (the city behind it can stop)
    window.requestAnimationFrame = () => 0;
    window.__badge = (id) => {
      const q = STICKERS[id];
      at.style.background = `radial-gradient(circle at 50% 42%, color-mix(in srgb, ${q.a} 34%, #1b1d23), #0c0d10 74%)`;
      const s = sticker(id);
      s.style.cssText = 'display:block;width:660px;height:660px;transform:rotate(-5deg);filter:drop-shadow(0 26px 22px rgba(0,0,0,.55))';
      s.firstChild.style.cssText = 'width:100%;height:100%;display:block';
      at.replaceChildren(s);
    };
    // (harder ones are worth more; both shops stop at 1,000 all told, with some kept back for stickers still to come, and Google wants fives)
    const pts = (c) => (c <= 60 ? 10 : c <= 100 ? 15 : c <= 150 ? 20 : 30);
    // (and these get what was left when they came along)
    const kept = { sidea: 10 };
    return TROPHIES.map((t) => ({ own: t.id, id: stickerId(t.id), name: t.name, text: t.text, pts: kept[t.id] || pts(t.cash) }));
  });
  const all = list.reduce((a, t) => a + t.pts, 0);
  if (all > 1000) throw new Error(`${all} points: 1,000's the most there can be`);
  for (const t of list) {
    await p.evaluate((id) => window.__badge(id), t.own);
    await p.screenshot({ path: path.join(dir, t.id + '.jpg'), type: 'jpeg', quality: 93 });
  }
  fs.writeFileSync(path.join(dir, 'list.csv'), [csv(['id', 'name', 'description', 'points']), ...list.map((t) => csv([t.id, t.name, t.text + '.', t.pts]))].join('\n') + '\n');
  console.log(`${list.length} of them, ${all} points, in ${dir}`);
  await b.close();
})();
