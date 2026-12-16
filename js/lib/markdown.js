/**
 * Minimal, dependency-free Markdown → HTML for the internal article reader.
 * Supports: headings, paragraphs, **bold**, *italic*, `code`, fenced code blocks,
 * links, images, unordered/ordered lists, blockquotes and horizontal rules.
 * Everything is HTML-escaped first, and link/image URLs are restricted to
 * http(s), mailto and relative paths. Articles write ../../assets/… (so editors can preview
 * them); `base` is the path from the page being shown to the site root.
 */

const escapeHTML = (s) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function safeHref(raw) {
  const url = raw.replace(/&amp;/g, '&');
  if (/^(https?:|mailto:)/i.test(url) || /^[./#a-z0-9_-]/i.test(url) && !/^[a-z][a-z0-9+.-]*:/i.test(url)) {
    return escapeHTML(url);
  }
  return '#';
}

/** ../../assets/x.png or assets/x.png → <base>assets/x.png */
const siteHref = (raw, base) => safeHref(raw.replace(/^(?:\.\.\/)*(?=assets\/)/, base));

function inline(text, base) {
  // Protect code spans from the other rules.
  const codes = [];
  let s = escapeHTML(text).replace(/`([^`]+)`/g, (_, code) => `\u0000${codes.push(code) - 1}\u0000`);
  s = s
    .replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_, alt, src) => `<img src="${siteHref(src, base)}" alt="${alt}" loading="lazy">`)
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, href) => `<a href="${siteHref(href, base)}" target="_blank" rel="noopener noreferrer">${label}</a>`)
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*\w])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>')
    .replace(/(^|\W)_([^_\s][^_]*)_(?=\W|$)/g, '$1<em>$2</em>');
  return s.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${codes[Number(i)]}</code>`);
}

export function renderMarkdown(src, { base = '' } = {}) {
  const lines = src.replace(/\r\n?/g, '\n').split('\n');
  const out = [];
  let i = 0;

  const isBlockStart = (l) => /^(#{1,6}\s|```|>\s?|[-*+]\s|\d+\.\s|(-{3,}|\*{3,})\s*$)/.test(l);

  while (i < lines.length) {
    const line = lines[i];

    if (!line.trim()) { i++; continue; }

    if (line.startsWith('```')) {
      const lang = escapeHTML(line.slice(3).trim());
      const code = [];
      i++;
      while (i < lines.length && !lines[i].startsWith('```')) code.push(lines[i++]);
      i++; // closing fence
      out.push(`<pre><code${lang ? ` data-lang="${lang}"` : ''}>${escapeHTML(code.join('\n'))}</code></pre>`);
      continue;
    }

    const heading = line.match(/^(#{1,6})\s+(.*)$/);
    if (heading) {
      const level = heading[1].length;
      out.push(`<h${level}>${inline(heading[2], base)}</h${level}>`);
      i++;
      continue;
    }

    if (/^(-{3,}|\*{3,})\s*$/.test(line)) { out.push('<hr>'); i++; continue; }

    if (/^>\s?/.test(line)) {
      const quote = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) quote.push(lines[i++].replace(/^>\s?/, ''));
      out.push(`<blockquote>${renderMarkdown(quote.join('\n'), { base })}</blockquote>`);
      continue;
    }

    const listMatch = line.match(/^([-*+]|\d+\.)\s+/);
    if (listMatch) {
      const ordered = /\d/.test(listMatch[1]);
      const re = ordered ? /^\d+\.\s+/ : /^[-*+]\s+/;
      const items = [];
      while (i < lines.length && re.test(lines[i])) items.push(`<li>${inline(lines[i++].replace(re, ''), base)}</li>`);
      out.push(ordered ? `<ol>${items.join('')}</ol>` : `<ul>${items.join('')}</ul>`);
      continue;
    }

    const para = [];
    while (i < lines.length && lines[i].trim() && !isBlockStart(lines[i])) para.push(lines[i++]);
    out.push(`<p>${inline(para.join(' '), base)}</p>`);
  }
  return out.join('\n');
}
