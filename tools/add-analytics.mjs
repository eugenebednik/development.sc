// Adds Cloudflare Web Analytics to the pages of blackbox.development.sc.
//
// development.sc and www.development.sc pass through Cloudflare, which adds the script to
// their pages by itself ("automatic setup"). blackbox.development.sc does not pass through
// Cloudflare, so that AI agents always reach it, and its pages get the script here instead.
// They are the built site of sc-blackbox-mcp, which carries no analytics of its own: only this
// server adds it, as that repository's site/serving.md says.
//
// The deploy runs it on its own copy of the repository, after tools/fill-facts.mjs and before
// the image is built. Nothing it writes is committed. Without a token it changes nothing.
//
//   node tools/add-analytics.mjs
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * The token of the site blackbox.development.sc in Cloudflare Web Analytics. It is not a
 * secret: it names the site to Cloudflare, opens nothing, and every visitor's browser
 * receives it with each page. It is not the token of development.sc, which Cloudflare adds
 * itself: Cloudflare takes that one's reports only from pages that pass through it.
 */
export const TOKEN = 'e71b05ad89564059840386b060cba252';

/** The script Cloudflare asks a page to load, and where it sends its counts. */
export const BEACON = 'https://static.cloudflareinsights.com/beacon.min.js';
export const REPORTS = 'https://cloudflareinsights.com';

const MCP = fileURLToPath(new URL('../site/mcp/', import.meta.url));
const SOURCE = fileURLToPath(new URL('./mcp-site-source.txt', import.meta.url));

/** The script element for one page, as Cloudflare's manual setup writes it. */
export function beaconFor(token) {
  if (!/^[0-9a-f]{32}$/.test(token)) {
    throw new Error(`"${token}" is not a token of Cloudflare Web Analytics: 32 characters, 0-9 and a-f.`);
  }
  return `<script type="module" src="${BEACON}" data-cf-beacon='{"token": "${token}"}'></script>`;
}

/** The page with the script just before </body>. A page that has it already is left as it is. */
export function addTo(html, token) {
  if (html.includes(BEACON)) {
    return html;
  }
  const end = html.lastIndexOf('</body>');
  if (end === -1) {
    throw new Error('A page without </body>: the script has no place to go.');
  }
  return `${html.slice(0, end)}  ${beaconFor(token)}\n${html.slice(end)}`;
}

/**
 * The pages of the site, from the top of site/mcp/: every .html file except the files of
 * the skill itself ("own page" in tools/mcp-site-source.txt), which are sent as text and are
 * the skill's, not the site's.
 */
export function pagesOf(folder, record) {
  const own = new Set([...record.matchAll(/^own page: (.*)$/gm)].map((match) => match[1]));
  const walk = (inside) =>
    readdirSync(inside, { withFileTypes: true }).flatMap((entry) => {
      const full = join(inside, entry.name);
      return entry.isDirectory() ? walk(full) : [full];
    });
  return walk(folder)
    .map((file) => relative(folder, file).split(sep).join('/'))
    .filter((name) => name.endsWith('.html') && !own.has(name))
    .sort();
}

function main() {
  if (TOKEN === '') {
    console.log('No token of Cloudflare Web Analytics is set in tools/add-analytics.mjs: the pages are left as they are.');
    return;
  }
  const pages = pagesOf(MCP, readFileSync(SOURCE, 'utf8'));
  for (const name of pages) {
    const file = join(MCP, name);
    writeFileSync(file, addTo(readFileSync(file, 'utf8'), TOKEN));
  }
  console.log(`Cloudflare Web Analytics is on ${pages.length} pages of blackbox.development.sc.`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main();
}
