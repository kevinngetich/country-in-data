import { defineConfig } from 'vite';

// Note to self: If you change the repo name, make sure to update this variable as well.
const GITHUB_REPO = 'country-in-data';

export default defineConfig(({ command }) => ({
  base: command === 'build' ? `/${GITHUB_REPO}/` : '/',
  server: { port: 5173, open: true },
  build: { outDir: 'dist', sourcemap: true },
}));
