import { defineConfig } from 'vite';
import { cpSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const root = fileURLToPath(new URL('.', import.meta.url));

/**
 * /data and /assets are fetched at runtime (JSON, icons, PDF, video), so they
 * are not part of the module graph. This plugin copies them verbatim into
 * dist/ so that editing a JSON file never requires touching code.
 */
function copyRuntimeFolders(folders) {
  return {
    name: 'copy-runtime-folders',
    apply: 'build',
    closeBundle() {
      for (const folder of folders) {
        const src = resolve(root, folder);
        if (existsSync(src)) cpSync(src, resolve(root, 'dist', folder), { recursive: true });
      }
    },
  };
}

export default defineConfig({
  // Relative base so the same build works on a GitHub Pages sub-path
  // (user.github.io/portfolio/) and on a custom domain.
  base: './',
  publicDir: false,
  plugins: [copyRuntimeFolders(['data', 'assets'])],
  build: {
    target: 'es2020',
    assetsInlineLimit: 0,
  },
});
