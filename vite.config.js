import { defineConfig } from 'vite';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { articlePath, loadArticles, renderArticlePage } from './scripts/lib/articles.mjs';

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

/**
 * The blog: data/articles/*.md → data/articles.json (the list) + articles/<id>/ (a page per article).
 *  - dev: everything, with drafts and scheduled articles labelled
 *  - build: only what is published today; unpublished texts are taken out of dist/
 */
function articles() {
  const author = () => JSON.parse(readFileSync(resolve(root, 'data/profile.json'), 'utf8')).name;
  return {
    name: 'articles',
    configureServer(server) {
      server.watcher.on('all', (_, file) => {
        if (file.startsWith(resolve(root, 'data/articles'))) server.ws.send({ type: 'full-reload' });
      });
      server.middlewares.use((req, res, next) => {
        const path = req.url.split('?')[0];
        if (path === '/data/articles.json') {
          const all = loadArticles(root);
          for (const a of all) for (const e of a.errors) server.config.logger.warn(`${articlePath(a.id)}: ${e}`);
          res.setHeader('Content-Type', 'application/json');
          res.setHeader('Cache-Control', 'no-store');
          res.end(JSON.stringify({ articles: all.map((a) => ({ ...a.entry, status: a.status })) }));
          return;
        }
        const id = path.match(/^\/articles\/([a-z0-9-]+)\/$/)?.[1];
        const article = id && loadArticles(root).find((a) => a.id === id && a.entry.markdown);
        if (!article) { next(); return; }
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.end(renderArticlePage(article, author()));
      });
    },
    closeBundle: {
      order: 'post', // after copyRuntimeFolders
      sequential: true,
      handler() {
        const online = loadArticles(root).filter((a) => a.status === 'published');
        const errors = online.flatMap((a) => a.errors.map((e) => `${articlePath(a.id)}: ${e}`));
        if (errors.length) throw new Error(`Articles with problems:\n${errors.join('\n')}`);

        // Start from an empty folder, so nothing unpublished can slip through.
        rmSync(resolve(root, 'dist/data/articles'), { recursive: true, force: true });
        mkdirSync(resolve(root, 'dist/data/articles'));
        for (const a of online) writeFileSync(resolve(root, 'dist', articlePath(a.id)), a.src);
        writeFileSync(resolve(root, 'dist/data/articles.json'), JSON.stringify({ articles: online.map((a) => a.entry) }, null, 2));
        for (const a of online.filter((o) => o.entry.markdown)) {
          const dir = resolve(root, 'dist/articles', a.id);
          mkdirSync(dir, { recursive: true });
          writeFileSync(resolve(dir, 'index.html'), renderArticlePage(a, author()));
        }
      },
    },
  };
}

export default defineConfig({
  // Relative base so the same build works on a GitHub Pages sub-path
  // (user.github.io/portfolio/) and on a custom domain.
  base: './',
  publicDir: false,
  plugins: [copyRuntimeFolders(['data', 'assets']), articles()],
  build: {
    target: 'es2020',
    assetsInlineLimit: 0,
  },
});
