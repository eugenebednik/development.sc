#!/usr/bin/env node
// Makes the site's small copies of the "Made by the Community" logo from Star Citizen's Fankit,
// which CIG publishes for fan sites. The Fankit Agreement and its guidelines allow the logo
// only unchanged: no new colour, no effect, no outline, no other proportions. So the copies are
// the logo itself, made smaller and compressed, and nothing else. Run it again only when CIG
// publishes a new Fankit:
//
//   node tools/copy-community-logo.mjs <the Fankit's 03_LOGOS/MadeByTheCommunity_White.png>
//
// It writes into site/shared/community/, at 288 by 288 pixels (the logo is shown at 96 to
// 112 CSS pixels; 288 is sharp up to three device pixels per pixel):
//   made-by-the-community.avif   the one today's browsers load
//   made-by-the-community.webp   lossless, for browsers without AVIF
//   made-by-the-community.png    lossless, for the oldest browsers and for the share pictures
// It needs macOS (sips makes the logo smaller), cwebp (libwebp) and avifenc (libavif).
// Plain Node 22 or newer, no packages.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crc32, deflateSync, inflateSync } from 'node:zlib';

const OUT = fileURLToPath(new URL('../site/shared/community/', import.meta.url));
const NAME = 'made-by-the-community';
const SIZE = 288;

function stop(message) {
  console.error(message);
  process.exit(1);
}

const source = process.argv[2];
if (!source || process.argv.length > 3 || !existsSync(source)) {
  stop('Name the Fankit\'s white "Made by the Community" logo: the file 03_LOGOS/MadeByTheCommunity_White.png\nin the folder of the Fankit, for example:\n  node tools/copy-community-logo.mjs Fankit_2025_11_19/03_LOGOS/MadeByTheCommunity_White.png');
}

/** The pixels of an 8-bit PNG, RGBA or grey and alpha, not interlaced, as { width, height, rgba }. */
function readPng(bytes) {
  let width, height, channels;
  const data = [];
  for (let at = 8; at < bytes.length;) {
    const length = bytes.readUInt32BE(at);
    const type = bytes.toString('latin1', at + 4, at + 8);
    if (type === 'IHDR') {
      width = bytes.readUInt32BE(at + 8);
      height = bytes.readUInt32BE(at + 12);
      channels = { 4: 2, 6: 4 }[bytes[at + 17]];
      if (bytes[at + 16] !== 8 || !channels || bytes[at + 20] !== 0) stop('The logo is not an 8-bit PNG with transparency and without interlacing: copy it by hand.');
    }
    if (type === 'IDAT') data.push(bytes.subarray(at + 8, at + 8 + length));
    at += 12 + length;
  }
  const rows = inflateSync(Buffer.concat(data));
  const stride = width * channels;
  const pixels = Buffer.alloc(height * stride);
  for (let y = 0; y < height; y++) {
    const filter = rows[y * (stride + 1)];
    for (let x = 0; x < stride; x++) {
      const left = x >= channels ? pixels[y * stride + x - channels] : 0;
      const up = y > 0 ? pixels[(y - 1) * stride + x] : 0;
      const corner = x >= channels && y > 0 ? pixels[(y - 1) * stride + x - channels] : 0;
      const value = rows[y * (stride + 1) + 1 + x];
      pixels[y * stride + x] = (value + [0, left, up, (left + up) >> 1, paeth(left, up, corner)][filter]) & 255;
    }
  }
  if (channels === 4) return { width, height, rgba: pixels };
  const rgba = Buffer.alloc(width * height * 4);
  for (let i = 0; i < width * height; i++) rgba.fill(pixels[2 * i], 4 * i, 4 * i + 3).writeUInt8(pixels[2 * i + 1], 4 * i + 3);
  return { width, height, rgba };
}

function paeth(left, up, corner) {
  const guess = left + up - corner;
  const [a, b, c] = [Math.abs(guess - left), Math.abs(guess - up), Math.abs(guess - corner)];
  return a <= b && a <= c ? left : b <= c ? up : corner;
}

/** A PNG of the given pixels: grey and alpha when every pixel is grey (the same pixels, in half the bytes), else RGBA. */
function writePng({ width, height, rgba }) {
  const grey = rgba.every((value, i) => i % 4 !== 0 || (value === rgba[i + 1] && value === rgba[i + 2]));
  const channels = grey ? 2 : 4;
  const pixels = grey ? Buffer.from(rgba.filter((value, i) => i % 4 === 0 || i % 4 === 3)) : rgba;
  const stride = width * channels;
  const rows = [];
  for (let y = 0; y < height; y++) {
    // Each row with the filter that gives the smallest sum: the usual choice of PNG encoders.
    let best;
    for (let filter = 0; filter < 5; filter++) {
      const row = Buffer.alloc(stride + 1);
      row[0] = filter;
      let sum = 0;
      for (let x = 0; x < stride; x++) {
        const left = x >= channels ? pixels[y * stride + x - channels] : 0;
        const up = y > 0 ? pixels[(y - 1) * stride + x] : 0;
        const corner = x >= channels && y > 0 ? pixels[(y - 1) * stride + x - channels] : 0;
        row[x + 1] = (pixels[y * stride + x] - [0, left, up, (left + up) >> 1, paeth(left, up, corner)][filter]) & 255;
        sum += row[x + 1] < 128 ? row[x + 1] : 256 - row[x + 1];
      }
      if (!best || sum < best.sum) best = { row, sum };
    }
    rows.push(best.row);
  }
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const check = Buffer.alloc(4);
    check.writeUInt32BE(crc32(body));
    return Buffer.concat([length, body, check]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = grey ? 4 : 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header),
    chunk('sRGB', Buffer.from([0])),
    chunk('IDAT', deflateSync(Buffer.concat(rows), { level: 9, memLevel: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const work = mkdtempSync(join(tmpdir(), 'development-sc-logo-'));
try {
  // Smaller, with the same proportions. sips keeps the colours and the transparency.
  const smaller = join(work, 'smaller.png');
  execFileSync('sips', ['--resampleHeightWidth', String(SIZE), String(SIZE), source, '--out', smaller], { stdio: 'ignore' });
  const original = readPng(readFileSync(source));
  if (original.width !== original.height) stop('The logo is no longer square: decide its size by hand.');
  const picture = readPng(readFileSync(smaller));

  mkdirSync(OUT, { recursive: true });
  const png = join(OUT, `${NAME}.png`);
  writeFileSync(png, writePng(picture));
  if (!readPng(readFileSync(png)).rgba.equals(picture.rgba)) stop('The PNG written does not hold the same pixels as the smaller logo.');
  execFileSync('cwebp', ['-quiet', '-lossless', '-z', '9', '-metadata', 'none', png, '-o', join(OUT, `${NAME}.webp`)]);
  // Grey (4:0:0) like the logo, the transparency nearly lossless.
  execFileSync('avifenc', ['--speed', '0', '-q', '80', '--qalpha', '92', '--yuv', '400', png, join(OUT, `${NAME}.avif`)], { stdio: 'ignore' });

  for (const kind of ['avif', 'webp', 'png']) {
    console.log(`site/shared/community/${NAME}.${kind}  ${SIZE} x ${SIZE}  ${(statSync(join(OUT, `${NAME}.${kind}`)).size / 1000).toFixed(1)} kB`);
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}
