#!/usr/bin/env node
// Renders the pictures of the "drift" nebula. The page does not need this script: it only
// loads the pictures. Run it again to change the nebula:
//
//   node tools/render-nebula.mjs                 writes the pictures into site/shared/drift/
//   node tools/render-nebula.mjs --preview DIR   also writes PNG previews into DIR
//   node tools/render-nebula.mjs --no-encode --preview DIR   previews only, the pictures stay as they are
//
// Plain Node, no packages. It needs cwebp (libwebp) and avifenc (libavif) on the PATH to
// compress the pictures.
// Everything here is made from noise and arithmetic: no photograph, no downloaded picture.

import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync, statSync, rmSync, mkdtempSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, '..', 'site', 'shared', 'drift');
const args = process.argv.slice(2);
const PREVIEW = args.includes('--preview') ? args[args.indexOf('--preview') + 1] : null;

// ---------------------------------------------------------------- settings

const SEED = 20261218;
const W = 2000;            // gas and dust pictures, 4:3
const H = 1500;
const DEEP_W = 800;        // the deep field is smooth: a smaller picture is enough
const DEEP_H = 600;
const STAR_W = 2400;       // star tile, shown at 1600 x 1000 CSS pixels
const STAR_H = 1500;
const STAR_COUNT = 1100;

// Where the bright core sits in the picture (0..1). drift.css places the picture by this point:
// if it changes, change the 0.72 and 0.3 there too.
const CORE = { x: 0.72, y: 0.30 };
// The bank of gas runs along this line (0..1 in both directions).
const BANK = { x0: 0.00, y0: 0.15, x1: 1.00, y1: 0.36 };

// The lit gas: size of its shapes, how far it is stretched along the bank, how much it billows,
// how puffy it is, how much thread-like detail, how strongly the bank gathers it, how bright
// the threads glint, how bright it gets. "second" is how far the second gas layer is from the
// first in the noise: near 0 they are alike and one turns into the other, near 1 they differ.
const GAS = { scale: 2.2, stretch: 1.4, bend: 0.72, puffs: 0.35, threads: 0.26, gather: 0.55, glint: 0.36, relief: 0.12, gamma: 1.45, alpha: 0.58, second: 0.3 };
// The dark dust: shapes, where its lane lies across the bank, how much stays clear at the core,
// what share of the picture it covers, and how soft or firm its edge is.
const DUST = { scale: 1.4, stretch: 1.25, bend: 1.0, ragged: 0.26, lane: 0.20, laneAt: 0.08, laneWidth: 0.12,
  clear: 0.26, cover: 0.24, soft: 0.30, firm: 0.11, rim: 0.20, alpha: 0.88 };

// Colours, as sRGB 0..255. The same names as in site.css.
const VOID = [5, 7, 10];
const SLATE = [24, 32, 42];
const STEEL = [95, 111, 128];
const ASH = [170, 179, 189];
const SILVER = [233, 236, 239];
// The picture's blues, which the page's text does not use. Thin gas and the glow behind it are
// tinted towards them: a little everywhere, more in wide patches. The densest gas stays near
// white. "size" is how wide the patches are (smaller number, wider patches).
const DEEP_BLUE = [15, 30, 56];
const BLUE = [70, 106, 154];
const PALE_BLUE = [150, 178, 214];
const BLUES = { everywhere: 0.30, patches: 0.58, size: 1.25 };

// ---------------------------------------------------------------- small tools

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Gradient noise in three dimensions (Ken Perlin's improved noise), about -1..1.
function makeNoise(seed) {
  const rand = mulberry32(seed);
  const p = new Uint8Array(256);
  for (let i = 0; i < 256; i++) p[i] = i;
  for (let i = 255; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); const t = p[i]; p[i] = p[j]; p[j] = t; }
  const perm = new Uint8Array(512);
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  const grad = (h, x, y, z) => {
    h &= 15;
    const u = h < 8 ? x : y;
    const v = h < 4 ? y : (h === 12 || h === 14 ? x : z);
    return ((h & 1) ? -u : u) + ((h & 2) ? -v : v);
  };
  return (x, y, z) => {
    let X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
    x -= X; y -= Y; z -= Z; X &= 255; Y &= 255; Z &= 255;
    const u = x * x * x * (x * (x * 6 - 15) + 10);
    const v = y * y * y * (y * (y * 6 - 15) + 10);
    const w = z * z * z * (z * (z * 6 - 15) + 10);
    const A = perm[X] + Y, AA = perm[A] + Z, AB = perm[A + 1] + Z;
    const B = perm[X + 1] + Y, BA = perm[B] + Z, BB = perm[B + 1] + Z;
    return lerp(
      lerp(lerp(grad(perm[AA], x, y, z), grad(perm[BA], x - 1, y, z), u),
           lerp(grad(perm[AB], x, y - 1, z), grad(perm[BB], x - 1, y - 1, z), u), v),
      lerp(lerp(grad(perm[AA + 1], x, y, z - 1), grad(perm[BA + 1], x - 1, y, z - 1), u),
           lerp(grad(perm[AB + 1], x, y - 1, z - 1), grad(perm[BB + 1], x - 1, y - 1, z - 1), u), v),
      w);
  };
}

// Several octaves of noise, each turned and doubled. About -0.6..0.6.
function fbm(n, x, y, z, octaves, gain = 0.5) {
  let amp = 0.5, sum = 0, norm = 0;
  for (let o = 0; o < octaves; o++) {
    sum += amp * n(x, y, z + o * 17.13);
    norm += amp;
    const nx = 1.6 * x - 1.2 * y + 3.1;
    y = 1.2 * x + 1.6 * y + 1.7;
    x = nx;
    amp *= gain;
  }
  return sum / norm;
}

// Ridged noise: thin bright lines where the noise crosses zero. 0..1.
function ridged(n, x, y, z, octaves) {
  let amp = 0.5, sum = 0, norm = 0, carry = 1;
  for (let o = 0; o < octaves; o++) {
    let v = 1 - Math.abs(n(x, y, z + o * 11.7)) * 1.7;
    v = v < 0 ? 0 : v * v;
    sum += amp * v * carry;
    norm += amp;
    carry = Math.min(1, v * 1.6);
    const nx = 1.6 * x - 1.2 * y + 5.3;
    y = 1.2 * x + 1.6 * y + 2.9;
    x = nx;
    amp *= 0.5;
  }
  return sum / norm;
}

// Billowing noise: round puffs with creases between them. 0..1.
function billow(n, x, y, z, octaves) {
  let amp = 0.5, sum = 0, norm = 0;
  for (let o = 0; o < octaves; o++) {
    sum += amp * Math.min(1, Math.abs(n(x, y, z + o * 7.9)) * 1.9);
    norm += amp;
    const nx = 1.6 * x - 1.2 * y + 2.3;
    y = 1.2 * x + 1.6 * y + 6.1;
    x = nx;
    amp *= 0.5;
  }
  return sum / norm;
}

// ---------------------------------------------------------------- the composition

const ASPECT = W / H;
// Picture coordinates: px runs 0..ASPECT, py runs 0..1, so shapes are not stretched.
const bank = (() => {
  const x0 = BANK.x0 * ASPECT, y0 = BANK.y0, x1 = BANK.x1 * ASPECT, y1 = BANK.y1;
  const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy);
  return { x0, y0, ux: dx / len, uy: dy / len, len };
})();
const coreX = CORE.x * ASPECT, coreY = CORE.y;

// Along and across the bank, in units of the picture's height.
function bankFrame(px, py) {
  const rx = px - bank.x0, ry = py - bank.y0;
  return [rx * bank.ux + ry * bank.uy, -rx * bank.uy + ry * bank.ux];
}

// How much gas there is to light at a point: 1 in the bank's heart, 0 far from it.
function envelope(px, py) {
  const [along, across] = bankFrame(px, py);
  const t = along / bank.len;
  const heart = Math.exp(-(((t - 0.72) / 0.50) ** 2));
  const width = 0.14 + 0.12 * heart;
  const band = Math.exp(-((across / width) ** 2)) * (0.30 + 0.70 * heart);
  const core = Math.exp(-((px - coreX) ** 2 + (py - coreY) ** 2) / (2 * 0.17 ** 2));
  return clamp01(0.80 * band + 0.45 * core);
}

// Central differences of a field, for shading.
function slopes(f, w, h) {
  const gx = new Float32Array(w * h), gy = new Float32Array(w * h);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const il = i > 0 ? i - 1 : i, ir = i < w - 1 ? i + 1 : i;
      const ju = j > 0 ? j - 1 : j, jd = j < h - 1 ? j + 1 : j;
      gx[j * w + i] = (f[j * w + ir] - f[j * w + il]) * 0.5 * h;
      gy[j * w + i] = (f[jd * w + i] - f[ju * w + i]) * 0.5 * h;
    }
  }
  return [gx, gy];
}

// A separable blur with a box of the given radius, run three times (close to a Gaussian).
function blur(f, w, h, radius) {
  let a = Float32Array.from(f), b = new Float32Array(w * h);
  const pass = (src, dst, step, count, lines, lineStep) => {
    for (let l = 0; l < lines; l++) {
      const base = l * lineStep;
      let acc = 0;
      for (let k = -radius; k <= radius; k++) acc += src[base + Math.min(count - 1, Math.max(0, k)) * step];
      for (let k = 0; k < count; k++) {
        dst[base + k * step] = acc / (2 * radius + 1);
        const add = Math.min(count - 1, k + radius + 1), sub = Math.max(0, k - radius);
        acc += src[base + add * step] - src[base + sub * step];
      }
    }
  };
  for (let r = 0; r < 3; r++) {
    pass(a, b, 1, w, h, w);
    pass(b, a, w, h, w, 1);
  }
  return a;
}

// ---------------------------------------------------------------- the layers

// How blue the picture is at a point, 0..1. The same for every layer, so that a patch of blue
// gas lies in a patch of blue glow.
function blueAt(noise, px, py) {
  const patch = smooth(0.30, 0.70, 0.5 + fbm(noise, px * BLUES.size + 11.0, py * BLUES.size + 4.0, 5.0, 3) * 1.5);
  return BLUES.everywhere + BLUES.patches * patch;
}

// Lit gas. Two layers are two slices (z) of the same noise, so one can turn into the other.
function renderGas(z, noiseA, noiseB, noiseBlue) {
  const dens = new Float32Array(W * H);
  const env = new Float32Array(W * H);
  const threads = new Float32Array(W * H);
  const grain = new Float32Array(W * H);
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W; i++) {
      const px = (i + 0.5) / H, py = (j + 0.5) / H;
      const [along, across] = bankFrame(px, py);
      // Stretched along the bank: long streaks, as if the gas were blown.
      const x = along * GAS.scale, y = across * GAS.scale * GAS.stretch;
      // Bent twice by its own noise: the gas curls and folds instead of lying in straight lines.
      const qx = fbm(noiseA, x, y, z, 4), qy = fbm(noiseA, x + 5.2, y + 1.3, z, 4);
      const rx = fbm(noiseA, x + GAS.bend * qx + 1.7, y + GAS.bend * qy + 9.2, z, 4);
      const ry = fbm(noiseA, x + GAS.bend * qx + 8.3, y + GAS.bend * qy + 2.8, z, 4);
      const wx = x + GAS.bend * 1.2 * rx, wy = y + GAS.bend * 1.2 * ry;
      const body = 0.5 + fbm(noiseA, wx, wy, z, 8, 0.56) * 1.3;
      const puff = billow(noiseA, wx * 1.3 + 7.0, wy * 1.3, z + 3.3, 6);
      const thread = ridged(noiseB, wx * 1.5 + 4.0, wy * 1.5, z * 1.3, 5);
      dens[j * W + i] = body * (1 - GAS.puffs) + (0.15 + puff * 1.1) * GAS.puffs + GAS.threads * (thread - 0.25);
      threads[j * W + i] = thread;
      grain[j * W + i] = 0.5 + fbm(noiseB, wx * 5.0 + 2.0, wy * 5.0 + 9.0, z + 5.0, 3, 0.6) * 1.3;
      env[j * W + i] = envelope(px, py);
    }
  }
  const [gx, gy] = slopes(blur(dens, W, H, Math.round(W / 430)), W, H);
  const rgba = new Float32Array(W * H * 4);
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W; i++) {
      const k = j * W + i;
      const px = (i + 0.5) / H, py = (j + 0.5) / H;
      const e = env[k];
      // The envelope moves the threshold: a ragged edge instead of a soft blob.
      let v = smooth(0.34, 1.12, dens[k] + (e - 0.5) * GAS.gather);
      // A shoulder and a fine texture: the densest gas stays below full brightness and does
      // not lie flat.
      v *= (1 - 0.22 * v) * 1.12;
      v *= 0.84 + 0.30 * clamp01(grain[k]);
      v *= 0.28 + 0.72 * e;
      // Light from the core: slopes that face it are a little brighter.
      let lx = coreX - px, ly = coreY - py;
      const ld = Math.hypot(lx, ly) + 1e-6; lx /= ld; ly /= ld;
      const facing = -(gx[k] * lx + gy[k] * ly);
      v *= 1 + GAS.relief * Math.max(-1, Math.min(1, facing * 0.12));
      // Threads inside the lit gas catch the light.
      v = v * (1 - GAS.glint * 0.45) + threads[k] * threads[k] * smooth(0.2, 0.8, v) * GAS.glint;
      v = clamp01(v);
      const cool = blueAt(noiseBlue, px, py);
      const thin = mix3(STEEL, BLUE, cool), dense = mix3(ASH, PALE_BLUE, cool * 0.8);
      const tone = v < 0.7 ? mix3(thin, dense, v / 0.7) : mix3(dense, SILVER, (v - 0.7) / 0.3);
      rgba[k * 4] = tone[0]; rgba[k * 4 + 1] = tone[1]; rgba[k * 4 + 2] = tone[2];
      rgba[k * 4 + 3] = Math.pow(v, GAS.gamma) * GAS.alpha;
    }
  }
  return rgba;
}

// Dark dust in front. Its edge is firmer on the side that faces the core.
function renderDust(noiseA, noiseB) {
  const rgba = new Float32Array(W * H * 4);
  const field = new Float32Array(W * H);
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W; i++) {
      const px = (i + 0.5) / H, py = (j + 0.5) / H;
      const [along, across] = bankFrame(px, py);
      const x = along * DUST.scale + 11.0, y = across * DUST.scale * DUST.stretch + 3.0;
      const wx = x + DUST.bend * fbm(noiseA, x * 0.7 + 1.0, y * 0.7, 4.2, 3);
      const wy = y + DUST.bend * fbm(noiseA, x * 0.7 + 6.3, y * 0.7 + 8.8, 4.2, 3);
      const shape = 0.5 + fbm(noiseA, wx, wy, 4.2, 3, 0.5) * 1.35;
      const ragged = 0.5 + fbm(noiseB, wx * 4.2, wy * 4.2, 1.1, 5, 0.56) * 1.25;
      // The lane below the bank wanders: a straight one would look ruled.
      const wander = fbm(noiseA, along * 1.4 + 31.0, across * 1.4 + 2.2, 7.7, 3) * 0.24;
      const lane = Math.exp(-(((across + wander - DUST.laneAt) / DUST.laneWidth) ** 2)) * DUST.lane;
      const clear = Math.exp(-((px - coreX) ** 2 + (py - coreY) ** 2) / (2 * 0.13 ** 2)) * DUST.clear;
      field[j * W + i] = shape + DUST.ragged * (ragged - 0.5) + lane - clear;
    }
  }
  // The level at which the dust begins is chosen so that it covers a set share of the picture.
  const sorted = Float32Array.from(field).sort();
  const level = sorted[Math.floor((1 - DUST.cover) * (W * H - 1))];
  const [gx, gy] = slopes(blur(field, W, H, Math.round(W / 320)), W, H);
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W; i++) {
      const q = j * W + i;
      const px = (i + 0.5) / H, py = (j + 0.5) / H;
      let lx = coreX - px, ly = coreY - py;
      const ld = Math.hypot(lx, ly) + 1e-6; lx /= ld; ly /= ld;
      const near = Math.exp(-(ld * ld) / (2 * 0.36 ** 2));
      const facing = clamp01(-(gx[q] * lx + gy[q] * ly) * 0.5);
      const width = DUST.soft - (DUST.soft - DUST.firm) * near * (0.4 + 0.6 * facing);
      const a = smooth(level - width / 2, level + width / 2, field[q]);
      const rim = facing * near * a * (1 - a) * 4 * DUST.rim;
      const tone = mix3(mix3(VOID, SLATE, 0.30), STEEL, clamp01(rim));
      rgba[q * 4] = tone[0]; rgba[q * 4 + 1] = tone[1]; rgba[q * 4 + 2] = tone[2];
      rgba[q * 4 + 3] = a * DUST.alpha;
    }
  }
  return rgba;
}

// The still field behind everything: the wide glow of the bank and a little haze. Opaque.
function renderDeep(noiseA) {
  const rgb = new Float32Array(DEEP_W * DEEP_H * 3);
  for (let j = 0; j < DEEP_H; j++) {
    for (let i = 0; i < DEEP_W; i++) {
      const px = (i + 0.5) / DEEP_H, py = (j + 0.5) / DEEP_H;
      const [along, across] = bankFrame(px, py);
      const x = along * 0.9 + 21, y = across * 1.3 + 7;
      const bx = x + 0.8 * fbm(noiseA, x + 1.7, y + 9.2, 9.0, 3), by = y + 0.8 * fbm(noiseA, x + 8.3, y + 2.8, 9.0, 3);
      const cloud = 0.5 + fbm(noiseA, bx, by, 9.0, 4, 0.5) * 1.2;
      const haze = 0.5 + fbm(noiseA, px * 1.1 + 40, py * 1.1 + 13, 2.0, 3, 0.5) * 1.2;
      const e = envelope(px, py);
      const core = Math.exp(-((px - coreX) ** 2 + (py - coreY) ** 2) / (2 * 0.22 ** 2));
      let v = e * (0.30 + 0.34 * cloud) + core * 0.10 + haze * 0.055;
      v = clamp01(v);
      const cool = blueAt(noiseA, px, py);
      const dim = mix3(SLATE, DEEP_BLUE, cool), glow = mix3(STEEL, BLUE, cool);
      const tone = v < 0.30 ? mix3(VOID, dim, v / 0.30) : mix3(dim, glow, (v - 0.30) / 0.70);
      const q = (j * DEEP_W + i) * 3;
      rgb[q] = tone[0]; rgb[q + 1] = tone[1]; rgb[q + 2] = tone[2];
    }
  }
  return rgb;
}

// A tile of stars: few, small, mostly faint. It repeats, so everything wraps at the edges.
function renderStars() {
  const rand = mulberry32(SEED + 7);
  const rgba = new Float32Array(STAR_W * STAR_H * 4);
  const lum = new Float32Array(STAR_W * STAR_H);
  const tint = new Float32Array(STAR_W * STAR_H * 3);
  for (let s = 0; s < STAR_COUNT; s++) {
    const cx = rand() * STAR_W, cy = rand() * STAR_H;
    const b = 0.07 + 0.93 * Math.pow(rand(), 9);
    const sigma = 0.62 + 0.75 * b;
    const warm = rand();
    const colour = warm > 0.8 ? [244, 236, 226] : warm > 0.35 ? [232, 236, 240] : [214, 226, 240];
    const reach = Math.ceil(sigma * 4);
    for (let dy = -reach; dy <= reach; dy++) {
      for (let dx = -reach; dx <= reach; dx++) {
        const ix = Math.floor(cx) + dx, iy = Math.floor(cy) + dy;
        const d2 = (ix + 0.5 - cx) ** 2 + (iy + 0.5 - cy) ** 2;
        const v = b * Math.exp(-d2 / (2 * sigma * sigma));
        if (v < 0.004) continue;
        const q = (((iy % STAR_H) + STAR_H) % STAR_H) * STAR_W + (((ix % STAR_W) + STAR_W) % STAR_W);
        if (v > lum[q]) { tint[q * 3] = colour[0]; tint[q * 3 + 1] = colour[1]; tint[q * 3 + 2] = colour[2]; }
        lum[q] = Math.min(1, lum[q] + v);
      }
    }
  }
  for (let q = 0; q < STAR_W * STAR_H; q++) {
    rgba[q * 4] = tint[q * 3]; rgba[q * 4 + 1] = tint[q * 3 + 1]; rgba[q * 4 + 2] = tint[q * 3 + 2];
    rgba[q * 4 + 3] = Math.pow(lum[q], 0.8) * 0.92;
  }
  return rgba;
}

// ---------------------------------------------------------------- writing files

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
function crcFast(buf) {
  let crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) crc = CRC_TABLE[(crc ^ buf[n]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crcFast(body));
  return Buffer.concat([len, body, crc]);
}
// channels: 3 (RGB) or 4 (RGBA). Values: colours 0..255, alpha 0..1. A little noise before
// rounding keeps smooth dark slopes from breaking into bands.
function toPng(pixels, w, h, channels, rand) {
  const raw = Buffer.alloc((w * channels + 1) * h);
  for (let j = 0; j < h; j++) {
    const row = j * (w * channels + 1);
    raw[row] = 0;
    for (let i = 0; i < w; i++) {
      for (let c = 0; c < channels; c++) {
        let v = pixels[(j * w + i) * channels + c];
        if (c === 3) v *= 255;
        v += rand ? (rand() + rand() - 1) * 0.5 : 0;
        raw[row + 1 + i * channels + c] = v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
      }
    }
  }
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4);
  head[8] = 8; head[9] = channels === 4 ? 6 : 2; head[10] = 0; head[11] = 0; head[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', head), chunk('IDAT', deflateSync(raw, { level: 6 })), chunk('IEND', Buffer.alloc(0)),
  ]);
}

function encode(tool, png, name, options) {
  const dir = mkdtempSync(join(tmpdir(), 'drift-'));
  const src = join(dir, 'in.png');
  writeFileSync(src, png);
  const out = join(OUT, name);
  if (tool === 'cwebp') execFileSync('cwebp', ['-quiet', ...options, src, '-o', out]);
  else execFileSync('avifenc', [...options, src, out], { stdio: 'ignore' });
  rmSync(dir, { recursive: true, force: true });
  return statSync(out).size;
}

// A flat preview of the stack, as the browser shows it at rest. Only for looking at.
function preview(deep, stars, gasA, gasB, dust, opacityA, opacityB, shift) {
  const out = new Float32Array(W * H * 3);
  const over = (q, layer, k, opacity) => {
    const a = layer[k * 4 + 3] * opacity;
    for (let c = 0; c < 3; c++) out[q + c] = layer[k * 4 + c] * a + out[q + c] * (1 - a);
  };
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W; i++) {
      const q = (j * W + i) * 3;
      const di = Math.min(DEEP_W - 1, Math.floor(i * DEEP_W / W)), dj = Math.min(DEEP_H - 1, Math.floor(j * DEEP_H / H));
      for (let c = 0; c < 3; c++) out[q + c] = deep[(dj * DEEP_W + di) * 3 + c];
      const si = Math.floor(i * 1.2) % STAR_W, sj = Math.floor(j * 1.2) % STAR_H;
      over(q, stars, sj * STAR_W + si, 1);
      const ai = Math.min(W - 1, Math.max(0, i - shift.ax)), aj = Math.min(H - 1, Math.max(0, j - shift.ay));
      over(q, gasA, aj * W + ai, opacityA);
      const bi = Math.min(W - 1, Math.max(0, i - shift.bx)), bj = Math.min(H - 1, Math.max(0, j - shift.by));
      over(q, gasB, bj * W + bi, opacityB);
      const ui = Math.min(W - 1, Math.max(0, i - shift.dx)), uj = Math.min(H - 1, Math.max(0, j - shift.dy));
      over(q, dust, uj * W + ui, 1);
    }
  }
  return out;
}

// ---------------------------------------------------------------- run

const t0 = Date.now();
mkdirSync(OUT, { recursive: true });
const noiseA = makeNoise(SEED), noiseB = makeNoise(SEED + 1), noiseC = makeNoise(SEED + 2), noiseD = makeNoise(SEED + 3);
const rand = mulberry32(SEED + 99);

const deep = renderDeep(noiseC);
const gasA = renderGas(0.0, noiseA, noiseB, noiseC);
const gasB = renderGas(GAS.second, noiseA, noiseB, noiseC);
const dust = renderDust(noiseD, noiseB);
const stars = renderStars();
console.log(`rendered in ${((Date.now() - t0) / 1000).toFixed(1)} s`);

const NO_ENCODE = args.includes('--no-encode');
const AVIF = ['-q', '68', '--qalpha', '70', '-s', '2', '-d', '10', '-y', '420'];
const sizes = NO_ENCODE ? {} : {
  'deep.webp': encode('cwebp', toPng(deep, DEEP_W, DEEP_H, 3, rand), 'deep.webp', ['-q', '84', '-m', '6', '-sharp_yuv']),
  'gas-a.avif': encode('avifenc', toPng(gasA, W, H, 4, null), 'gas-a.avif', AVIF),
  'gas-b.avif': encode('avifenc', toPng(gasB, W, H, 4, null), 'gas-b.avif', AVIF),
  'dust.avif': encode('avifenc', toPng(dust, W, H, 4, null), 'dust.avif', AVIF),
  'stars.webp': encode('cwebp', toPng(stars, STAR_W, STAR_H, 4, null), 'stars.webp', ['-lossless', '-z', '9']),
};
let total = 0;
for (const [name, size] of Object.entries(sizes)) { total += size; console.log(`${name.padEnd(12)} ${(size / 1000).toFixed(1)} kB`); }
console.log(`${'all'.padEnd(12)} ${(total / 1000).toFixed(1)} kB`);

if (PREVIEW) {
  mkdirSync(PREVIEW, { recursive: true });
  const still = preview(deep, stars, gasA, gasB, dust, 1, 0, { ax: 0, ay: 0, bx: 0, by: 0, dx: 0, dy: 0 });
  writeFileSync(join(PREVIEW, 'preview-rest.png'), toPng(still, W, H, 3, null));
  const later = preview(deep, stars, gasA, gasB, dust, 0.25, 0.9, { ax: 24, ay: -10, bx: 24, by: -10, dx: -44, dy: 20 });
  writeFileSync(join(PREVIEW, 'preview-later.png'), toPng(later, W, H, 3, null));
  const nodust = new Float32Array(W * H * 4);
  writeFileSync(join(PREVIEW, 'layer-gas-a.png'), toPng(preview(deep, stars, gasA, gasB, nodust, 1, 0, { ax: 0, ay: 0, bx: 0, by: 0, dx: 0, dy: 0 }), W, H, 3, null));
  writeFileSync(join(PREVIEW, 'layer-gas-b.png'), toPng(preview(deep, stars, gasA, gasB, nodust, 0, 1, { ax: 0, ay: 0, bx: 0, by: 0, dx: 0, dy: 0 }), W, H, 3, null));
  const mask = new Float32Array(W * H * 3);
  for (let q = 0; q < W * H; q++) { mask[q * 3] = mask[q * 3 + 1] = mask[q * 3 + 2] = dust[q * 4 + 3] * 255; }
  writeFileSync(join(PREVIEW, 'layer-dust.png'), toPng(mask, W, H, 3, null));
  const bare = preview(deep, stars, gasA, gasB, new Float32Array(W * H * 4), 1, 0.9, { ax: 0, ay: 0, bx: 0, by: 0, dx: 0, dy: 0 });
  let peak = 0;
  for (let q = 0; q < W * H; q++) {
    const l = 0.2126 * bare[q * 3] + 0.7152 * bare[q * 3 + 1] + 0.0722 * bare[q * 3 + 2];
    if (l > peak) peak = l;
  }
  let covered = 0, lit = 0;
  for (let q = 0; q < W * H; q++) { if (dust[q * 4 + 3] > 0.44) covered++; if (gasA[q * 4 + 3] > 0.29) lit++; }
  console.log(`dust covers ${(100 * covered / (W * H)).toFixed(0)}% of the picture, bright gas ${(100 * lit / (W * H)).toFixed(0)}%`);
  console.log(`brightest point without dust, both gas layers at once: sRGB grey ${peak.toFixed(0)}`);
  console.log(`previews in ${PREVIEW}`);
}
