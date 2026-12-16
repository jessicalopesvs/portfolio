/**
 * Reads the header of an article: simple `key: value` lines between two `---` lines.
 * Values: text (quotes optional), true / false, and lists like [javascript, gamedev].
 * Used by the article reader and by the Node scripts, so no DOM and no Node APIs here.
 */
const HEADER = /^﻿?---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/;

function parseValue(raw) {
  const v = raw.trim();
  if (/^".*"$/.test(v)) { try { return JSON.parse(v); } catch { return v.slice(1, -1); } }
  if (/^'.*'$/.test(v)) return v.slice(1, -1).replace(/''/g, "'");
  if (/^\[.*\]$/.test(v)) return v.slice(1, -1).split(',').map(parseValue).filter((item) => item !== '');
  if (v === 'true' || v === 'false') return v === 'true';
  return v;
}

/** @returns {{ data: Record<string, any>, body: string }} */
export function parseFrontmatter(src) {
  const match = src.match(HEADER);
  if (!match) return { data: {}, body: src };
  const data = {};
  for (const line of match[1].split(/\r?\n/)) {
    const pair = line.match(/^([A-Za-z][\w-]*):(.*)$/);
    if (pair) data[pair[1]] = parseValue(pair[2]);
  }
  return { data, body: src.slice(match[0].length) };
}
