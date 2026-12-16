/**
 * npm run article:publish -- <id>
 * Checks the article, takes it out of draft, commits only the article and its images, and pushes main
 * (which deploys the site). Also used to update an article that is already online.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { ROOT, SITE, articlePath, loadArticle, loadArticles, parseArticle } from './lib/articles.mjs';

const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const fail = (message) => { console.error(`\n✗ ${message}`); process.exit(1); };

const id = (process.argv[2] ?? '').replace(/^.*\//, '').replace(/\.md$/, '');
if (!id || !existsSync(join(ROOT, articlePath(id)))) {
  const list = loadArticles().map((a) => `  ${a.id} (${a.status})`).join('\n');
  fail(`${id ? `There is no article "${id}".` : 'Say which article: npm run article:publish -- <id>'}\n\nArticles:\n${list}`);
}
if (git('branch', '--show-current') !== 'main') fail('Switch to the main branch first: git switch main');

const file = join(ROOT, articlePath(id));
const original = loadArticle(id).src;
// Only the header's own draft line, never the text.
const published = original.replace(/^(﻿?---[ \t]*\r?\n(?:(?!---).*\r?\n)*?)draft:.*\r?\n/, '$1');
const article = parseArticle(id, published);
if (article.errors.length) fail(`"${id}" is not ready:\n${article.errors.map((e) => `  - ${e}`).join('\n')}`);

const restore = () => writeFileSync(file, original);
writeFileSync(file, published);

let behind;
const paths = [articlePath(id), ...article.files];
try {
  console.log('Testing the build…');
  execFileSync(process.execPath, [join(ROOT, 'node_modules/vite/bin/vite.js'), 'build', '--logLevel', 'error'], { cwd: ROOT, stdio: 'inherit' });
  git('fetch', 'origin', 'main');
  behind = Number(git('rev-list', '--count', 'HEAD..origin/main'));
} catch (err) {
  restore();
  fail(`Nothing was published. ${err.stderr || err.message}`);
}

const changes = git('status', '--porcelain', '--untracked-files=all', '--', ...paths);
const unpushed = git('log', '--format=%h %s', 'origin/main..HEAD');
if (!changes && !unpushed) {
  restore();
  console.log('Nothing new to publish: this version is already online or on its way.');
  process.exit(0);
}

console.log(`\n${article.entry.title}\n${article.entry.date}${article.status === 'scheduled' ? ' (scheduled)' : ''}\n`);
if (changes) console.log(`Files to publish:\n${changes.split('\n').map((l) => `  ${l.trim()}`).join('\n')}`);
if (unpushed) console.log(`\nThese earlier commits are not online yet and will go too:\n${unpushed.replace(/^/gm, '  ')}`);
if (article.status === 'scheduled') {
  console.log('\nIt appears on the site in the first deploy of that day. Until then the text is already visible on GitHub, because the repository is public.');
}

const rl = createInterface({ input: process.stdin, output: process.stdout });
// Ctrl+C or a closed terminal counts as "no".
const answer = await Promise.race([
  rl.question('\nPublish? (y/N) '),
  new Promise((done) => { rl.once('close', () => done('')); rl.once('SIGINT', () => done('')); }),
]);
rl.close();
if (!/^(y|yes|s|sim)$/i.test(answer.trim())) {
  restore();
  console.log('\nCancelled. Nothing was changed.');
  process.exit(0);
}

try {
  if (changes) {
    const isNew = !git('ls-tree', '--name-only', 'HEAD', '--', articlePath(id));
    git('add', '--', ...paths);
    git('commit', '-m', `${isNew ? 'Publish' : 'Update'} article: ${article.entry.title}`, '--', ...paths);
  }
} catch (err) {
  fail(`The commit failed and nothing was published. ${err.stderr || err.message}`);
}

if (behind) {
  try {
    git('pull', '--rebase', '--autostash', 'origin', 'main');
  } catch (err) {
    try { git('rebase', '--abort'); } catch { /* it had not started */ }
    fail(`The article is committed on this computer but not published: GitHub has changes that conflict with yours.\n${err.stderr || err.message}`);
  }
}
try {
  git('push', 'origin', 'main');
} catch (err) {
  fail(`The article is committed on this computer but the push failed. Run the same command to try again.\n${err.stderr || err.message}`);
}

console.log(`\n✓ Sent. ${article.status === 'scheduled' ? `It goes online on ${article.entry.date}.` : 'It is online in a minute or two.'}`);
if (article.entry.markdown) {
  const url = `${SITE}articles/${id}/`;
  console.log(`\nLink:         ${url}\nFor LinkedIn: ${url}?utm_source=linkedin&utm_medium=social&utm_campaign=artigo-${id}&utm_content=post`);
}
