// tools/add-analytics.mjs: how it puts Cloudflare Web Analytics into the pages of
// blackbox.development.sc, and that the security policy lets exactly that script in.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { BEACON, REPORTS, TOKEN, addTo, beaconFor, pagesOf } from '../tools/add-analytics.mjs';

const FAKE = '0123456789abcdef0123456789abcdef';
const PAGE = '<!doctype html>\n<html lang="en">\n<head></head>\n<body>\n  <main></main>\n</body>\n</html>\n';

test('the script goes in once, just before </body>', () => {
  const once = addTo(PAGE, FAKE);
  assert.equal(once.split(BEACON).length, 2, 'one script');
  assert.match(once, new RegExp(`<script type="module" src="${BEACON.replace(/\./g, '\\.')}" data-cf-beacon='\\{"token": "${FAKE}"\\}'></script>\\n</body>`));
  assert.equal(addTo(once, FAKE), once, 'a page that has it already is left as it is');
});

test('only a real token is written into a page', () => {
  for (const wrong of ['', 'abc', `${FAKE}0`, FAKE.toUpperCase(), `${FAKE.slice(0, 31)}"`]) {
    assert.throws(() => beaconFor(wrong), /not a token/, JSON.stringify(wrong));
  }
  assert.throws(() => addTo('<p>no end</p>', FAKE), /without <\/body>/);
});

test('the token in the tool is empty or a real one', () => {
  assert.ok(TOKEN === '' || /^[0-9a-f]{32}$/.test(TOKEN), TOKEN);
});

test("the site's pages get it, the skill's own files do not", () => {
  const folder = fileURLToPath(new URL('../site/mcp/', import.meta.url));
  const record = readFileSync(fileURLToPath(new URL('../tools/mcp-site-source.txt', import.meta.url)), 'utf8');
  const pages = pagesOf(folder, record);
  assert.ok(pages.includes('index.html'), 'the front page');
  assert.ok(pages.includes('skill/index.html'), 'the lists of the skill');
  for (const own of [...record.matchAll(/^own page: (.*)$/gm)].map((match) => match[1])) {
    assert.ok(!pages.includes(own), `${own} is a file of the skill`);
  }
  assert.ok(pages.every((page) => page.endsWith('.html')));
});

test('the security policy lets in that script and its reports, and nothing else from elsewhere', () => {
  const caddyfile = readFileSync(fileURLToPath(new URL('../Caddyfile', import.meta.url)), 'utf8');
  const policy = caddyfile.match(/Content-Security-Policy "([^"]+)"/)?.[1] ?? '';
  const part = (name) => policy.split(';').map((one) => one.trim()).find((one) => one.startsWith(`${name} `));
  assert.equal(part('script-src'), `script-src 'self' ${new URL(BEACON).origin}`);
  assert.equal(part('connect-src'), `connect-src 'self' ${REPORTS}`);
  for (const name of ['style-src', 'font-src']) assert.equal(part(name), `${name} 'self'`);
  assert.equal(part('img-src'), "img-src 'self' data:");
});
