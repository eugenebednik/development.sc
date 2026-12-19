#!/usr/bin/env node
// Renders the pictures of the "finale" nebula. The page does not need this script: it only
// loads the pictures. Run it again to change the nebula:
//
//   node tools/render-nebula.mjs                 writes the pictures into site/shared/drift/
//   node tools/render-nebula.mjs --preview DIR   also writes PNG previews into DIR
//   node tools/render-nebula.mjs --no-encode --preview DIR   previews only, the pictures stay as they are
//   --half                                       renders at half size, for quick previews only
//
// Plain Node, no packages. It needs cwebp (libwebp) and avifenc (libavif) on the PATH to
// compress the pictures.
// Everything here is made from noise and arithmetic: no photograph, no downloaded picture.
//
// What it draws, back to front:
//   deep.webp     the dim glow far behind, very dark: the page at rest is mostly night
//   stars.webp    a tile of many small stars that stand still
//   gas-a.avif    the gas at rest: thin, grey and silver, dim
//   gas-b.avif    the whole height in one picture: the blue light that swells behind the gas,
//                 the gas at rest, and over it the same gas at its height (wider, brighter, rich
//                 blue at the core, silver at the edges, sharper threads). One picture, so the
//                 page lays fewer layers as large as the window.
//   flashes.avif  small crops of the lit gas in blue light, one per place where a flash can
//                 appear; drift.js lays each over the gas it lights
//   dust.avif     the dark dust in front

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
const HALF = args.includes('--half');
const NO_ENCODE = args.includes('--no-encode') || HALF;
const S = HALF ? 0.5 : 1;

// ---------------------------------------------------------------- settings

const SEED = 20261218;
const W = 2000 * S;        // gas and dust pictures, 4:3
const H = 1500 * S;
const DEEP_W = 800;        // the deep field is smooth: a smaller picture is enough
const DEEP_H = 600;
const BLOOM_W = 640;       // the bloom is smooth as well: drawn small, then into gas-b, larger
const BLOOM_H = 480;
const STAR_W = 2400;       // star tile, shown at 1600 x 1000 CSS pixels
const STAR_H = 1500;
const STAR_COUNT = 2300;   // more and finer than the first design: a dense field

// Where the bright core sits in the picture (0..1). drift.css places the picture by this point:
// if it changes, change the 0.72 and 0.3 there too, and the transform-origin of .drift__gas.
const CORE = { x: 0.72, y: 0.30 };
// The bank of gas runs along this line (0..1 in both directions).
const BANK = { x0: 0.00, y0: 0.15, x1: 1.00, y1: 0.36 };

// The shape of the gas, the same in both states: size of its shapes, how far it is stretched
// along the bank, how much it billows, how puffy it is, how much thread-like detail.
const GAS = { scale: 2.2, stretch: 1.4, bend: 0.72, puffs: 0.35, threads: 0.26, relief: 0.12 };
// The two states of the gas. "from" and "to": the density at which the gas starts to show and
// where it is full (lower shows more gas). "gather": how strongly the bank gathers it. "reach":
// how far the bank extends around the core (1.15 is 15% wider). "glint": how brightly the threads
// catch the light (the contrast). "gamma" and "alpha": how dark the thin gas stays and how opaque
// the densest is. "blue": the share of the picture's blues. "core": how much of the rich blue
// light sits at the core. "rim": how much silver the outer edges of the gas catch. "cells": how
// much the billows of the gas shape the light at the core.
const REST = { from: 0.40, to: 1.18, gather: 0.50, reach: 1.00, glint: 0.30, gamma: 1.6, alpha: 0.48, blue: 0.55, core: 0.0, rim: 0.0, cells: 0 };
const PEAK = { from: 0.30, to: 1.24, gather: 0.58, reach: 1.16, glint: 0.62, gamma: 1.5, alpha: 1.0, blue: 1.0, core: 1.0, rim: 0.55, cells: 1 };
// The dark dust: shapes, where its lane lies across the bank, how much stays clear at the core,
// what share of the picture it covers, and how soft or firm its edge is.
const DUST = { scale: 1.4, stretch: 1.25, bend: 1.0, ragged: 0.26, lane: 0.20, laneAt: 0.08, laneWidth: 0.12,
  clear: 0.26, cover: 0.24, soft: 0.30, firm: 0.11, rim: 0.20, alpha: 0.88 };
// The deep field: how bright it is (the first design had 1).
const DEEP = { light: 0.62 };
// The bloom: how wide the light around the core is, how bright, how far along the bank it reaches.
const BLOOM = { core: 0.21, light: 0.52, bank: 0.34 };
// The flashes: how many places, how wide each is (in picture heights), the size of each cell of
// the atlas in pixels, and how far apart two places must be.
const FLASH = { count: 10, radius: 0.14, cell: 256, apart: 0.13 };

// Colours, as sRGB 0..255. The same names as in site.css.
const VOID = [5, 7, 10];
const SLATE = [24, 32, 42];
const STEEL = [95, 111, 128];
const ASH = [170, 179, 189];
const SILVER = [233, 236, 239];
// The picture's blues, which the page's text does not use. Thin gas and the glow behind it are
// tinted towards them: a little everywhere, more in wide patches. "size" is how wide the patches
// are (smaller number, wider patches).
const DEEP_BLUE = [15, 30, 56];
const BLUE = [70, 106, 154];
const PALE_BLUE = [150, 178, 214];
// The light at the core when the gas is at its height, and the flashes.
const RICH_BLUE = [52, 94, 172];
const NIGHT_BLUE = [34, 62, 124];
const CORE_BLUE = [90, 132, 212];
const ICE = [178, 206, 242];
const HOT = [226, 236, 250];
const FLASH_DEEP = [58, 108, 214];
const FLASH_BLUE = [112, 166, 246];
const FLASH_WHITE = [214, 231, 255];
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

// How much gas there is to light at a point: 1 in the bank's heart, 0 far from it. "reach"
// widens it around the core: the same bank, grown.
function envelope(px, py, reach = 1) {
  px = coreX + (px - coreX) / reach;
  py = coreY + (py - coreY) / reach;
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
  radius = Math.max(1, radius);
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

// How much of the core's rich blue light reaches a point, 0..1.
function coreLight(px, py) {
  return Math.exp(-((px - coreX) ** 2 + (py - coreY) ** 2) / (2 * 0.17 ** 2));
}

// The shape of the gas, once for both states: its density, its threads, a fine grain and its
// slopes. The two states light the same gas, so one can turn into the other without a seam.
function gasField(z, noiseA, noiseB) {
  const dens = new Float32Array(W * H);
  const threads = new Float32Array(W * H);
  const grain = new Float32Array(W * H);
  const puffs = new Float32Array(W * H);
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
      puffs[j * W + i] = puff;
      grain[j * W + i] = 0.5 + fbm(noiseB, wx * 5.0 + 2.0, wy * 5.0 + 9.0, z + 5.0, 3, 0.6) * 1.3;
    }
  }
  const soft = blur(dens, W, H, Math.round(W / 430));
  const [gx, gy] = slopes(soft, W, H);
  return { dens, threads, grain, puffs, gx, gy };
}

// One state of the lit gas. Returns the picture and how lit each point is (0..1).
function shadeGas(field, state, noiseBlue) {
  const { dens, threads, grain, puffs, gx, gy } = field;
  const rgba = new Float32Array(W * H * 4);
  const lit = new Float32Array(W * H);
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W; i++) {
      const k = j * W + i;
      const px = (i + 0.5) / H, py = (j + 0.5) / H;
      const e = envelope(px, py, state.reach);
      // The envelope moves the threshold: a ragged edge instead of a soft blob.
      let v = smooth(state.from, state.to, dens[k] + (e - 0.5) * state.gather);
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
      // At the core the light shows the gas's billows: bright puffs with darker creases, so
      // the brightest part is not a flat patch.
      const glow = coreLight(px, py) * state.core;
      v *= lerp(1, 0.55 + 0.75 * puffs[k], Math.min(1, glow * 1.3) * state.cells);
      // Threads inside the lit gas catch the light.
      v = v * (1 - state.glint * 0.45) + threads[k] * threads[k] * smooth(0.2, 0.8, v) * state.glint;
      v = clamp01(v);
      lit[k] = v;
      // The colour: rich blue light at the core, the picture's blues around it, silver in the
      // densest gas. Edges that face away from the core catch a silver rim.
      const cool = blueAt(noiseBlue, px, py) * state.blue;
      const thin = mix3(mix3(STEEL, BLUE, cool), NIGHT_BLUE, glow);
      const dense = mix3(mix3(ASH, PALE_BLUE, cool * 0.8), CORE_BLUE, glow);
      const high = mix3(SILVER, ICE, glow * 0.8);
      let tone = v < 0.7 ? mix3(thin, dense, v / 0.7) : mix3(dense, high, (v - 0.7) / 0.3);
      const away = clamp01(facing * -0.10);
      const rim = state.rim * away * smooth(0.05, 0.35, v) * (1 - smooth(0.5, 0.9, v)) * (1 - glow);
      tone = mix3(tone, SILVER, clamp01(rim));
      rgba[k * 4] = tone[0]; rgba[k * 4 + 1] = tone[1]; rgba[k * 4 + 2] = tone[2];
      rgba[k * 4 + 3] = clamp01(Math.pow(v, state.gamma) * state.alpha * (1 + 0.6 * rim));
    }
  }
  return { rgba, lit };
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
      let v = (e * (0.30 + 0.34 * cloud) + core * 0.10 + haze * 0.055) * DEEP.light;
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

// The blue light that swells behind the gas. Soft, so a small picture is enough. It fades out
// well inside the picture's edges, so no edge can show when it grows.
function renderBloom(noiseA) {
  const rgba = new Float32Array(BLOOM_W * BLOOM_H * 4);
  for (let j = 0; j < BLOOM_H; j++) {
    for (let i = 0; i < BLOOM_W; i++) {
      const px = (i + 0.5) / BLOOM_H, py = (j + 0.5) / BLOOM_H;
      const core = Math.exp(-((px - coreX) ** 2 + (py - coreY) ** 2) / (2 * BLOOM.core ** 2));
      const band = envelope(px, py, 1.2);
      const cloud = 0.5 + fbm(noiseA, px * 2.2 + 3.1, py * 2.2 + 8.4, 12.0, 4, 0.5) * 1.3;
      const edge = smooth(0, 0.16, Math.min(px / ASPECT, 1 - px / ASPECT)) * smooth(0, 0.14, Math.min(py, 1 - py));
      let v = (core * 0.78 + band * BLOOM.bank) * (0.62 + 0.55 * clamp01(cloud)) * edge;
      v = clamp01(v);
      const tone = v < 0.5 ? mix3(DEEP_BLUE, NIGHT_BLUE, v / 0.5) : mix3(NIGHT_BLUE, RICH_BLUE, (v - 0.5) / 0.5);
      const q = (j * BLOOM_W + i) * 4;
      rgba[q] = tone[0]; rgba[q + 1] = tone[1]; rgba[q + 2] = tone[2];
      rgba[q + 3] = Math.pow(v, 1.15) * BLOOM.light;
    }
  }
  return rgba;
}

// The blue light as the page shows it at the height: the first finale grew it 7% more than the gas,
// from the core. The light is soft, so it is drawn small and sampled up here.
const LIGHT_GROW = 1.07;
function lightAtHeight(light) {
  const out = new Float32Array(W * H * 4);
  for (let j = 0; j < H; j++) {
    const y = CORE.y + ((j + 0.5) / H - CORE.y) / LIGHT_GROW;
    const fy = Math.min(BLOOM_H - 1.001, Math.max(0, y * BLOOM_H - 0.5));
    const iy = Math.floor(fy), ty = fy - iy;
    for (let i = 0; i < W; i++) {
      const x = CORE.x + ((i + 0.5) / W - CORE.x) / LIGHT_GROW;
      const fx = Math.min(BLOOM_W - 1.001, Math.max(0, x * BLOOM_W - 0.5));
      const ix = Math.floor(fx), tx = fx - ix;
      // Premultiplied, from the four nearest pixels.
      const lit = [0, 0, 0, 0];
      for (const [di, dj, wgt] of [[0, 0, (1 - tx) * (1 - ty)], [1, 0, tx * (1 - ty)], [0, 1, (1 - tx) * ty], [1, 1, tx * ty]]) {
        const q = ((iy + dj) * BLOOM_W + ix + di) * 4, a = light[q + 3] * wgt;
        lit[0] += light[q] * a; lit[1] += light[q + 1] * a; lit[2] += light[q + 2] * a; lit[3] += a;
      }
      const k = (j * W + i) * 4;
      for (let c = 0; c < 3; c++) out[k + c] = lit[3] > 0 ? lit[c] / lit[3] : 0;
      out[k + 3] = lit[3];
    }
  }
  return out;
}

// One picture laid over another (colours 0..255, alpha 0..1, as everywhere in this script).
function overlay(top, bottom) {
  const out = new Float32Array(W * H * 4);
  for (let k = 0; k < W * H; k++) {
    const at = top[k * 4 + 3], ab = bottom[k * 4 + 3], a = at + ab * (1 - at);
    for (let c = 0; c < 3; c++) out[k * 4 + c] = a > 0 ? (top[k * 4 + c] * at + bottom[k * 4 + c] * ab * (1 - at)) / a : top[k * 4 + c];
    out[k * 4 + 3] = a;
  }
  return out;
}

// The whole height in one picture, back to front: the blue light, the gas at rest, the gas at its
// height. drift.js fades it in over gas-a and fades gas-a out (as 1 - g^4, the closest to laying
// them separately), so at rest and at the height the page draws one picture of gas, not three.
function wholeHeight(rest, peak, light) {
  return overlay(peak, overlay(rest, lightAtHeight(light)));
}

// Where flashes can appear: places in the lit gas, far enough apart, sorted along the bank.
// Some are kept inside the narrow strip a phone shows (x 0.55..0.80 of the picture).
function flashSites(lit, threads) {
  const r = FLASH.radius;
  // A good place has many lit threads and is not already the brightest gas, where a flash
  // would hardly show.
  const score = (cx, cy) => {
    let glow = 0, veins = 0, n = 0;
    for (let a = -r * 0.7; a <= r * 0.7; a += r / 8) {
      for (let b = -r * 0.7; b <= r * 0.7; b += r / 8) {
        if (a * a + b * b > (r * 0.7) ** 2) continue;
        const i = Math.round((cx + a) * H), j = Math.round((cy + b) * H);
        if (i < 0 || j < 0 || i >= W || j >= H) continue;
        const g = lit[j * W + i], t = threads[j * W + i];
        glow += g; veins += t * t * smooth(0.12, 0.55, g); n++;
      }
    }
    if (!n) return 0;
    return (veins / n) * (1 - smooth(0.42, 0.72, glow / n)) * smooth(0.10, 0.25, glow / n);
  };
  const candidates = [];
  for (let cy = 0.10; cy <= 0.62; cy += 0.02) {
    for (let cx = 0.10 * ASPECT; cx <= 0.96 * ASPECT; cx += 0.02) {
      candidates.push({ x: cx, y: cy, score: score(cx, cy) });
    }
  }
  candidates.sort((a, b) => b.score - a.score);
  const sites = [];
  const take = (pick) => {
    for (const c of candidates) {
      if (sites.length >= FLASH.count) return;
      if (!pick(c)) continue;
      if (sites.some((s) => Math.hypot(s.x - c.x, s.y - c.y) < FLASH.apart)) continue;
      sites.push(c);
    }
  };
  // First a few in the phone's strip, then the best of the rest.
  const phone = (c) => c.x / ASPECT > 0.56 && c.x / ASPECT < 0.79 && c.y > 0.18;
  let inStrip = 0;
  take((c) => phone(c) && inStrip++ < 4);
  take(() => true);
  sites.sort((a, b) => bankFrame(a.x, a.y)[0] - bankFrame(b.x, b.y)[0]);
  return sites;
}

// The atlas of flashes: for each place, the lit threads of the gas there in blue light, the
// light stretched along the bank and gone before the cell's edge. One cell per place, in rows
// of five. The flash lights the gas that is there: it is no lamp of its own.
function renderFlashes(lit, threads, sites, noiseA) {
  const cols = 5, rows = Math.ceil(sites.length / cols), cell = FLASH.cell;
  const aw = cols * cell, ah = rows * cell;
  const rgba = new Float32Array(aw * ah * 4);
  const r = FLASH.radius;
  const at = (f, px, py) => {
    const fx = Math.min(W - 1.001, Math.max(0, px * H - 0.5)), fy = Math.min(H - 1.001, Math.max(0, py * H - 0.5));
    const ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
    return lerp(lerp(f[iy * W + ix], f[iy * W + ix + 1], tx), lerp(f[(iy + 1) * W + ix], f[(iy + 1) * W + ix + 1], tx), ty);
  };
  sites.forEach((s, n) => {
    const ox = (n % cols) * cell, oy = Math.floor(n / cols) * cell;
    for (let j = 0; j < cell; j++) {
      for (let i = 0; i < cell; i++) {
        const dx = ((i + 0.5) / cell * 2 - 1), dy = ((j + 0.5) / cell * 2 - 1);
        // Stretched along the bank: the light runs along the gas.
        const along = dx * bank.ux + dy * bank.uy, across = -dx * bank.uy + dy * bank.ux;
        const d = Math.hypot(along, across / 0.62);
        const px = s.x + dx * r, py = s.y + dy * r;
        const g = at(lit, px, py), t = at(threads, px, py);
        // An uneven edge: the light reaches further along some threads than others.
        const wobble = 0.78 + 0.44 * (0.5 + fbm(noiseA, px * 6 + n * 3.3, py * 6, 21.0, 3));
        const fall = (1 - smooth(0.0, 0.95, d / wobble)) * (1 - smooth(0.82, 0.98, Math.hypot(dx, dy)));
        let v = (0.30 * g + 1.05 * t * t * smooth(0.12, 0.55, g)) * fall;
        v = clamp01(v * 1.9);
        // A thin halo: the light also lifts the space around the threads a little.
        const halo = 0.20 * fall * fall * smooth(0.04, 0.3, g);
        const tone = v < 0.45 ? mix3(FLASH_DEEP, FLASH_BLUE, v / 0.45) : mix3(FLASH_BLUE, FLASH_WHITE, (v - 0.45) / 0.55);
        const q = ((oy + j) * aw + ox + i) * 4;
        rgba[q] = tone[0]; rgba[q + 1] = tone[1]; rgba[q + 2] = tone[2];
        rgba[q + 3] = clamp01(Math.pow(v, 0.85) * 0.95 + halo * (1 - v));
      }
    }
  });
  return { rgba, aw, ah, cols, rows };
}

// A tile of stars: many, small, mostly faint. It repeats, so everything wraps at the edges.
function renderStars() {
  const rand = mulberry32(SEED + 7);
  const rgba = new Float32Array(STAR_W * STAR_H * 4);
  const lum = new Float32Array(STAR_W * STAR_H);
  const tint = new Float32Array(STAR_W * STAR_H * 3);
  for (let s = 0; s < STAR_COUNT; s++) {
    const cx = rand() * STAR_W, cy = rand() * STAR_H;
    const b = 0.06 + 0.94 * Math.pow(rand(), 10);
    const sigma = 0.55 + 0.72 * b;
    const warm = rand();
    const colour = warm > 0.84 ? [244, 236, 226] : warm > 0.4 ? [232, 236, 240] : [208, 222, 242];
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
  const dir = mkdtempSync(join(tmpdir(), 'finale-'));
  const src = join(dir, 'in.png');
  writeFileSync(src, png);
  const out = join(OUT, name);
  if (tool === 'cwebp') execFileSync('cwebp', ['-quiet', ...options, src, '-o', out]);
  else execFileSync('avifenc', [...options, src, out], { stdio: 'ignore' });
  rmSync(dir, { recursive: true, force: true });
  return statSync(out).size;
}

// A flat preview of the stack at one moment, as drift.js lays it. Only for looking at. "glow" 0 is
// the rest, 1 the height; "flash" lights every flash at once at that strength, to see where they lie.
function preview(layers, glow, flash) {
  const { deep, stars, gasA, gasB, dust, atlas, sites } = layers;   // gasB is the whole height
  const restShown = 1 - glow ** 4;
  const out = new Float32Array(W * H * 3);
  const over = (q, rgb, a) => { for (let c = 0; c < 3; c++) out[q + c] = rgb[c] * a + out[q + c] * (1 - a); };
  const r = FLASH.radius;
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W; i++) {
      const q = (j * W + i) * 3, k = j * W + i;
      const di = Math.min(DEEP_W - 1, Math.floor(i * DEEP_W / W)), dj = Math.min(DEEP_H - 1, Math.floor(j * DEEP_H / H));
      for (let c = 0; c < 3; c++) out[q + c] = deep[(dj * DEEP_W + di) * 3 + c];
      const si = Math.floor(i * 1.2 / S) % STAR_W, sj = Math.floor(j * 1.2 / S) % STAR_H, st = (sj * STAR_W + si) * 4;
      over(q, [stars[st], stars[st + 1], stars[st + 2]], stars[st + 3]);
      if (restShown > 0) over(q, [gasA[k * 4], gasA[k * 4 + 1], gasA[k * 4 + 2]], gasA[k * 4 + 3] * restShown);
      if (glow > 0) over(q, [gasB[k * 4], gasB[k * 4 + 1], gasB[k * 4 + 2]], gasB[k * 4 + 3] * glow);
      if (flash > 0) {
        const px = (i + 0.5) / H, py = (j + 0.5) / H;
        sites.forEach((s, n) => {
          const u = (px - s.x) / (2 * r) + 0.5, v = (py - s.y) / (2 * r) + 0.5;
          if (u < 0 || v < 0 || u >= 1 || v >= 1) return;
          const ax = (n % atlas.cols) * FLASH.cell + Math.floor(u * FLASH.cell), ay = Math.floor(n / atlas.cols) * FLASH.cell + Math.floor(v * FLASH.cell);
          const a = (ay * atlas.aw + ax) * 4;
          over(q, [atlas.rgba[a], atlas.rgba[a + 1], atlas.rgba[a + 2]], atlas.rgba[a + 3] * flash);
        });
      }
      over(q, [dust[k * 4], dust[k * 4 + 1], dust[k * 4 + 2]], dust[k * 4 + 3]);
    }
  }
  return out;
}

// ---------------------------------------------------------------- run

const t0 = Date.now();
mkdirSync(OUT, { recursive: true });
const noiseA = makeNoise(SEED), noiseB = makeNoise(SEED + 1), noiseC = makeNoise(SEED + 2), noiseD = makeNoise(SEED + 3);
const noiseE = makeNoise(SEED + 4);
const rand = mulberry32(SEED + 99);

const deep = renderDeep(noiseC);
const field = gasField(0.0, noiseA, noiseB);
console.log(`gas field in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
const rest = shadeGas(field, REST, noiseC);
const peak = shadeGas(field, PEAK, noiseC);
const bloom = renderBloom(noiseE);
const height = wholeHeight(rest.rgba, peak.rgba, bloom);
const sites = flashSites(peak.lit, field.threads);
const atlas = renderFlashes(peak.lit, field.threads, sites, noiseE);
const dust = renderDust(noiseD, noiseB);
const stars = renderStars();
console.log(`rendered in ${((Date.now() - t0) / 1000).toFixed(1)} s`);

// The places of the flashes, for drift.js: centre x and y as shares of the picture's width and
// height, in the order of the atlas's cells.
const r = FLASH.radius;
console.log('flash sites for drift.js (x, y as shares of the picture, in the order of the atlas):');
console.log('  [' + sites.map((s) => `[${(s.x / ASPECT).toFixed(4)}, ${s.y.toFixed(4)}]`).join(', ') + ']');
console.log(`  size: ${(2 * r / ASPECT).toFixed(4)} of the width, ${(2 * r).toFixed(4)} of the height; atlas ${atlas.cols} x ${atlas.rows}`);

const AVIF = ['-q', '68', '--qalpha', '70', '-s', '2', '-d', '10', '-y', '420'];
// gas-b holds the whole height (the light and both states of the gas), which costs bytes at the same
// quality: a little less keeps all the pictures under 140 kB and loses 0.19 of a level on average
// over the dark (0.17 at 68), the same largest error, and 0.08% of pixels off by more than 4.
const AVIF_HEIGHT = ['-q', '62', '--qalpha', '62', '-s', '2', '-d', '10', '-y', '420'];
const sizes = NO_ENCODE ? {} : {
  'deep.webp': encode('cwebp', toPng(deep, DEEP_W, DEEP_H, 3, rand), 'deep.webp', ['-q', '84', '-m', '6', '-sharp_yuv']),
  'gas-a.avif': encode('avifenc', toPng(rest.rgba, W, H, 4, null), 'gas-a.avif', AVIF),
  'gas-b.avif': encode('avifenc', toPng(height, W, H, 4, null), 'gas-b.avif', AVIF_HEIGHT),
  'flashes.avif': encode('avifenc', toPng(atlas.rgba, atlas.aw, atlas.ah, 4, null), 'flashes.avif', ['-q', '72', '--qalpha', '74', '-s', '2', '-d', '10', '-y', '444']),
  'dust.avif': encode('avifenc', toPng(dust, W, H, 4, null), 'dust.avif', AVIF),
  'stars.webp': encode('cwebp', toPng(stars, STAR_W, STAR_H, 4, null), 'stars.webp', ['-lossless', '-z', '9']),
};
let total = 0;
for (const [name, size] of Object.entries(sizes)) { total += size; console.log(`${name.padEnd(13)} ${(size / 1000).toFixed(1)} kB`); }
if (!NO_ENCODE) console.log(`${'all'.padEnd(13)} ${(total / 1000).toFixed(1)} kB`);

if (PREVIEW) {
  mkdirSync(PREVIEW, { recursive: true });
  const layers = { deep, stars, gasA: rest.rgba, gasB: height, dust, atlas, sites };
  writeFileSync(join(PREVIEW, 'preview-rest.png'), toPng(preview(layers, 0, 0), W, H, 3, null));
  writeFileSync(join(PREVIEW, 'preview-half.png'), toPng(preview(layers, 0.5, 0), W, H, 3, null));
  writeFileSync(join(PREVIEW, 'preview-height.png'), toPng(preview(layers, 1, 0), W, H, 3, null));
  writeFileSync(join(PREVIEW, 'preview-flashes.png'), toPng(preview(layers, 1, 1), W, H, 3, null));
  const flat = new Float32Array(atlas.aw * atlas.ah * 3);
  for (let q = 0; q < atlas.aw * atlas.ah; q++) for (let c = 0; c < 3; c++) flat[q * 3 + c] = VOID[c] + (atlas.rgba[q * 4 + c] - VOID[c]) * atlas.rgba[q * 4 + 3];
  writeFileSync(join(PREVIEW, 'atlas.png'), toPng(flat, atlas.aw, atlas.ah, 3, null));
  // One flash at a time, at full strength, over the gas at its height.
  const one = { ...layers, sites: [sites[5]], atlas: { ...atlas, rgba: (() => { const c = new Float32Array(atlas.rgba.length); const ox = (5 % atlas.cols) * FLASH.cell, oy = Math.floor(5 / atlas.cols) * FLASH.cell; for (let j = 0; j < FLASH.cell; j++) for (let i = 0; i < FLASH.cell; i++) for (let k = 0; k < 4; k++) c[(j * atlas.aw + i) * 4 + k] = atlas.rgba[((oy + j) * atlas.aw + ox + i) * 4 + k]; return c; })() } };
  writeFileSync(join(PREVIEW, 'preview-one-flash.png'), toPng(preview(one, 1, 1), W, H, 3, null));
  const gray = (f) => { const o = new Float32Array(W * H * 3); for (let q = 0; q < W * H; q++) o[q * 3] = o[q * 3 + 1] = o[q * 3 + 2] = clamp01(f[q]) * 255; return o; };
  writeFileSync(join(PREVIEW, 'lit-height.png'), toPng(gray(peak.lit), W, H, 3, null));
  writeFileSync(join(PREVIEW, 'puffs.png'), toPng(gray(field.puffs), W, H, 3, null));
  console.log(`previews in ${PREVIEW}`);
}
