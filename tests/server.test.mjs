// What the web server must answer, under each name. Runs against a local server or the live site
// (see ask.mjs).
//
// The checks of blackbox.development.sc that need the built site of sc-blackbox-mcp are in the group
// "after the release" at the end. To check the live site before that release is out, leave
// them out:  BEFORE_RELEASE=1 SITE_ORIGIN=live node --test tests/server.test.mjs
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import tls from 'node:tls';
import { ask, live, HOME, MCP, MCP_OLD, WWW, FLY } from './ask.mjs';

// `look`: the site has the home page's look (shared files, the nebula, the "page not found" page).
const SITES = [
  { host: HOME, titled: 'development.sc', look: true },
  { host: MCP, titled: 'SC Blackbox', look: false },
];
const onlyLive = { skip: live ? false : 'only the live site has https' };
const afterRelease = { skip: live && process.env.BEFORE_RELEASE ? 'BEFORE_RELEASE is set: the live site does not have the sc-blackbox release yet' : false };

/** The address of the shared files in this release, read from a page: /assets/v-<fingerprint>/ */
async function shared(host) {
  const page = await ask(host, '/');
  const found = page.text.match(/\/assets\/v-[0-9a-z]+\//);
  assert.ok(found, `the page of ${host} names its shared files`);
  return found[0];
}

function assertSecurityHeaders(response, what) {
  const policy = response.headers['content-security-policy'] ?? '';
  for (const part of ["default-src 'none'", "script-src 'self'", "style-src 'self'", "frame-ancestors 'none'", "base-uri 'none'"]) {
    assert.ok(policy.includes(part), `${what}: the security policy holds ${part}`);
  }
  assert.ok(!/unsafe-inline|unsafe-eval/.test(policy), `${what}: the security policy allows nothing written into a page`);
  const https = response.headers['strict-transport-security'] ?? '';
  assert.match(https, /max-age=\d{8}/, `${what}: browsers are told to use https for a year`);
  // An app on a home network may live under development.sc without https: the rule must not reach it.
  assert.ok(!/includeSubDomains/i.test(https), `${what}: for this name only, not for every name under it`);
  assert.equal(response.headers['x-content-type-options'], 'nosniff', what);
  assert.equal(response.headers['x-frame-options'], 'DENY', what);
  assert.ok(response.headers['referrer-policy'], `${what}: a referrer policy`);
}

for (const { host, titled, look } of SITES) {
  // Checks of the home page's look: only under a name that has it.
  const testOfTheLook = look ? test : () => {};

  test(`${host} answers with its own page`, async () => {
    const page = await ask(host, '/');
    assert.equal(page.status, 200);
    assert.match(page.headers['content-type'], /^text\/html; charset=utf-8/);
    assert.ok(page.text.match(/<title>([^<]+)<\/title>/)?.[1].includes(titled), `its title names ${titled}`);
    assert.equal(page.headers['cache-control'], 'no-cache', 'a browser asks again each time, so a release shows at once');
    assertSecurityHeaders(page, 'the page');
  });

  testOfTheLook(`${host}: the shared files are there, of the right kind, and may be kept for good`, async () => {
    const base = await shared(host);
    assert.notEqual(base, '/assets/v-dev/', 'the build put a fingerprint in place of "dev"');
    const kinds = {
      'site.css': 'text/css',
      'drift/drift.css': 'text/css',
      'drift/drift.js': 'text/javascript',
      'drift/deep.webp': 'image/webp',
      'drift/stars.webp': 'image/webp',
      'drift/gas-a.avif': 'image/avif',
      'drift/gas-b.avif': 'image/avif',
      'drift/dust.avif': 'image/avif',
      'fonts/jost-latin.woff2': 'font/woff2',
      'community/made-by-the-community.avif': 'image/avif',
      'community/made-by-the-community.webp': 'image/webp',
      'community/made-by-the-community.png': 'image/png',
    };
    for (const [file, kind] of Object.entries(kinds)) {
      const response = await ask(host, base + file);
      assert.equal(response.status, 200, file);
      assert.ok(response.headers['content-type'].startsWith(kind), `${file} is sent as ${kind} (was ${response.headers['content-type']})`);
      assert.match(response.headers['cache-control'], /max-age=31536000, immutable/, `${file} may be kept for a year`);
      assert.ok(response.body.length > 0, `${file} is not empty`);
    }
    assertSecurityHeaders(await ask(host, base + 'site.css'), 'a shared file');
  });

  testOfTheLook(`${host}: every shared file a page names is there`, async () => {
    const page = await ask(host, '/');
    const named = [...new Set(page.text.match(/\/assets\/v-[0-9a-z]+\/[^"'\s)]+/g))];
    assert.ok(named.length >= 4, 'the page names its style sheets, its script and its font');
    for (const address of named) {
      assert.equal((await ask(host, address)).status, 200, address);
    }
  });

  testOfTheLook(`${host}: shared files are served only under a release, and folders are not listed`, async () => {
    const base = await shared(host);
    for (const address of ['/assets/site.css', '/assets/', base, base + 'drift/', base + '404.html', base + 'no-such-file.css']) {
      assert.equal((await ask(host, address)).status, 404, address);
    }
  });

  testOfTheLook(`${host}: an address with no page gets the "page not found" page, and nobody keeps it`, async () => {
    const response = await ask(host, '/no-such-page');
    assert.equal(response.status, 404);
    assert.match(response.headers['content-type'], /^text\/html/);
    assert.ok(response.text.includes('<h1 class="title">Page not found</h1>'));
    assert.equal(response.headers['cache-control'], 'no-store');
    assertSecurityHeaders(response, 'the "page not found" page');
  });

  test(`${host}: robots.txt lets every robot in`, async () => {
    const response = await ask(host, '/robots.txt');
    assert.equal(response.status, 200);
    assert.match(response.headers['content-type'], /^text\/plain/);
    assert.match(response.text, /^User-agent: \*\nAllow: \/$/m);
    assert.ok(response.text.includes(`Sitemap: https://${host}/sitemap.xml`), 'it names the sitemap');
    assert.ok(!/^Disallow:/im.test(response.text), 'nothing in front of the site has added a "Disallow"');
  });

  test(`${host}: search engines get a sitemap, and browsers the icons`, async () => {
    const sitemap = await ask(host, '/sitemap.xml');
    assert.equal(sitemap.status, 200);
    assert.match(sitemap.headers['content-type'], /xml/);
    assert.ok(sitemap.text.includes(`<loc>https://${host}/</loc>`));
    const kinds = { '/favicon.ico': 'image/x-icon', '/favicon.svg': 'image/svg+xml', '/apple-touch-icon.png': 'image/png' };
    for (const [address, kind] of Object.entries(kinds)) {
      const response = await ask(host, address);
      assert.equal(response.status, 200, address);
      assert.ok(response.headers['content-type'].startsWith(kind), `${address} is sent as ${kind} (was ${response.headers['content-type']})`);
      assert.ok(response.body.length > 200, `${address} is not empty`);
    }
  });

  testOfTheLook(`${host}: a shared link gets the picture`, async () => {
    const response = await ask(host, '/share.jpg');
    assert.equal(response.status, 200);
    assert.ok(response.headers['content-type'].startsWith('image/jpeg'), `sent as image/jpeg (was ${response.headers['content-type']})`);
    assert.ok(response.body.length > 200, 'not empty');
    const page = await ask(host, '/');
    assert.ok(page.text.includes(`<meta property="og:image" content="https://${host}/share.jpg">`), 'the page names the picture');
  });

  test(`${host}: AI assistants and their crawlers get the page`, async () => {
    for (const agent of ['Claude-User/1.0', 'ClaudeBot/1.0', 'ChatGPT-User/1.0', 'GPTBot/1.2', 'PerplexityBot/1.0', 'Google-Extended']) {
      const response = await ask(host, '/', { headers: { 'user-agent': `Mozilla/5.0 (compatible; ${agent})` } });
      assert.equal(response.status, 200, agent);
      assert.match(response.text, new RegExp(`<h1\\b[^>]*>${titled}</h1>`), `${agent} gets the page itself, not a challenge`);
    }
  });

  test(`${host}: text is sent compressed to a browser that can take it`, async () => {
    const response = await ask(host, '/', { headers: { 'accept-encoding': 'gzip' } });
    assert.equal(response.headers['content-encoding'], 'gzip');
  });

  test(`${host}: pages can only be read`, async () => {
    for (const method of ['POST', 'PUT', 'DELETE']) {
      assert.equal((await ask(host, '/', { method })).status, 405, method);
    }
  });

  test(`${host}: the health check answers`, async () => {
    const response = await ask(host, '/healthz');
    assert.equal(response.status, 200);
    assert.equal(response.text, 'ok');
  });

  test(`${host}: plain http is sent on to https`, onlyLive, async () => {
    const response = await ask(host, '/some/page', { plain: true });
    assert.ok([301, 308].includes(response.status), `status ${response.status}`);
    assert.equal(response.headers.location, `https://${host}/some/page`);
  });

  test(`${host}: the certificate is good for at least two more weeks`, onlyLive, async () => {
    const until = await new Promise((resolve, reject) => {
      const socket = tls.connect({ host, port: 443, servername: host, timeout: 20000 }, () => {
        resolve(new Date(socket.getPeerCertificate().valid_to));
        socket.end();
      });
      socket.on('error', reject);
      socket.on('timeout', () => socket.destroy(new Error(`${host} did not answer within 20 seconds`)));
    });
    const days = (until - new Date()) / 86_400_000;
    assert.ok(days > 14, `it ends in ${days.toFixed(0)} days, on ${until.toISOString().slice(0, 10)}`);
  });
}

test(`${HOME}: the legal page answers, and its address without the / is sent on to it`, async () => {
  const page = await ask(HOME, '/legal/');
  assert.equal(page.status, 200);
  assert.match(page.headers['content-type'], /^text\/html; charset=utf-8/);
  assert.match(page.text, /<h1 class="title">Legal and privacy<\/h1>/);
  assert.equal(page.headers['cache-control'], 'no-cache');
  assertSecurityHeaders(page, 'the legal page');
  const named = [...new Set(page.text.match(/\/assets\/v-[0-9a-z]+\/[^"'\s)]+/g))];
  assert.ok(named.some((address) => address.endsWith('/fonts/OFL.txt')), 'it links the typeface\'s licence');
  for (const address of named) assert.equal((await ask(HOME, address)).status, 200, address);
  const bare = await ask(HOME, '/legal?from=check');
  assert.ok([301, 308].includes(bare.status), `status ${bare.status}`);
  assert.ok(['/legal/?from=check', `https://${HOME}/legal/?from=check`].includes(bare.headers.location), `sent on to ${bare.headers.location}`);
});

// The files the pages of blackbox.development.sc take from this server, not from their built site:
// the logo beside the notice at their foot, and the picture shown when a link to them is shared.
test(`${MCP}: the "Made by the Community" logo is at /look/community/, the same files as the home page's, kept only to ask again`, async () => {
  const base = await shared(HOME);
  for (const [kind, type] of Object.entries({ avif: 'image/avif', webp: 'image/webp', png: 'image/png' })) {
    const address = `/look/community/made-by-the-community.${kind}`;
    const response = await ask(MCP, address);
    assert.equal(response.status, 200, address);
    assert.equal(response.headers['content-type'], type, address);
    assert.equal(response.headers['cache-control'], 'no-cache', `${address}: its name stays the same when it changes`);
    assert.match(response.headers.etag ?? '', /^(W\/)?"[^"]+"$/, `${address}: an ETag, to ask again`);
    assertSecurityHeaders(response, address);
    const home = await ask(HOME, `${base}community/made-by-the-community.${kind}`);
    assert.ok(response.body.length > 1000 && response.body.equals(home.body), `${address}: the same file as on the home page`);
  }
  for (const address of ['/look/community/', '/look/site.css', '/look/fonts/jost-latin.woff2', '/look/share/blackbox.jpg']) {
    assert.equal((await ask(MCP, address)).status, 404, `${address}: nothing else of the server's files`);
  }
});

test(`${MCP}: a shared link gets its own picture at /share.jpg, 1200 by 630`, async () => {
  const response = await ask(MCP, '/share.jpg');
  assert.equal(response.status, 200);
  assert.equal(response.headers['content-type'], 'image/jpeg');
  assert.equal(response.headers['cache-control'], 'no-cache');
  assertSecurityHeaders(response, '/share.jpg');
  // Width and height from the JPEG's frame header.
  let size = null;
  for (let at = 2; at < response.body.length && !size;) {
    const marker = response.body[at + 1];
    if (marker >= 0xc0 && marker <= 0xc3) size = [response.body.readUInt16BE(at + 7), response.body.readUInt16BE(at + 5)];
    at += 2 + response.body.readUInt16BE(at + 2);
  }
  assert.deepEqual(size, [1200, 630]);
  const home = await ask(HOME, '/share.jpg');
  assert.ok(!response.body.equals(home.body), 'not the home page\'s picture');
});

test('the two names show different pages', async () => {
  const [home, mcp] = await Promise.all([ask(HOME, '/'), ask(MCP, '/')]);
  assert.notEqual(home.text, mcp.text);
});

test(`the two names show different icons: ${MCP} has the logo of SC Blackbox`, async () => {
  for (const address of ['/favicon.svg', '/favicon.ico', '/apple-touch-icon.png']) {
    const [home, mcp] = await Promise.all([ask(HOME, address), ask(MCP, address)]);
    assert.equal(mcp.status, 200, address);
    assert.notDeepEqual(mcp.body, home.body, `${address} of ${MCP} is not the home page's`);
  }
  const svg = await ask(MCP, '/favicon.svg');
  assert.ok(svg.text.includes('<title id="title">SC Blackbox: a fighter spaceship on an instrument dial</title>'), "the favicon is SC Blackbox's logo");
});

test('www.development.sc sends a visitor to development.sc and keeps the address asked for', async () => {
  const response = await ask(WWW, '/some/page?x=1');
  assert.equal(response.status, 301);
  assert.equal(response.headers.location, 'https://development.sc/some/page?x=1');
});

test('mcp.development.sc, the setup site\'s first name, sends every address to the same one on blackbox.development.sc', async () => {
  for (const address of ['/', '/install.md', '/skill/SKILL.md?x=1']) {
    const response = await ask(MCP_OLD, address);
    assert.equal(response.status, 301, address);
    assert.equal(response.headers.location, `https://blackbox.development.sc${address}`, address);
  }
});

test("the app's own fly.dev address sends a visitor to development.sc", async () => {
  const response = await ask(FLY, '/some/page');
  assert.equal(response.status, 308);
  assert.equal(response.headers.location, 'https://development.sc/some/page');
  assert.equal((await ask(FLY, '/healthz')).status, 200, 'but the health check answers under any name');
});

// ------------------------------------------------------------------ blackbox.development.sc after the release
//
// What site/serving.md of sc-blackbox-mcp asks of this server. These need the built site of
// that repository in site/mcp/ and the Caddyfile's block for it, so they hold only once the
// release is on the server asked.

/** The pages of the skill itself, as tools/sync-mcp-site.mjs found them. */
const ownPages = [...readFileSync(new URL('../tools/mcp-site-source.txt', import.meta.url), 'utf8').matchAll(/^own page: (.+)$/gm)].map((match) => `/${match[1]}`);

// "Try it" in site/serving.md: an address of each kind and what it must answer.
const TRY_IT = [
  ['/', 200, 'text/html; charset=utf-8'],
  ['/install.md', 200, 'text/markdown; charset=utf-8'],
  ['/llms.txt', 200, 'text/markdown; charset=utf-8'],
  ['/robots.txt', 200, 'text/plain; charset=utf-8'],
  ['/sitemap.xml', 200, 'application/xml; charset=utf-8'],
  ['/site.css', 200, 'text/css; charset=utf-8'],
  ['/copy.js', 200, 'text/javascript; charset=utf-8'],
  ['/agents/claude-code.md', 200, 'text/markdown; charset=utf-8'],
  ['/skill/', 200, 'text/html; charset=utf-8'],
  ['/skill/SKILL.md', 200, 'text/markdown; charset=utf-8'],
  ['/skill/references/sdk/LICENSE', 200, 'text/plain; charset=utf-8'],
  ['/skill/assets/phone-dashboard/public/index.html', 200, 'text/plain; charset=utf-8'],
  ['/skill/assets/phone-dashboard/public/icon-180.png', 200, 'image/png'],
  ['/skill/assets/phone-dashboard/public/', 404, 'text/plain; charset=utf-8'],
  ['/no-such-file', 404, 'text/plain; charset=utf-8'],
];
// Files that are read as text, by agents and by tools inside web pages.
const TEXTS = ['/install.md', '/llms.txt', '/robots.txt', '/agents/claude-code.md', '/skill/SKILL.md', '/skill/references/sdk/LICENSE', '/skill/assets/phone-dashboard/public/index.html', '/skill/assets/phone-dashboard/src/server.ts'];

describe(`${MCP} serves the built site of sc-blackbox-mcp (after the release)`, afterRelease, () => {
  test('every address of "Try it" in site/serving.md gets its status and its kind', async () => {
    for (const [address, status, kind] of TRY_IT) {
      const response = await ask(MCP, address);
      assert.equal(response.status, status, address);
      assert.equal(response.headers['content-type'], kind, address);
      if (status === 200) assert.ok(response.body.length > 0, `${address} is not empty`);
    }
  });

  test('/badges/coverage.json is the coverage badge\'s file once there is a release, and plain 404 before', async () => {
    const response = await ask(MCP, '/badges/coverage.json');
    if (live && response.status === 200) {
      assert.equal(response.headers['content-type'], 'application/json; charset=utf-8');
      const badge = JSON.parse(response.text);
      assert.equal(badge.schemaVersion, 1);
      assert.match(badge.message, /^\d{1,3}(?:\.\d+)?%$/);
    } else {
      // Here the image is built without tools/fill-facts.mjs, as before the first release.
      assert.equal(response.status, 404);
      assert.equal(response.headers['content-type'], 'text/plain; charset=utf-8');
      assert.equal(response.headers['cache-control'], 'no-store');
    }
  });

  test('/latest.json names the newest release for the program\'s version check once there is one, and plain 404 before', async () => {
    const response = await ask(MCP, '/latest.json');
    if (live && response.status === 200) {
      assert.equal(response.headers['content-type'], 'application/json; charset=utf-8');
      assert.equal(response.headers['cache-control'], 'no-cache');
      assert.equal(response.headers['set-cookie'], undefined);
      const latest = JSON.parse(response.text);
      assert.deepEqual(Object.keys(latest), ['version', 'url', 'published']);
      assert.match(latest.version, /^\d+\.\d+\.\d+$/);
      assert.equal(latest.url, `https://github.com/eugenebednik/sc-blackbox-mcp/releases/tag/v${latest.version}`);
      assert.match(latest.published, /^\d{4}-\d{2}-\d{2}$/);
      assert.ok(response.text.length < 4096, 'the program reads 4 KiB at most');
    } else {
      // Here the image is built without tools/fill-facts.mjs, as before the first release.
      assert.equal(response.status, 404);
      assert.equal(response.headers['content-type'], 'text/plain; charset=utf-8');
      assert.equal(response.headers['cache-control'], 'no-store');
    }
  });

  test('the nebula of the home page is served behind the pages, at /look/drift/, and kept only to ask again', async () => {
    const kinds = {
      'drift.css': 'text/css; charset=utf-8',
      'drift.js': 'text/javascript; charset=utf-8',
      'deep.webp': 'image/webp',
      'stars.webp': 'image/webp',
      'gas-a.avif': 'image/avif',
      'gas-b.avif': 'image/avif',
      'dust.avif': 'image/avif',
    };
    for (const [file, kind] of Object.entries(kinds)) {
      const response = await ask(MCP, `/look/drift/${file}`);
      assert.equal(response.status, 200, file);
      assert.equal(response.headers['content-type'], kind, file);
      assert.equal(response.headers['cache-control'], 'no-cache', `${file}: its name stays the same when it changes`);
      assert.ok(response.body.length > 200, `${file} is not empty`);
    }
    const page = await ask(MCP, '/');
    assert.ok(page.text.includes('<link rel="stylesheet" href="/look/drift/drift.css">'), 'the page loads it');
    assert.ok(page.text.includes('<div class="drift" aria-hidden="true">'), 'and has the element it draws in');
  });

  test('every answer carries the headers of site/serving.md, and none sets a cookie', async () => {
    const answers = [...TRY_IT.map(([address]) => address), '/favicon.ico', '/favicon.svg', '/apple-touch-icon.png', '/skill'];
    for (const address of answers) {
      const response = await ask(MCP, address);
      const what = `${address} (${response.status})`;
      assertSecurityHeaders(response, what);
      const policy = response.headers['content-security-policy'];
      for (const part of ["img-src 'self'", "form-action 'none'"]) assert.ok(policy.includes(part), `${what}: the security policy holds ${part}`);
      assert.equal(response.headers['referrer-policy'], 'strict-origin-when-cross-origin', what);
      assert.equal(response.headers['strict-transport-security'], 'max-age=31536000', what);
      // A file is kept only to ask again; an error is not kept at all.
      assert.equal(response.headers['cache-control'], response.status === 404 ? 'no-store' : 'no-cache', what);
      assert.equal(response.headers['set-cookie'], undefined, `${what}: no cookie`);
    }
    const homeLook = await shared(HOME);
    assert.equal((await ask(MCP, `${homeLook}site.css`)).status, 404, 'the home page\'s files, which may be kept for good, are not served under this name');
  });

  test('a copy is used only after asking: no-cache, an ETag, and "not changed" (304) when nothing changed', async () => {
    for (const address of ['/', '/install.md', '/llms.txt', '/site.css', '/copy.js', '/skill/', '/skill/SKILL.md', '/skill/assets/phone-dashboard/public/icon-180.png', '/favicon.ico']) {
      for (const encoding of [undefined, 'gzip']) {
        const how = `${address}${encoding ? `, compressed (${encoding})` : ''}`;
        const headers = encoding ? { 'accept-encoding': encoding } : {};
        const first = await ask(MCP, address, { headers });
        assert.equal(first.status, 200, how);
        assert.equal(first.headers['cache-control'], 'no-cache', how);
        assert.match(first.headers.etag ?? '', /^(W\/)?"[^"]+"$/, `${how}: an ETag`);
        assert.ok(first.headers['last-modified'], `${how}: a Last-Modified`);
        const again = await ask(MCP, address, { headers: { ...headers, 'if-none-match': first.headers.etag } });
        assert.equal(again.status, 304, `${how}: asked again with the ETag`);
        assert.equal(again.body.length, 0, `${how}: "not changed" comes without the file`);
        assert.equal(again.headers['cache-control'], 'no-cache', how);
        const since = await ask(MCP, address, { headers: { ...headers, 'if-modified-since': first.headers['last-modified'] } });
        assert.equal(since.status, 304, `${how}: asked again with the date`);
      }
    }
  });

  test('Markdown and text files may be read by a tool inside any web page; nothing else is opened', async () => {
    for (const address of TEXTS) {
      assert.equal((await ask(MCP, address)).headers['access-control-allow-origin'], '*', address);
    }
    for (const address of ['/', '/skill/', '/site.css', '/copy.js', '/sitemap.xml', '/skill/assets/phone-dashboard/public/icon-180.png', '/no-such-file']) {
      assert.equal((await ask(MCP, address)).headers['access-control-allow-origin'], undefined, address);
    }
  });

  test('under /skill/ every file asked for by its name is text, except the PNG pictures', async () => {
    const kinds = {
      '/skill/LICENSE': 'text/plain; charset=utf-8',
      '/skill/assets/phone-dashboard/public/app.js': 'text/plain; charset=utf-8',
      '/skill/assets/phone-dashboard/public/app.css': 'text/plain; charset=utf-8',
      '/skill/assets/phone-dashboard/public/icon.svg': 'text/plain; charset=utf-8',
      '/skill/assets/phone-dashboard/public/manifest.webmanifest': 'text/plain; charset=utf-8',
      '/skill/assets/phone-dashboard/package.json': 'text/plain; charset=utf-8',
      '/skill/assets/phone-dashboard/src/server.ts': 'text/plain; charset=utf-8',
      '/skill/references/sdk/proto/sc/game/telemetry/v1/api.proto': 'text/plain; charset=utf-8',
      '/skill/references/install.md': 'text/markdown; charset=utf-8',
      '/skill/assets/phone-dashboard/public/icon-512.png': 'image/png',
      '/skill/references/': 'text/html; charset=utf-8',
    };
    for (const [address, kind] of Object.entries(kinds)) {
      const response = await ask(MCP, address);
      assert.equal(response.status, 200, address);
      assert.equal(response.headers['content-type'], kind, address);
    }
  });

  test('the pages of the skill itself are sent as text, and their folder answers 404', async () => {
    assert.ok(ownPages.length >= 1, 'tools/mcp-site-source.txt names them');
    for (const page of ownPages) {
      const file = await ask(MCP, page);
      assert.equal(file.status, 200, page);
      assert.equal(file.headers['content-type'], 'text/plain; charset=utf-8', page);
      const folder = page.replace(/index\.html$/, '');
      assert.equal((await ask(MCP, folder)).status, 404, folder);
    }
  });

  test("a folder's address without its / is sent on to the one with it", async () => {
    for (const folder of ['/skill', '/skill/references', '/agents']) {
      const response = await ask(MCP, `${folder}?from=check`);
      assert.ok([301, 308].includes(response.status), `${folder}: status ${response.status}`);
      assert.ok([`${folder}/?from=check`, `https://${MCP}${folder}/?from=check`].includes(response.headers.location), `${folder}: sent on to ${response.headers.location}`);
    }
  });

  test('it can only be read: any other method gets 405, at any address', async () => {
    for (const address of ['/', '/install.md', '/skill/', '/no-such-file']) {
      for (const method of ['POST', 'PUT', 'DELETE', 'PATCH']) {
        const response = await ask(MCP, address, { method });
        assert.equal(response.status, 405, `${method} ${address}`);
        assert.equal(response.headers.allow, 'GET, HEAD', `${method} ${address}`);
      }
    }
    const head = await ask(MCP, '/install.md', { method: 'HEAD' });
    assert.equal(head.status, 200, 'HEAD is answered');
    assert.equal(head.headers['content-type'], 'text/markdown; charset=utf-8');
  });

  test('every reader gets the same bytes: people, AI agents, crawlers, and a tool that says nothing about itself', async () => {
    const readers = [
      { 'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0 Safari/537.36', accept: 'text/html,application/xhtml+xml,*/*;q=0.8' },
      ...['Claude-User/1.0', 'ClaudeBot/1.0', 'ChatGPT-User/1.0', 'GPTBot/1.2', 'OAI-SearchBot/1.0', 'PerplexityBot/1.0', 'Perplexity-User/1.0', 'Google-Extended', 'Applebot-Extended/0.1', 'CCBot/2.0', 'Bytespider', 'meta-externalagent/1.1']
        .map((agent) => ({ 'user-agent': `Mozilla/5.0 (compatible; ${agent})` })),
      { 'user-agent': 'curl/8.7.1', accept: '*/*' },
      { 'user-agent': 'python-httpx/0.28.1', accept: 'text/markdown' },
      { 'user-agent': '' },
      { cookie: 'session=1' },
    ];
    for (const address of ['/', '/install.md', '/llms.txt', '/skill/SKILL.md']) {
      const plain = await ask(MCP, address);
      assert.equal(plain.status, 200, address);
      for (const headers of readers) {
        const response = await ask(MCP, address, { headers });
        assert.equal(response.status, 200, `${address} for ${JSON.stringify(headers)}`);
        assert.ok(response.body.equals(plain.body), `${address}: the same bytes for ${JSON.stringify(headers)}`);
      }
    }
  });
});
