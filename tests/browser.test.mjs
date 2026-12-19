// Loads the pages in a real Chrome, at three window sizes, and checks what a visitor gets:
// nothing fails to load, the browser complains about nothing (the security policy blocks
// nothing the page needs), nothing is wider than the window, the background behaves, and the
// footer shows what Star Citizen's Fankit asks: the notice at 14 px or more, and the "Made by
// the Community" logo whole, square and unchanged.
// The front page of blackbox.development.sc, whose look the repository sc-blackbox-mcp builds and
// checks, is loaded at two sizes: it loads whole, with no complaint, and its copy button works.
//
// Runs against a local server only (SITE_ORIGIN=http://127.0.0.1:8910). Chrome is found by
// itself; set CHROME to its path if it is somewhere unusual. Screenshots go to test-output/.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { live, localPort, HOME, MCP } from './ask.mjs';

const output = fileURLToPath(new URL('../test-output/', import.meta.url));
const SIZES = [
  { name: 'desktop', width: 1440, height: 900, scale: 1, mobile: false },
  { name: 'phone', width: 390, height: 844, scale: 2, mobile: true },
  { name: 'small-phone', width: 320, height: 568, scale: 2, mobile: true },
];
const PAGES = [
  { name: 'home', host: HOME, path: '/', heading: 'development.sc' },
  { name: 'legal', host: HOME, path: '/legal/', heading: 'Legal and privacy' },
  { name: 'not-found', host: HOME, path: '/no-such-page', heading: 'Page not found', status: 404 },
];
// The background only moves in the window a person is using. A test browser has no such window,
// so the pages are asked to keep moving: that is what ?motion=always is for.
const address = (page) => page.url ?? `http://${page.host}:${localPort}${page.path}?motion=always`;
const MCP_ORIGIN = `http://${MCP}:${localPort}`;
const SETUP = { name: 'setup', url: `${MCP_ORIGIN}/?motion=always`, heading: 'SC Blackbox' };
// The sentence the copy button copies, as the page has it.
const SENTENCE = 'Install SC Blackbox for me. Follow the instructions at https://blackbox.development.sc';
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

let chrome, profile, socket, seen;
let nextId = 0;
const waiting = new Map();

function send(method, params = {}) {
  return new Promise((resolve, reject) => {
    waiting.set(++nextId, { resolve, reject, method });
    socket.send(JSON.stringify({ id: nextId, method, params }));
  });
}

async function evaluate(expression) {
  const answer = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (answer.exceptionDetails) throw new Error(`in the page: ${answer.exceptionDetails.exception?.description ?? answer.exceptionDetails.text}`);
  return answer.result.value;
}

async function until(expression, what, ms = 15000) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(200)) {
    if (await evaluate(expression)) return;
  }
  assert.fail(`${what} (waited ${ms / 1000} seconds)`);
}

async function open(page, size, { calm = false } = {}) {
  seen = { complaints: [], failed: [], documentStatus: null };
  await send('Emulation.setDeviceMetricsOverride', { width: size.width, height: size.height, deviceScaleFactor: size.scale, mobile: size.mobile });
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: calm ? 'reduce' : 'no-preference' }] });
  await send('Page.navigate', { url: address(page) });
  await until('document.readyState === "complete"', 'the page finished loading');
  await evaluate('document.fonts.ready.then(() => true)');
}

async function picture(name) {
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(join(output, `${name}.png`), Buffer.from(shot.data, 'base64'));
}

before(async () => {
  assert.ok(!live, 'the browser checks run against a local server: set SITE_ORIGIN to it');
  const path = [process.env.CHROME, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find((candidate) => candidate && existsSync(candidate));
  assert.ok(path, 'Chrome was not found: set CHROME to the path of Chrome or Chromium');
  mkdirSync(output, { recursive: true });
  profile = mkdtempSync(join(tmpdir(), 'development-sc-chrome-'));
  chrome = spawn(path, [
    '--headless=new',
    '--remote-debugging-port=0',
    `--user-data-dir=${profile}`,
    '--no-first-run',
    '--hide-scrollbars',
    '--disable-features=HttpsUpgrades',
    // The local server answers by name: send both names to this computer.
    `--host-resolver-rules=MAP ${HOME} 127.0.0.1,MAP ${MCP} 127.0.0.1`,
    // The copy button needs the clipboard, which a browser gives to https pages only. The live
    // site is https; here blackbox.development.sc is treated as if it were.
    `--unsafely-treat-insecure-origin-as-secure=${MCP_ORIGIN}`,
    // The build machines do not let Chrome set up its sandbox. Only this site's own pages are loaded.
    ...(process.env.CI ? ['--no-sandbox'] : []),
    'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] });

  const port = await new Promise((resolve, reject) => {
    let text = '';
    const timer = setTimeout(() => reject(new Error(`Chrome did not start within 30 seconds:\n${text}`)), 30000);
    chrome.stderr.on('data', (part) => {
      text += part;
      const found = text.match(/DevTools listening on ws:\/\/[^:]+:(\d+)\//);
      if (found) { clearTimeout(timer); resolve(found[1]); }
    });
    chrome.on('exit', (code) => { clearTimeout(timer); reject(new Error(`Chrome stopped at once (code ${code}):\n${text}`)); });
  });
  const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  socket = new WebSocket(targets.find((target) => target.type === 'page').webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });

  socket.onmessage = (message) => {
    const data = JSON.parse(message.data);
    if (data.id) {
      const asked = waiting.get(data.id);
      waiting.delete(data.id);
      return data.error ? asked.reject(new Error(`${asked.method}: ${data.error.message}`)) : asked.resolve(data.result);
    }
    const p = data.params;
    if (data.method === 'Log.entryAdded' && ['error', 'warning'].includes(p.entry.level)) seen.complaints.push(`${p.entry.source}: ${p.entry.text}`);
    if (data.method === 'Runtime.exceptionThrown') seen.complaints.push(`error in a script: ${p.exceptionDetails.exception?.description ?? p.exceptionDetails.text}`);
    if (data.method === 'Runtime.consoleAPICalled' && ['error', 'warning', 'assert'].includes(p.type)) seen.complaints.push(`console: ${p.args.map((a) => a.value ?? a.description).join(' ')}`);
    if (data.method === 'Network.responseReceived') {
      if (p.type === 'Document') seen.documentStatus = p.response.status;
      else if (p.response.status >= 400) seen.failed.push(`${p.response.status} ${p.response.url}`);
    }
    if (data.method === 'Network.loadingFailed' && !p.canceled) seen.failed.push(`${p.errorText}${p.blockedReason ? ` (blocked: ${p.blockedReason})` : ''}`);
  };
  for (const domain of ['Page', 'Runtime', 'Log', 'Network']) await send(`${domain}.enable`);
});

after(async () => {
  socket?.close();
  chrome?.kill();
  await sleep(500);
  if (profile) rmSync(profile, { recursive: true, force: true });
});

/** What the browser said that is no fault of the page. */
function realComplaints(page) {
  return seen.complaints.filter((line) =>
    // Over plain http, as on this computer, Chrome sets this one header aside and says so. The live site is https.
    !line.includes('Cross-Origin-Opener-Policy header has been ignored')
    // The "page not found" page is itself the 404 the browser reports.
    && !(page.status === 404 && line.includes('status of 404')));
}

for (const page of PAGES) {
  for (const size of SIZES) {
    test(`${page.name} page, ${size.name} (${size.width} px): loads whole, with no complaint, and fits the window`, { timeout: 60000 }, async () => {
      await open(page, size);
      await until('document.querySelector(".drift")?.getAttribute("data-drift") === "layers"', 'the moving background was built');
      await sleep(600);
      await picture(`${page.name}-${size.name}`);

      const facts = JSON.parse(await evaluate(`JSON.stringify({
        heading: document.querySelector('h1')?.textContent,
        typeface: [...document.fonts].some((font) => font.family.includes('Jost') && font.status === 'loaded'),
        widest: document.documentElement.scrollWidth,
        window: window.innerWidth,
        stars: [...document.querySelectorAll('.drift__stars > i')].map((star) => Number(star.style.opacity)),
        layers: document.querySelectorAll('.drift > img').length,
        notice: parseFloat(getComputedStyle(document.querySelector('.foot .notice')).fontSize),
        logo: (() => {
          const logo = document.querySelector('.foot__mark img');
          const box = logo.getBoundingClientRect();
          const look = getComputedStyle(logo);
          return { loaded: logo.complete && logo.naturalWidth === 288, kind: logo.currentSrc.split('.').pop(), width: box.width, height: box.height, opacity: look.opacity, filter: look.filter, visible: box.right <= window.innerWidth && box.left >= 0 };
        })(),
      })`));

      assert.equal(seen.documentStatus, page.status ?? 200, 'the status of the page');
      assert.equal(facts.heading, page.heading);
      assert.deepEqual(seen.failed, [], 'nothing failed to load');
      assert.deepEqual(realComplaints(page), [], 'the browser complains about nothing');
      assert.ok(facts.typeface, 'the typeface Jost loaded');
      assert.ok(facts.widest <= facts.window, `nothing is wider than the window (${facts.widest} px in ${facts.window} px)`);
      assert.ok(facts.layers >= 3, `the nebula's layers are in the page (${facts.layers})`);
      assert.ok(facts.stars.length >= 10, `stars are in the sky (${facts.stars.length})`);
      assert.ok(facts.stars.some((light) => light > 0), 'and some of them are lit');
      assert.ok(facts.notice >= 14, `the notice is at least 14 px, as the Fankit's 10 pt (${facts.notice} px)`);
      assert.ok(facts.logo.loaded, 'the logo loaded');
      assert.equal(facts.logo.kind, 'avif', 'Chrome takes the smallest of its three files');
      assert.ok(facts.logo.width >= 96 && facts.logo.width === facts.logo.height, `the logo is square and at least 96 px (${facts.logo.width} by ${facts.logo.height})`);
      assert.deepEqual([facts.logo.opacity, facts.logo.filter], ['1', 'none'], 'the logo is neither faded nor filtered');
      assert.ok(facts.logo.visible, 'the logo stands inside the window');
    });
  }
}

test('the stars twinkle: within three seconds some change their light', { timeout: 60000 }, async () => {
  await open(PAGES[0], SIZES[0]);
  await until('document.querySelector(".drift")?.getAttribute("data-drift") === "layers"', 'the moving background was built');
  await sleep(1500);
  const lights = 'JSON.stringify([...document.querySelectorAll(".drift__stars > i")].map((star) => star.style.opacity))';
  const first = JSON.parse(await evaluate(lights));
  await sleep(3000);
  const later = JSON.parse(await evaluate(lights));
  const changed = first.filter((light, i) => light !== later[i]).length;
  assert.ok(changed >= 3, `${changed} of ${first.length} stars changed`);
});

test('a visitor who asked their device for less motion gets the still picture', { timeout: 60000 }, async () => {
  await open(PAGES[0], SIZES[0], { calm: true });
  await sleep(2500);
  await picture('home-desktop-less-motion');
  const facts = JSON.parse(await evaluate(`JSON.stringify({
    state: document.querySelector('.drift')?.getAttribute('data-drift'),
    stars: document.querySelectorAll('.drift__stars > i').length,
    picture: getComputedStyle(document.querySelector('.drift')).backgroundImage.includes('gas-a.avif'),
    heading: document.querySelector('h1')?.textContent,
  })`));
  assert.notEqual(facts.state, 'layers', 'no moving layers were built');
  assert.equal(facts.stars, 0, 'no star twinkles');
  assert.ok(facts.picture, 'the still picture of the nebula is shown');
  assert.equal(facts.heading, 'development.sc', 'and the page is all there');
  assert.deepEqual(seen.failed, [], 'nothing failed to load');
});

for (const size of SIZES.filter((one) => one.width >= 390)) {
  test(`setup page of ${MCP}, ${size.name} (${size.width} px): loads whole, with no complaint`, { timeout: 60000 }, async () => {
    await open(SETUP, size);
    await until('document.querySelector(".drift")?.getAttribute("data-drift") === "layers"', 'the nebula of the home page was built behind the page');
    await sleep(600);
    await picture(`${SETUP.name}-${size.name}`);
    const facts = JSON.parse(await evaluate(`JSON.stringify({
      heading: document.querySelector('h1')?.textContent,
      button: document.querySelector('button.copy')?.textContent,
      layers: document.querySelectorAll('.drift > img').length,
      stars: document.querySelectorAll('.drift__stars > i').length,
      widest: document.documentElement.scrollWidth,
      window: window.innerWidth,
    })`));
    assert.ok(facts.layers >= 3, `the nebula's layers are behind the page (${facts.layers})`);
    assert.ok(facts.stars >= 10, `stars are in its sky (${facts.stars})`);
    assert.ok(facts.widest <= facts.window, `nothing is wider than the window (${facts.widest} px in ${facts.window} px)`);
    assert.equal(seen.documentStatus, 200, 'the status of the page');
    assert.equal(facts.heading, SETUP.heading);
    assert.equal(facts.button, 'Copy the sentence', 'the copy button is there: its script ran');
    assert.deepEqual(seen.failed, [], 'nothing failed to load');
    assert.deepEqual(realComplaints(SETUP), [], 'the browser complains about nothing');
  });
}

test(`setup page of ${MCP}: the copy button copies the sentence to say to an agent`, { timeout: 60000 }, async () => {
  await send('Browser.grantPermissions', { origin: MCP_ORIGIN, permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'] });
  await open(SETUP, SIZES[1]);
  await until('document.querySelector("button.copy") !== null', 'the copy button is there');
  const [x, y] = await evaluate(`(() => {
    const button = document.querySelector('button.copy');
    button.scrollIntoView({ block: 'center' });
    const box = button.getBoundingClientRect();
    return [box.x + box.width / 2, box.y + box.height / 2];
  })()`);
  // A real tap, as a person gives it.
  for (const type of ['mousePressed', 'mouseReleased']) {
    await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
  }
  await until('document.querySelector(".copy__status")?.textContent !== ""', 'the page says what happened');
  assert.equal(await evaluate('document.querySelector(".copy__status").textContent'), 'Copied. Paste it into your agent.');
  assert.equal(await evaluate('navigator.clipboard.readText()'), SENTENCE, 'the sentence is on the clipboard');
  assert.deepEqual(seen.failed, [], 'nothing failed to load');
  assert.deepEqual(realComplaints(SETUP), [], 'the browser complains about nothing');
});
