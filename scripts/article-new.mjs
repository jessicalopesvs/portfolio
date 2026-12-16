/** npm run article:new -- "My new post" → data/articles/my-new-post.md (a draft) + its image folder. */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, articlePath, today } from './lib/articles.mjs';

const title = process.argv.slice(2).join(' ').trim();
const id = title.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
if (!id) {
  console.error('Usage: npm run article:new -- "My new post"');
  process.exit(1);
}
const file = articlePath(id);
if (existsSync(join(ROOT, file))) {
  console.error(`${file} already exists. Nothing was changed.`);
  process.exit(1);
}

mkdirSync(join(ROOT, 'assets/articles', id), { recursive: true });
writeFileSync(join(ROOT, file), `---
title: ${JSON.stringify(title)}
date: ${today()}
summary:
tags: []
draft: true
---

`, { flag: 'wx' });
console.log(`Created ${file}
Images go in assets/articles/${id}/ and are written as ![Description](../../assets/articles/${id}/photo.png)

  npm run dev                      to read it on the site
  npm run article:publish -- ${id}`);
