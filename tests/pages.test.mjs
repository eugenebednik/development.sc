// What the pages must hold, read from the files in site/. Needs no server.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const site = fileURLToPath(new URL('../site/', import.meta.url));

function filesUnder(folder) {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const full = join(folder, entry.name);
    return entry.isDirectory() ? filesUnder(full) : [full];
  });
}

const all = filesUnder(site);
const pages = all.filter((file) => file.endsWith('.html')).map((file) => ({ name: relative(site, file), html: readFileSync(file, 'utf8') }));
const notFound = (page) => page.name === join('shared', '404.html');
const attributes = (html, tag, attribute) =>
  [...html.matchAll(new RegExp(`<${tag}\\b[^>]*?\\s${attribute}="([^"]*)"`, 'g'))].map((match) => match[1]);

const NOTICES = [
  'An unofficial Star Citizen fan project. Not affiliated with, endorsed or supported by Cloud Imperium Games or Roberts Space Industries.',
  'Star Citizen®, Squadron 42®, Roberts Space Industries® and all game content, names and pictures belong to Cloud Imperium Rights LLC and Cloud Imperium Rights Ltd.',
];

test('there are pages for both names and a "page not found" page', () => {
  assert.deepEqual(pages.map((page) => page.name).sort(), [join('home', 'index.html'), join('mcp', 'index.html'), join('shared', '404.html')].sort());
});

for (const page of pages) {
  test(`${page.name}: has a language, a title, a description and one main heading`, () => {
    assert.match(page.html, /^<!doctype html>\n<html lang="en">/, 'starts with the doctype and names its language');
    assert.match(page.html, /<head>\s*<meta charset="utf-8">/, 'the character set comes first in the head');
    assert.match(page.html, /<meta name="viewport" content="width=device-width, initial-scale=1">/);
    const title = page.html.match(/<title>([^<]+)<\/title>/)?.[1] ?? '';
    assert.ok(title.trim().length >= 10, `a title that says what the page is (found "${title}")`);
    assert.equal((page.html.match(/<h1\b/g) ?? []).length, 1, 'exactly one <h1>');
    if (notFound(page)) {
      assert.match(page.html, /<meta name="robots" content="noindex">/, 'search engines are told not to list it');
    } else {
      const description = page.html.match(/<meta name="description" content="([^"]+)">/)?.[1] ?? '';
      assert.ok(description.length >= 50 && description.length <= 320, `a description of 50 to 320 characters (found ${description.length})`);
      assert.match(page.html, /<link rel="canonical" href="https:\/\/(mcp\.)?development\.sc\/">/, 'names its own address');
    }
  });

  test(`${page.name}: carries the two notices, word for word`, () => {
    for (const notice of NOTICES) {
      assert.ok(page.html.includes(`<p class="notice">${notice}</p>`), `missing or changed: "${notice.slice(0, 60)}…"`);
    }
  });

  test(`${page.name}: takes styles, scripts and fonts only from this site, by the address the build fills in`, () => {
    const loaded = [
      ...attributes(page.html, 'script', 'src'),
      ...attributes(page.html, 'img', 'src'),
      ...[...page.html.matchAll(/<link\b[^>]*>/g)].map((match) => match[0]).filter((link) => !/rel="canonical"/.test(link)).map((link) => link.match(/href="([^"]*)"/)?.[1] ?? ''),
    ];
    assert.ok(loaded.length >= 4, 'the style sheets, the script and the font are named');
    for (const address of loaded) {
      assert.ok(address.startsWith('/assets/v-dev/') || address.startsWith('data:image/svg+xml,'), `"${address.slice(0, 60)}" is not /assets/v-dev/… or the built-in icon`);
      assert.ok(!address.includes(' '), 'an address holds no bare space');
    }
  });

  test(`${page.name}: has nothing the security policy would block`, () => {
    assert.ok(!/<style\b/.test(page.html), 'no <style> block: styles belong in site.css');
    assert.ok(!/\sstyle="/.test(page.html), 'no style="…" on an element');
    assert.ok(!/<script\b(?![^>]*\ssrc=)[^>]*>/.test(page.html), 'no script written into the page');
    assert.ok(!/\son[a-z]+="/.test(page.html), 'no onclick="…" or the like');
  });

  test(`${page.name}: every link stays on the site or uses https`, () => {
    for (const address of attributes(page.html, 'a', 'href')) {
      assert.ok(address.startsWith('/') || address.startsWith('https://'), `"${address}" is neither /… nor https://…`);
    }
  });
}

test('the titles differ from page to page', () => {
  const titles = pages.map((page) => page.html.match(/<title>([^<]+)<\/title>/)?.[1]);
  assert.equal(new Set(titles).size, titles.length);
});

test('no file of the site holds an e-mail address', () => {
  const texts = all.filter((file) => /\.(html|css|js|txt|svg|json|xml)$/.test(file));
  for (const file of texts) {
    const found = readFileSync(file, 'utf8').match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+/);
    assert.equal(found, null, `${relative(site, file)} holds "${found?.[0]}"`);
  }
});

test('robots.txt of both names lets every robot in', () => {
  for (const name of ['home', 'mcp']) {
    const robots = readFileSync(join(site, name, 'robots.txt'), 'utf8');
    assert.match(robots, /^User-agent: \*\nAllow: \/\n$/, `${name}/robots.txt`);
  }
});

test("the typeface's licence sits next to it", () => {
  assert.ok(existsSync(join(site, 'shared', 'fonts', 'OFL.txt')));
});

test('a first visit to the home page loads less than 200 kB', () => {
  // The page itself and everything it shares: styles, script, typeface and the nebula's pictures.
  const loaded = all.filter((file) => file === join(site, 'home', 'index.html') || (file.startsWith(join(site, 'shared')) && !/(OFL\.txt|404\.html)$/.test(file)));
  const bytes = loaded.reduce((sum, file) => sum + statSync(file).size, 0);
  assert.ok(bytes < 200_000, `${(bytes / 1000).toFixed(1)} kB`);
});
