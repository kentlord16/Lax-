// What an iPhone shows while the game's still getting up: the name on the dark, one square picture cut to every screen there is
// (a phone sees a band across the middle, so nothing's near the top or bottom). node scripts/store-splash.cjs [file]
const fs = require('fs');
const path = require('path');
const { launch } = require('./rig.cjs');

(async () => {
  const to = process.argv[2] || path.join(__dirname, '..', 'store', 'splash-2732.png');
  const font = (n) => fs.readFileSync(path.join(__dirname, '..', 'node_modules', '@fontsource', n, 'files', `${n}-latin-400-normal.woff2`)).toString('base64');
  const b = await launch();
  const p = await b.newPage({ viewport: { width: 2732, height: 2732 } });
  await p.setContent(`<style>
    @font-face { font-family: Head; src: url(data:font/woff2;base64,${font('anton')}); }
    html, body { margin: 0; height: 100%; background: #0c0d10; }
    body { display: grid; place-items: center; }
    div { font: italic 400 300px / 0.86 Head; text-align: center; transform: rotate(-4deg); color: #fff; letter-spacing: 6px; }
    b { display: block; font-weight: 400; font-size: 500px; letter-spacing: 9px; padding: 0 60px;
        background: linear-gradient(180deg, #fff3a8 8%, #ffe14a 38%, #ff9f2e 88%); -webkit-background-clip: text; color: transparent; }
  </style><div>CONCRETE<b>LAX</b></div>`);
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: to });
  await b.close();
  console.log(to, `${Math.round(fs.statSync(to).size / 1024)} KB`);
})();
