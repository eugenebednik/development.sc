#!/usr/bin/env node
// Draws the pictures that are made from the site's own look, for search engines and for links
// shared in chats and on social sites. The site does not need this script: it only serves the
// pictures. Run it again when the name, the first line or the look changes:
//
//   node tools/render-share-pictures.mjs
//
// It writes, with Chrome (set CHROME to its path if it is somewhere unusual):
//   site/home/share.jpg                            1200 x 630, shown when a link is shared
//   site/shared/icons/favicon.ico                  32 and 48 pixels, from favicon.svg
//   site/shared/icons/apple-touch-icon.png         180 pixels, for a phone's home screen
// Plain Node 22 or newer, no packages.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const site = fileURLToPath(new URL('../site/', import.meta.url));
const shared = pathToFileURL(join(site, 'shared')).href;
const icon = readFileSync(join(site, 'shared', 'icons', 'favicon.svg'), 'utf8');

// What each share picture says. Keep these the same as the page's own name and first line.
// blackbox.development.sc has none: its pages come from the repository sc-blackbox-mcp, which
// decides what they show when shared (see tools/sync-mcp-site.mjs).
const CARDS = [
  { file: join(site, 'home', 'share.jpg'), title: 'development.sc', line: "Tools and apps built on Star Citizen's developer APIs." },
];

const card = ({ title, line }) => `<!doctype html><html lang="en"><head><meta charset="utf-8">
<link rel="stylesheet" href="${shared}/site.css"><link rel="stylesheet" href="${shared}/drift/drift.css">
<style>
  :root { --drift-core-x: 76vw; --drift-core-y: 30vh; --drift-zoom: 1; --edge: 84px; --measure: 900px; --size-title: 58px; --shade-title: 46%; }
  html, body { width: 1200px; height: 630px; overflow: hidden; }
  body { min-height: 0; padding-top: 0; }
  .ground { padding-bottom: 84px; }
  .pair { display: block; }
  .lead { font-size: 30px; line-height: 1.35; }
  .title + .lead { margin-top: 28px; }
</style></head><body><div class="drift"></div>
<div class="ground"><main class="roll"><header class="pair"><div class="pair__text">
<h1 class="title">${title}</h1><p class="lead">${line}</p>
</div></header></main></div></body></html>`;

const square = (size, inset) => `<!doctype html><html><head><meta charset="utf-8"><style>
  html, body { margin: 0; width: ${size}px; height: ${size}px; background: #05070a; overflow: hidden; }
  svg { display: block; width: ${size - 2 * inset}px; height: ${size - 2 * inset}px; margin: ${inset}px; }
</style></head><body>${icon}</body></html>`;

const chromePath = [process.env.CHROME, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find((path) => path && existsSync(path));
if (!chromePath) throw new Error('Chrome was not found: set CHROME to the path of Chrome or Chromium');
const work = mkdtempSync(join(tmpdir(), 'development-sc-pictures-'));
const chrome = spawn(chromePath, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${join(work, 'profile')}`, '--no-first-run', '--hide-scrollbars', '--allow-file-access-from-files', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
const port = await new Promise((resolve, reject) => {
  let text = '';
  chrome.stderr.on('data', (part) => { text += part; const found = text.match(/DevTools listening on ws:\/\/[^:]+:(\d+)\//); if (found) resolve(found[1]); });
  chrome.on('exit', () => reject(new Error(`Chrome stopped:\n${text}`)));
});
const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
const socket = new WebSocket(targets.find((target) => target.type === 'page').webSocketDebuggerUrl);
await new Promise((resolve) => { socket.onopen = resolve; });
let nextId = 0;
const waiting = new Map();
socket.onmessage = (message) => { const data = JSON.parse(message.data); if (data.id) waiting.get(data.id)?.(data.result ?? data.error); };
const send = (method, params = {}) => new Promise((resolve) => { waiting.set(++nextId, resolve); socket.send(JSON.stringify({ id: nextId, method, params })); });
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

/** Shows the given page in a window of the given size and returns a picture of it. */
async function draw(html, width, height, format, quality) {
  const page = join(work, 'page.html');
  writeFileSync(page, html);
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: pathToFileURL(page).href });
  for (let i = 0; i < 100; i++) {
    const ready = await send('Runtime.evaluate', { expression: 'document.readyState === "complete" && document.fonts.status === "loaded"', returnByValue: true });
    if (ready.result?.value) break;
    await sleep(100);
  }
  await sleep(700);
  const shot = await send('Page.captureScreenshot', { format, ...(quality ? { quality } : {}) });
  return Buffer.from(shot.data, 'base64');
}

/** An .ico file that holds the given PNG pictures (every browser of the last ten years reads these). */
function ico(pictures) {
  const head = Buffer.alloc(6 + 16 * pictures.length);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(pictures.length, 4);
  let at = head.length;
  pictures.forEach(({ size, png }, i) => {
    const entry = 6 + 16 * i;
    head.writeUInt8(size, entry);
    head.writeUInt8(size, entry + 1);
    head.writeUInt16LE(1, entry + 4);
    head.writeUInt16LE(32, entry + 6);
    head.writeUInt32LE(png.length, entry + 8);
    head.writeUInt32LE(at, entry + 12);
    at += png.length;
  });
  return Buffer.concat([head, ...pictures.map(({ png }) => png)]);
}

await send('Page.enable');
for (const one of CARDS) {
  writeFileSync(one.file, await draw(card(one), 1200, 630, 'jpeg', 84));
  console.log(`${one.file.replace(site, 'site/')}  ${(readFileSync(one.file).length / 1000).toFixed(1)} kB`);
}
const small = [];
for (const size of [32, 48]) small.push({ size, png: await draw(square(size, 0), size, size, 'png') });
writeFileSync(join(site, 'shared', 'icons', 'favicon.ico'), ico(small));
// On a home screen the picture's corners are cut round: the mark keeps a margin.
writeFileSync(join(site, 'shared', 'icons', 'apple-touch-icon.png'), await draw(square(180, 26), 180, 180, 'png'));
console.log('site/shared/icons/favicon.ico and apple-touch-icon.png');

socket.close();
chrome.kill();
await sleep(400);
rmSync(work, { recursive: true, force: true });
process.exit(0);
