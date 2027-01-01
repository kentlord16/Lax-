import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { type Plugin, defineConfig } from 'vite';
import pkg from './package.json' with { type: 'json' };

// Relative base so the same build works in Capacitor, on GitHub Pages under
// /<repo>/, or at a domain root.
const stamp = new Date().toISOString().slice(2, 10).replace(/-/g, '');

/** What's in each pack of models, in eight letters. They go in its address (src/game/packs.ts). */
const models = new URL('./public/models/', import.meta.url);
const packs = Object.fromEntries(
  readdirSync(models)
    .filter((f) => f.endsWith('.bin'))
    .map((f) => [f.slice(0, -4), createHash('sha1').update(readFileSync(new URL(f, models))).digest('hex').slice(0, 8)]),
);

/** The page as it's sent out: where the site is (a picture in a message has to say so in full), the letters it'll want asked for
 *  straight away and not once it's all been read, the style sheet after the opening picture, so that's up while it's coming, and the
 *  names of everything it's made of, for keeping it all on the phone (public/sw.js). */
const page: Plugin = {
  name: 'page',
  transformIndexHtml: {
    order: 'post',
    handler(html, { bundle }) {
      const site = process.env.VITE_SITE || 'https://kentlord16.github.io/Lax-/';
      const css = /\s*(<link rel="stylesheet"[^>]*>)/.exec(html);
      const out = css ? html.replace(css[0], '').replace('</body>', () => `  ${css[1]}\n  </body>`) : html;
      const built = Object.keys(bundle || {});
      const files = [...built.filter((f) => /^assets\/.*\.(js|css|woff2)$/.test(f)), ...Object.entries(packs).map(([n, v]) => `models/${n}.bin?v=${v}`)];
      return {
        html: out.split('%SITE%').join(site),
        tags: [
          ...built
            .filter((f) => /\/(anton-latin-400|permanent-marker-latin-400|marks-)[^/]*\.woff2$/.test(f))
            .map((f) => ({ tag: 'link', attrs: { rel: 'preload', as: 'font', type: 'font/woff2', crossorigin: true, href: `./${f}` }, injectTo: 'head' as const })),
          ...(built.length ? [{ tag: 'meta', attrs: { name: 'files', content: files.join(' ') }, injectTo: 'head' as const }] : []),
        ],
      };
    },
  },
};

export default defineConfig({
  base: './',
  plugins: [page],
  define: { __VER__: JSON.stringify(pkg.version), __STAMP__: JSON.stringify(stamp), __PACKS__: JSON.stringify(packs) },
  build: { target: 'es2020' },
});
