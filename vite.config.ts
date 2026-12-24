import { defineConfig } from 'vite';
import pkg from './package.json' with { type: 'json' };

// Relative base so the same build works in Capacitor, on GitHub Pages under
// /<repo>/, or at a domain root.
const stamp = new Date().toISOString().slice(2, 10).replace(/-/g, '');

export default defineConfig({
  base: './',
  define: { __VER__: JSON.stringify(pkg.version), __STAMP__: JSON.stringify(stamp) },
  build: { target: 'es2020' },
});
