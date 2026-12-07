import { defineConfig } from 'vite';

// Relative base so the same build works in Capacitor, on GitHub Pages under
// /<repo>/, or at a domain root.
export default defineConfig({
  base: './',
  build: { target: 'es2020' },
});
