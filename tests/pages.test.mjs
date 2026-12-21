// What the pages must hold, read from the files in site/. Needs no server.
//
// site/home/ and site/shared/ are this repository's own: every rule of the site holds for them.
// site/mcp/ is the built site of sc-blackbox-mcp, copied by tools/sync-mcp-site.mjs. That
// repository builds and checks its pages; here only what this server depends on is checked.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const site = fileURLToPath(new URL('../site/', import.meta.url));
const mcp = join(site, 'mcp');
const isMcp = (file) => file.startsWith(mcp + sep);

function filesUnder(folder) {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const full = join(folder, entry.name);
    return entry.isDirectory() ? filesUnder(full) : [full];
  });
}

const all = filesUnder(site);
// The pages of the home page's name: the home page, the legal page and the "page not found" page.
const pages = all.filter((file) => file.endsWith('.html') && !isMcp(file)).map((file) => ({ name: relative(site, file), html: readFileSync(file, 'utf8') }));
const notFound = (page) => page.name === join('shared', '404.html');
/** The address a page of the home page's name is served at: site/home/legal/index.html -> https://development.sc/legal/ */
const addressOf = (page) => `https://development.sc/${relative('home', page.name).split(sep).join('/').replace(/index\.html$/, '')}`;
const attributes = (html, tag, attribute) =>
  [...html.matchAll(new RegExp(`<${tag}\\b[^>]*?\\s${attribute}="([^"]*)"`, 'g'))].map((match) => match[1]);

const ICONS = ['/favicon.ico', '/favicon.svg', '/apple-touch-icon.png'];
const NAMES = { home: 'development.sc' };
const meta = (html, key) => html.match(new RegExp(`<meta (?:property|name)="${key}" content="([^"]*)">`))?.[1];

/** Width and height of a JPEG picture, read from its header. */
function jpegSize(bytes) {
  for (let at = 2; at < bytes.length;) {
    const marker = bytes[at + 1];
    if (marker >= 0xc0 && marker <= 0xc3) return { height: bytes.readUInt16BE(at + 5), width: bytes.readUInt16BE(at + 7) };
    at += 2 + bytes.readUInt16BE(at + 2);
  }
  return null;
}

// The notice that section 2g of Star Citizen's Fankit Agreement asks of a fan site, in its words.
const NOTICE = 'This site is not endorsed by or affiliated with the Cloud Imperium or Roberts Space Industries group of companies. All game content and materials are copyright Cloud Imperium Rights LLC and Cloud Imperium Rights Ltd. Star Citizen®, Squadron 42®, Roberts Space Industries®, and Cloud Imperium® are registered trademarks of Cloud Imperium Rights LLC. All rights reserved.';
// The Fankit's "Made by the Community" logo, as the site's copy of it (tools/copy-community-logo.mjs).
const LOGO = '/assets/v-dev/community/made-by-the-community';

test('there are the home page, the legal page and a "page not found" page', () => {
  assert.deepEqual(pages.map((page) => page.name).sort(), [join('home', 'index.html'), join('home', 'legal', 'index.html'), join('shared', '404.html')].sort());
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
      assert.ok(page.html.includes(`<link rel="canonical" href="${addressOf(page)}">`), `names its own address, ${addressOf(page)}`);
    }
  });

  test(`${page.name}: its footer carries the Fankit's notice word for word, the logo beside it, and the links`, () => {
    const footer = page.html.match(/<footer\b[\s\S]*<\/footer>/)?.[0] ?? '';
    assert.ok(footer.includes(`<p class="notice">${NOTICE}</p>`), 'the notice of the Fankit Agreement, section 2g, unchanged');
    assert.equal((page.html.match(/class="notice"/g) ?? []).length, 1, 'said once, not twice');
    assert.ok(footer.includes(`<source srcset="${LOGO}.avif" type="image/avif">`), 'the logo as AVIF');
    assert.ok(footer.includes(`<source srcset="${LOGO}.webp" type="image/webp">`), 'the logo as WebP');
    const logo = footer.match(new RegExp(`<img src="${LOGO}\\.png"[^>]*>`))?.[0] ?? '';
    assert.ok(logo, 'the logo as PNG, for every other browser');
    assert.match(logo, /\swidth="288" height="288"/, 'its own size, so the page does not jump while it loads');
    assert.match(logo, /\salt="Made by the Community[^"]+"/, 'words for those who cannot see it');
    assert.match(footer, /<a href="https:\/\/github\.com\/eugenebednik\/sc-blackbox-mcp">Source code on GitHub<\/a>/, 'the link to the source code');
    assert.match(footer, /<a href="\/legal\/"( aria-current="page")?>Legal and privacy<\/a>/, 'the link to the legal page');
  });

  test(`${page.name}: takes styles, scripts and fonts only from this site, by the address the build fills in`, () => {
    const loaded = [
      ...attributes(page.html, 'script', 'src'),
      ...attributes(page.html, 'img', 'src'),
      ...attributes(page.html, 'source', 'srcset'),
      ...[...page.html.matchAll(/<link\b[^>]*>/g)].map((match) => match[0]).filter((link) => !/rel="canonical"/.test(link)).map((link) => link.match(/href="([^"]*)"/)?.[1] ?? ''),
    ];
    assert.ok(loaded.length >= 4, 'the style sheets, the script and the font are named');
    for (const address of ICONS) assert.ok(loaded.includes(address), `the icon ${address} is named`);
    for (const address of loaded) {
      assert.ok(address.startsWith('/assets/v-dev/') || ICONS.includes(address), `"${address.slice(0, 60)}" is neither /assets/v-dev/… nor one of the icons`);
    }
  });

  test(`${page.name}: has nothing the security policy would block`, () => {
    assert.ok(!/<style\b/.test(page.html), 'no <style> block: styles belong in site.css');
    assert.ok(!/\sstyle="/.test(page.html), 'no style="…" on an element');
    // A block of data for search engines is not a script that runs: the policy lets it be.
    assert.ok(!/<script\b(?![^>]*\ssrc=)(?![^>]*\stype="application\/ld\+json")[^>]*>/.test(page.html), 'no script written into the page');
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
  // Every file that is text: the home page's, and all that the built site of sc-blackbox-mcp brings.
  const texts = all.filter((file) => !/\.(png|jpg|ico|webp|avif|woff2)$/.test(file));
  for (const file of texts) {
    const found = readFileSync(file, 'utf8').match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+/);
    assert.equal(found, null, `${relative(site, file)} holds "${found?.[0]}"`);
  }
});

for (const [name, host] of Object.entries(NAMES)) {
  test(`${host}: robots.txt lets every robot in and names the sitemap`, () => {
    const robots = readFileSync(join(site, name, 'robots.txt'), 'utf8');
    assert.equal(robots, `User-agent: *\nAllow: /\n\nSitemap: https://${host}/sitemap.xml\n`);
  });

  test(`${host}: the sitemap lists every page, by the address each names as its own`, () => {
    const sitemap = readFileSync(join(site, name, 'sitemap.xml'), 'utf8');
    const listed = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
    assert.deepEqual([...listed].sort(), pages.filter((page) => page.name.startsWith(name + sep)).map(addressOf).sort());
  });
}

for (const page of pages.filter((one) => !notFound(one))) {
  test(`${page.name}: a shared link shows a title, a line and a picture of 1200 by 630`, () => {
    assert.equal(meta(page.html, 'og:url'), addressOf(page));
    assert.equal(meta(page.html, 'og:type'), 'website');
    assert.equal(meta(page.html, 'og:site_name'), 'development.sc');
    assert.ok((meta(page.html, 'og:title') ?? '').length >= 10, 'a title');
    assert.ok((meta(page.html, 'og:description') ?? '').length >= 40, 'a line of text');
    assert.ok((meta(page.html, 'og:image:alt') ?? '').length >= 20, 'words for those who cannot see the picture');
    assert.equal(meta(page.html, 'twitter:image:alt'), meta(page.html, 'og:image:alt'), 'the same words for X, which does not read og:image:alt');
    assert.equal(meta(page.html, 'twitter:card'), 'summary_large_image');
    assert.equal(meta(page.html, 'og:image'), 'https://development.sc/share.jpg', 'the picture is named with its whole address');
    assert.equal(meta(page.html, 'og:image:type'), 'image/jpeg');
    assert.deepEqual([meta(page.html, 'og:image:width'), meta(page.html, 'og:image:height')], ['1200', '630']);
  });
}

// The share pictures: development.sc's, and the one this server sends for blackbox.development.sc.
for (const picture of [join('home', 'share.jpg'), join('shared', 'share', 'blackbox.jpg')]) {
  test(`${picture}: a JPEG of 1200 by 630, small enough for every chat app`, () => {
    const bytes = readFileSync(join(site, picture));
    assert.deepEqual(jpegSize(bytes), { width: 1200, height: 630 });
    assert.ok(bytes.length < 300_000, `the picture is ${(bytes.length / 1000).toFixed(0)} kB`);
  });
}

test('the "Made by the Community" logo is there in three kinds, square, 288 pixels, as tools/copy-community-logo.mjs makes it', () => {
  const file = (kind) => readFileSync(join(site, 'shared', 'community', `made-by-the-community.${kind}`));
  const png = file('png');
  assert.equal(png.toString('latin1', 1, 4), 'PNG');
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [288, 288], 'the PNG is 288 by 288: the logo\'s own proportions');
  const webp = file('webp');
  assert.deepEqual([webp.toString('latin1', 0, 4), webp.toString('latin1', 8, 12)], ['RIFF', 'WEBP']);
  assert.equal(file('avif').toString('latin1', 4, 12), 'ftypavif');
});

test('the home page tells search engines the name of the site, as data they can read', () => {
  const home = pages.find((one) => one.name === join('home', 'index.html'));
  const blocks = [...home.html.matchAll(/<script type="application\/ld\+json">([^<]+)<\/script>/g)].map((match) => JSON.parse(match[1]));
  assert.equal(blocks.length, 1);
  assert.equal(blocks[0]['@context'], 'https://schema.org');
  assert.equal(blocks[0]['@type'], 'WebSite');
  assert.equal(blocks[0].name, 'development.sc');
  assert.equal(blocks[0].url, 'https://development.sc/');
});

test('the home page sends a visitor to the setup instructions, and names the source code', () => {
  const home = pages.find((one) => one.name === join('home', 'index.html'));
  assert.ok(home.html.includes('<a class="go" href="https://blackbox.development.sc">'), 'the button to blackbox.development.sc');
  assert.match(home.html, /<footer\b[\s\S]*<a href="https:\/\/github\.com\/eugenebednik\/sc-blackbox-mcp">Source code on GitHub<\/a>[\s\S]*<\/footer>/, 'the link to the source code, in the footer');
});

test('the icons are there, for both names: one that scales, one for old browsers, one for a phone\'s home screen', () => {
  for (const folder of [join(site, 'shared', 'icons'), join(site, 'shared', 'icons', 'blackbox')]) {
    for (const address of ICONS) assert.ok(existsSync(join(folder, address.slice(1))), `${folder}${address}`);
    const ico = readFileSync(join(folder, 'favicon.ico'));
    assert.deepEqual([ico.readUInt16LE(0), ico.readUInt16LE(2)], [0, 1], `${folder}/favicon.ico is an icon file`);
    const png = readFileSync(join(folder, 'apple-touch-icon.png'));
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [180, 180], `${folder}: the home screen icon is 180 by 180`);
  }
  const svg = readFileSync(join(site, 'shared', 'icons', 'blackbox', 'favicon.svg'), 'utf8');
  assert.ok(svg.startsWith('<svg') && !/<script\b|\son\w+=/i.test(svg), "SC Blackbox's favicon.svg is a drawing only");
});

test("the typeface's licence sits next to it", () => {
  assert.ok(existsSync(join(site, 'shared', 'fonts', 'OFL.txt')));
});

test('a first visit to the home page loads less than 250 kB', () => {
  // The page itself and everything it shares: styles, script, typeface, the nebula's pictures
  // and the logo. A browser loads one of the logo's three kinds: the largest is counted.
  // 250 kB since the finale nebula (2026-12-18): its flashes and denser stars add 41 kB.
  // SC Blackbox's icons (icons/blackbox/) and share picture are for the other name: not loaded here.
  const loaded = all.filter((file) => file === join(site, 'home', 'index.html')
    || (file.startsWith(join(site, 'shared')) && !/(OFL\.txt|404\.html)$/.test(file) && !file.includes(`${sep}share${sep}`) && !file.includes(`${sep}community${sep}`)
      && !file.includes(`${sep}icons${sep}blackbox${sep}`)));
  const logo = Math.max(...['avif', 'webp', 'png'].map((kind) => statSync(join(site, 'shared', 'community', `made-by-the-community.${kind}`)).size));
  const bytes = loaded.reduce((sum, file) => sum + statSync(file).size, logo);
  assert.ok(bytes < 250_000, `${(bytes / 1000).toFixed(1)} kB`);
});

test('the legal page says how to get in touch and where the licences are, on GitHub', () => {
  const legal = pages.find((one) => one.name === join('home', 'legal', 'index.html'));
  for (const address of [
    'https://github.com/eugenebednik/sc-blackbox-mcp/issues',
    'https://github.com/eugenebednik/sc-blackbox-mcp/blob/main/SECURITY.md',
    'https://github.com/eugenebednik/sc-blackbox-mcp/blob/main/LICENSING.md',
    '/assets/v-dev/fonts/OFL.txt',
  ]) {
    assert.ok(legal.html.includes(`<a href="${address}">`), address);
  }
});

// ------------------------------------------------------------------ blackbox.development.sc

// Where site/mcp/ comes from, as tools/sync-mcp-site.mjs wrote it.
const record = readFileSync(fileURLToPath(new URL('../tools/mcp-site-source.txt', import.meta.url)), 'utf8');
const field = (name) => [...record.matchAll(new RegExp(`^${name}: (.*)$`, 'gm'))].map((match) => match[1]);
// Pages of the skill itself: served as text, not as pages of the site.
const ownPages = field('own page');
const mcpFiles = all.filter((file) => isMcp(file) && !file.endsWith('.DS_Store')).map((file) => relative(mcp, file).split(sep).join('/')).sort();
const mcpPages = mcpFiles.filter((inside) => inside.endsWith('.html') && !ownPages.includes(inside)).map((inside) => ({ name: inside, html: readFileSync(join(mcp, inside), 'utf8') }));
const UNOFFICIAL = 'This project is unofficial and independent. It is neither endorsed nor supported by Roberts Space Industries or Cloud Imperium Games.';

test('blackbox.development.sc: site/mcp/ is the built site of sc-blackbox-mcp, exactly as tools/sync-mcp-site.mjs copied it', () => {
  assert.match(field('commit')[0] ?? '', /^[0-9a-f]{40}$/, 'the source commit is written down');
  assert.equal(field('checkout')[0], 'site/dist as committed', 'the files are those of that commit');
  // The same fingerprint as the tool's: every path with the SHA-256 of its bytes.
  const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
  const fingerprint = sha(mcpFiles.map((inside) => `${inside}\0${sha(readFileSync(join(mcp, inside)))}\n`).join(''));
  assert.equal(String(mcpFiles.length), field('files')[0], 'as many files as were copied');
  assert.equal(`sha256:${fingerprint}`, field('content')[0], 'no file was changed, added or removed by hand: sync again instead');
  for (const inside of ['index.html', 'install.md', 'llms.txt', 'robots.txt', 'sitemap.xml', 'site.css', 'copy.js', 'skill/index.html', 'skill/SKILL.md']) {
    assert.ok(mcpFiles.includes(inside), `${inside}, which the server is set up for, is there`);
  }
});

test('blackbox.development.sc: every page says that the project is unofficial', () => {
  assert.ok(mcpPages.length >= 2, 'the front page and the lists of the skill');
  for (const page of mcpPages) {
    assert.ok(page.html.replace(/\s+/g, ' ').includes(UNOFFICIAL), `${page.name} has the line "${UNOFFICIAL.slice(0, 40)}…"`);
  }
});

test('blackbox.development.sc: every page has the Fankit\'s notice and logo at its foot, the legal page and a share picture', () => {
  for (const page of mcpPages) {
    const foot = /<footer\b[\s\S]*<\/footer>/.exec(page.html)?.[0] ?? '';
    assert.ok(foot.includes(`<p class="notice">${NOTICE}</p>`), `${page.name}: the notice, word for word`);
    assert.ok(foot.includes('<img src="/look/community/made-by-the-community.png" width="288" height="288"'), `${page.name}: the logo, as this server serves it`);
    assert.ok(foot.includes('<a href="https://development.sc/legal/">'), `${page.name}: the link to the legal page`);
    assert.ok(page.html.includes('<meta property="og:image" content="https://blackbox.development.sc/share.jpg">'), `${page.name}: the share picture this server serves`);
    assert.ok(page.html.includes('<meta name="twitter:card" content="summary_large_image">'), `${page.name}: a large picture where it is shared`);
  }
});

test('blackbox.development.sc: the pages have nothing the security policy would block', () => {
  for (const page of mcpPages) {
    assert.ok(!/<style\b/.test(page.html), `${page.name}: no <style> block`);
    assert.ok(!/\sstyle="/.test(page.html), `${page.name}: no style="…" on an element`);
    assert.ok(!/<script\b(?![^>]*\ssrc=)(?![^>]*\stype="application\/ld\+json")[^>]*>/.test(page.html), `${page.name}: no script written into the page`);
    assert.ok(!/\son[a-z]+="/.test(page.html), `${page.name}: no onclick="…" or the like`);
    const loaded = [
      ...attributes(page.html, 'script', 'src'),
      ...attributes(page.html, 'img', 'src'),
      ...[...page.html.matchAll(/<link\b[^>]*>/g)].map((match) => match[0]).filter((link) => /rel="(stylesheet|icon|preload|modulepreload|manifest)"/.test(link)).map((link) => link.match(/href="([^"]*)"/)?.[1] ?? ''),
    ];
    assert.ok(loaded.length >= 2, `${page.name}: names its style sheet and its script`);
    for (const address of loaded) {
      assert.ok(address.startsWith('/') && !address.startsWith('//'), `${page.name}: "${address.slice(0, 60)}" is not on this site`);
    }
  }
});

test('blackbox.development.sc: the folder of each page of the skill itself answers 404, and the Caddyfile says so', () => {
  const caddyfile = readFileSync(fileURLToPath(new URL('../Caddyfile', import.meta.url)), 'utf8');
  const named = caddyfile.match(/^\s*@own_pages path (.+)$/m)?.[1].trim().split(/\s+/) ?? [];
  for (const inside of ownPages) assert.ok(mcpFiles.includes(inside), `${inside} is there`);
  assert.deepEqual(named.sort(), ownPages.map((inside) => `/${inside.replace(/index\.html$/, '')}`).sort());
});
