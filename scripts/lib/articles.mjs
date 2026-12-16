/**
 * The blog, read from data/articles/*.md (one file per article, file name = id).
 * Shared by vite.config.js and the article:new / article:publish commands.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, relative, resolve, sep } from 'node:path';
import { parseFrontmatter } from '../../js/lib/frontmatter.js';
import { renderMarkdown } from '../../js/lib/markdown.js';

export const SITE = 'https://jessicalopes.eu/';
export const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const DIR = 'data/articles';
const DEFAULT_COVER = 'assets/og-image.png';

export const articlePath = (id) => `${DIR}/${id}.md`;

/** Today in Dublin, as YYYY-MM-DD. */
export const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Dublin' });

const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s))
  && new Date(s).toISOString().startsWith(s);

/** Image targets in the Markdown, ignoring code. */
function imagesIn(body) {
  const text = body.replace(/^```[\s\S]*?^```/gm, '').replace(/`[^`\n]+`/g, '');
  return [...text.matchAll(/!\[[^\]]*\]\(([^)]*)\)/g)].map((m) => m[1]);
}

/**
 * Parse one article.
 * `files` are the local images it uses; `errors` is what must be fixed before publishing.
 */
export function parseArticle(id, src, root = ROOT) {
  const { data, body } = parseFrontmatter(src);
  const errors = [];
  const files = new Set();

  const localFile = (ref) => {
    if (/^https?:/i.test(ref)) return null;
    if (/\s/.test(ref)) { errors.push(`image path has spaces, rename the file: ${ref}`); return null; }
    const path = ref.replace(/^(\.\.\/)+(?=assets\/)/, '');
    const full = resolve(root, path);
    if (!path.startsWith('assets/') || !full.startsWith(resolve(root, 'assets') + sep)) {
      errors.push(`image must be inside assets/ (write ../../assets/…): ${ref}`);
      return null;
    }
    if (!existsSync(full) || !statSync(full).isFile()) { errors.push(`image not found: ${ref}`); return null; }
    files.add(relative(root, full).split(sep).join('/'));
    return path;
  };

  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id)) errors.push('the file name may only have a-z, 0-9 and hyphens');
  if (!data.title) errors.push('title is missing');
  if (!data.summary) errors.push('summary is missing');
  if (!isDate(String(data.date ?? ''))) errors.push('date is missing or not in the format 2027-01-15');
  if (data.tags !== undefined && !Array.isArray(data.tags)) errors.push('tags must be a list: [javascript, gamedev]');
  if (!body.trim() && !data.url) errors.push('the article has no text');
  if (/^\s*#\s/.test(body)) errors.push('remove the "# Title" from the text: the title comes from the header');
  imagesIn(body).forEach(localFile);
  const cover = data.cover ? localFile(data.cover) : null;

  const status = data.draft === true ? 'draft' : data.date > today() ? 'scheduled' : 'published';
  return {
    id, src, body, errors, status, cover, files: [...files],
    entry: {
      id,
      title: data.title || id,
      date: data.date,
      summary: data.summary,
      ...(body.trim() ? { markdown: articlePath(id) } : {}),
      ...(data.url ? { url: data.url } : {}),
      tags: Array.isArray(data.tags) ? data.tags : [],
    },
  };
}

export const loadArticle = (id, root = ROOT) => parseArticle(id, readFileSync(join(root, articlePath(id)), 'utf8'), root);

export const loadArticles = (root = ROOT) => readdirSync(join(root, DIR))
  .filter((f) => f.endsWith('.md'))
  .map((f) => loadArticle(f.slice(0, -3), root));

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/**
 * Stand-alone page at /articles/<id>/, for link previews and search engines.
 * Shared links (with utm_ parameters) go on to the article inside the desktop, where consent
 * and analytics live.
 */
export function renderArticlePage({ entry, body, cover }, author = 'Jéssica Lopes') {
  const url = `${SITE}articles/${entry.id}/`;
  const image = SITE + (cover ?? DEFAULT_COVER);
  const desktop = `#articles/${entry.id}`;
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <script>if (/[?&]utm_/.test(location.search)) location.replace('../../' + location.search + '${desktop}');</script>
  <title>${esc(entry.title)} — ${esc(author)}</title>
  <meta name="description" content="${esc(entry.summary)}">
  <link rel="canonical" href="${url}">
  <link rel="icon" href="../../assets/icons/favicon.svg" type="image/svg+xml">
  <meta property="og:type" content="article">
  <meta property="og:title" content="${esc(entry.title)}">
  <meta property="og:description" content="${esc(entry.summary)}">
  <meta property="og:url" content="${url}">
  <meta property="og:image" content="${esc(image)}">
  <meta property="article:published_time" content="${esc(entry.date)}">
  <meta name="author" content="${esc(author)}">
  <meta name="twitter:card" content="summary_large_image">
  <style>
    body { margin: 0; background: #3a6ea5; color: #000; font: 16px/1.65 Tahoma, Verdana, "Segoe UI", system-ui, sans-serif; }
    main { box-sizing: border-box; max-width: 760px; margin: 24px auto; padding: 24px 32px 32px; background: #fff; border: 3px solid #0842d0; border-radius: 8px; }
    @media (max-width: 767px) { main { margin: 0; padding: 18px; border: 0; border-radius: 0; } }
    h1, h2, h3, h4 { color: #0a246a; line-height: 1.25; }
    a { color: #0033cc; }
    img { max-width: 100%; height: auto; }
    pre { padding: 10px; overflow: auto; background: #f4f4f4; border: 1px solid #ddd; }
    code { font: 14px "Lucida Console", "Courier New", monospace; }
    blockquote { margin: 0 0 12px; padding: 4px 12px; border-left: 3px solid #9db9eb; color: #444; }
    .meta { color: #5d5d5d; font-size: 14px; }
    .open { display: inline-block; padding: 6px 14px; border-radius: 3px; background: #2f8a2f; color: #fff; font-weight: bold; text-decoration: none; }
  </style>
</head>
<body>
  <main>
    <p><a class="open" href="../../${desktop}">Open in the desktop</a></p>
    <article>
      <h1>${esc(entry.title)}</h1>
      <p class="meta">${esc(author)} · <time datetime="${esc(entry.date)}">${esc(entry.date)}</time></p>
${renderMarkdown(body, { base: '../../' })}
    </article>
  </main>
</body>
</html>
`;
}
