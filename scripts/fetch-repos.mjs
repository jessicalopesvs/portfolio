#!/usr/bin/env node
/**
 * Builds data/repos.json from the GitHub REST API.
 *
 * Config: data/repos.config.json
 *   user            GitHub username
 *   featured        repo names pinned at the top (in this order)
 *   exclude         repo names to hide
 *   includeForks    include forked repos (default false)
 *   includeArchived include archived repos (default false)
 *   max             maximum number of repos
 *
 * Usage: GITHUB_TOKEN=... node scripts/fetch-repos.mjs   (token optional locally, avoids rate limits)
 * The file is only rewritten when the repo data changed, so the daily Action
 * doesn't create empty commits.
 */
import { readFile, writeFile } from 'node:fs/promises';

const CONFIG_PATH = new URL('../data/repos.config.json', import.meta.url);
const OUTPUT_PATH = new URL('../data/repos.json', import.meta.url);

const config = JSON.parse(await readFile(CONFIG_PATH, 'utf8'));
const headers = {
  Accept: 'application/vnd.github+json',
  'User-Agent': 'portfolio-repos-sync',
  'X-GitHub-Api-Version': '2022-11-28',
  ...(process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}),
};

async function gh(url) {
  const res = await fetch(url, { headers });
  if (!res.ok) throw new Error(`GitHub API ${res.status} for ${url}: ${await res.text()}`);
  return res.json();
}

const featured = config.featured ?? [];
const exclude = new Set(config.exclude ?? []);

const all = await gh(`https://api.github.com/users/${encodeURIComponent(config.user)}/repos?per_page=100&type=owner&sort=pushed`);

const picked = all
  .filter((r) => !exclude.has(r.name))
  .filter((r) => config.includeForks || !r.fork)
  .filter((r) => config.includeArchived || !r.archived)
  .filter((r) => r.name !== `${config.user}.github.io` || featured.includes(r.name));

// Featured first (config order), then the rest by most recently pushed.
picked.sort((a, b) => {
  const fa = featured.indexOf(a.name);
  const fb = featured.indexOf(b.name);
  if (fa !== -1 || fb !== -1) return (fa === -1 ? Infinity : fa) - (fb === -1 ? Infinity : fb);
  return new Date(b.pushed_at) - new Date(a.pushed_at);
});

const repos = [];
for (const r of picked.slice(0, config.max ?? 30)) {
  const langs = await gh(r.languages_url).catch(() => ({}));
  repos.push({
    name: r.name,
    description: r.description ?? '',
    languages: Object.entries(langs).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([name]) => name),
    stars: r.stargazers_count,
    url: r.html_url,
    homepage: r.homepage || null,
    featured: featured.includes(r.name),
    updatedAt: r.pushed_at,
  });
}

let previous = null;
try { previous = JSON.parse(await readFile(OUTPUT_PATH, 'utf8')); } catch { /* first run */ }

if (previous && JSON.stringify(previous.repos) === JSON.stringify(repos)) {
  console.log(`repos.json unchanged (${repos.length} repos).`);
} else {
  const output = { generatedAt: new Date().toISOString(), user: config.user, repos };
  await writeFile(OUTPUT_PATH, `${JSON.stringify(output, null, 2)}\n`);
  console.log(`repos.json updated (${repos.length} repos).`);
}
