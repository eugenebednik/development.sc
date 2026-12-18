// What the web server must answer, under each name. Runs against a local server or the live site
// (see ask.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import tls from 'node:tls';
import { ask, live, HOME, MCP, WWW, FLY } from './ask.mjs';

const SITES = [
  { host: HOME, titled: 'development.sc' },
  { host: MCP, titled: 'sc-blackbox' },
];
const onlyLive = { skip: live ? false : 'only the live site has https' };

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

for (const { host, titled } of SITES) {
  test(`${host} answers with its own page`, async () => {
    const page = await ask(host, '/');
    assert.equal(page.status, 200);
    assert.match(page.headers['content-type'], /^text\/html; charset=utf-8/);
    assert.ok(page.text.match(/<title>([^<]+)<\/title>/)?.[1].includes(titled), `its title names ${titled}`);
    assert.equal(page.headers['cache-control'], 'no-cache', 'a browser asks again each time, so a release shows at once');
    assertSecurityHeaders(page, 'the page');
  });

  test(`${host}: the shared files are there, of the right kind, and may be kept for good`, async () => {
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

  test(`${host}: every shared file a page names is there`, async () => {
    const page = await ask(host, '/');
    const named = [...new Set(page.text.match(/\/assets\/v-[0-9a-z]+\/[^"'\s)]+/g))];
    assert.ok(named.length >= 4, 'the page names its style sheets, its script and its font');
    for (const address of named) {
      assert.equal((await ask(host, address)).status, 200, address);
    }
  });

  test(`${host}: shared files are served only under a release, and folders are not listed`, async () => {
    const base = await shared(host);
    for (const address of ['/assets/site.css', '/assets/', base, base + 'drift/', base + '404.html', base + 'no-such-file.css']) {
      assert.equal((await ask(host, address)).status, 404, address);
    }
  });

  test(`${host}: an address with no page gets the "page not found" page, and nobody keeps it`, async () => {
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

  test(`${host}: search engines get a sitemap, the icons and the picture for shared links`, async () => {
    const sitemap = await ask(host, '/sitemap.xml');
    assert.equal(sitemap.status, 200);
    assert.match(sitemap.headers['content-type'], /xml/);
    assert.ok(sitemap.text.includes(`<loc>https://${host}/</loc>`));
    const kinds = { '/favicon.ico': 'image/x-icon', '/favicon.svg': 'image/svg+xml', '/apple-touch-icon.png': 'image/png', '/share.jpg': 'image/jpeg' };
    for (const [address, kind] of Object.entries(kinds)) {
      const response = await ask(host, address);
      assert.equal(response.status, 200, address);
      assert.ok(response.headers['content-type'].startsWith(kind), `${address} is sent as ${kind} (was ${response.headers['content-type']})`);
      assert.ok(response.body.length > 200, `${address} is not empty`);
    }
    const page = await ask(host, '/');
    assert.ok(page.text.includes(`<meta property="og:image" content="https://${host}/share.jpg">`), 'the page names the picture');
  });

  test(`${host}: AI assistants and their crawlers get the page`, async () => {
    for (const agent of ['Claude-User/1.0', 'ClaudeBot/1.0', 'ChatGPT-User/1.0', 'GPTBot/1.2', 'PerplexityBot/1.0', 'Google-Extended']) {
      const response = await ask(host, '/', { headers: { 'user-agent': `Mozilla/5.0 (compatible; ${agent})` } });
      assert.equal(response.status, 200, agent);
      assert.ok(response.text.includes('<h1 class="title">'), `${agent} gets the page itself, not a challenge`);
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

test('the two names show different pages', async () => {
  const [home, mcp] = await Promise.all([ask(HOME, '/'), ask(MCP, '/')]);
  assert.notEqual(home.text, mcp.text);
});

test('www.development.sc sends a visitor to development.sc and keeps the address asked for', async () => {
  const response = await ask(WWW, '/some/page?x=1');
  assert.equal(response.status, 301);
  assert.equal(response.headers.location, 'https://development.sc/some/page?x=1');
});

test("the app's own fly.dev address sends a visitor to development.sc", async () => {
  const response = await ask(FLY, '/some/page');
  assert.equal(response.status, 308);
  assert.equal(response.headers.location, 'https://development.sc/some/page');
  assert.equal((await ask(FLY, '/healthz')).status, 200, 'but the health check answers under any name');
});
