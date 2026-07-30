import { defineConfig } from 'vite';

// GitHub Pages serves project sites from https://<user>.github.io/<repo>/,
// so assets need a base path. Set REPO_NAME in CI (see .github/workflows/deploy.yml)
// or hardcode it here. Local dev always uses '/'.
const repo = process.env.REPO_NAME;

export default defineConfig(({ command }) => ({
  base: command === 'build' && repo ? `/${repo}/` : '/',
  server: { port: 5173, open: true },
  build: { outDir: 'dist', sourcemap: true },
}));
