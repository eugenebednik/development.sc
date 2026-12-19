#!/usr/bin/env node
// Puts the built site of sc-blackbox-mcp into site/mcp/, the folder that blackbox.development.sc
// serves. That repository builds and checks its pages; this one only serves them. Run it again
// whenever that site changes:
//
//   node tools/sync-mcp-site.mjs ../sc-blackbox-mcp
//
// It gives site/mcp/ exactly the files of <checkout>/site/dist/: new and changed files are
// copied, and files that the built site no longer has are removed. It writes where they came
// from (the commit of the checkout and the date) into tools/mcp-site-source.txt, which is not
// served, and prints what changed. Run with the same checkout twice, it changes nothing.
// Then run sh tests/run.sh, and commit site/mcp/ and tools/mcp-site-source.txt together.
//
// Plain Node 22 or newer, no packages. It needs git.

import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
const TARGET = join(ROOT, 'site', 'mcp');
const SOURCE_FILE = join(HERE, 'mcp-site-source.txt');
const CADDYFILE = join(ROOT, 'Caddyfile');
// Files a computer adds to a folder by itself. They are not part of the built site.
const LEFT_OUT = new Set(['.DS_Store']);

function stop(message) {
  console.error(message);
  process.exit(1);
}

const checkout = process.argv[2];
if (!checkout || process.argv.length > 3) {
  stop('Name the sc-blackbox-mcp checkout whose built site to serve, for example:\n  node tools/sync-mcp-site.mjs ../sc-blackbox-mcp');
}
const dist = resolve(checkout, 'site', 'dist');
const skill = resolve(checkout, 'skills', 'sc-blackbox');
if (!existsSync(join(dist, 'index.html'))) {
  stop(`There is no site/dist/index.html in ${resolve(checkout)}. Is it a checkout of sc-blackbox-mcp, with its site built (node site/build.mjs)?`);
}
if (!existsSync(skill)) {
  stop(`There is no skills/sc-blackbox/ in ${resolve(checkout)}: it is needed to tell the skill's own pages from the lists the build wrote.`);
}

const git = (...args) => execFileSync('git', ['-C', resolve(checkout), ...args], { encoding: 'utf8' }).trim();
const commit = git('rev-parse', 'HEAD');
const committed = git('log', '-1', '--format=%cI');
const uncommitted = git('status', '--porcelain', '--', 'site/dist') !== '';

/** Every file under a folder, by its path inside it (with /), with the SHA-256 of its bytes. */
function filesOf(folder, skipped = []) {
  const found = new Map();
  if (!existsSync(folder)) return found;
  const walk = (at) => {
    for (const entry of readdirSync(at, { withFileTypes: true })) {
      const full = join(at, entry.name);
      const inside = relative(folder, full).split(sep).join('/');
      if (LEFT_OUT.has(entry.name)) {
        skipped.push(inside);
      } else if (entry.isSymbolicLink()) {
        stop(`${inside} in ${folder} is a link. The built site must hold files only: nothing was changed.`);
      } else if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile()) {
        found.set(inside, createHash('sha256').update(readFileSync(full)).digest('hex'));
      }
    }
  };
  walk(folder);
  return new Map([...found].sort(([a], [b]) => (a < b ? -1 : 1)));
}

/** One fingerprint for the whole set of files: their paths and their contents. */
const fingerprint = (files) => createHash('sha256').update([...files].map(([inside, hash]) => `${inside}\0${hash}\n`).join('')).digest('hex');

const skipped = [];
const wanted = filesOf(dist, skipped);
const before = filesOf(TARGET);
const added = [...wanted.keys()].filter((inside) => !before.has(inside));
const changed = [...wanted.keys()].filter((inside) => before.has(inside) && before.get(inside) !== wanted.get(inside));
const removed = [...before.keys()].filter((inside) => !wanted.has(inside));
const same = wanted.size - added.length - changed.length;

// Under /skill/, a folder's index.html is usually the list the build wrote for it. When the skill
// itself has a file of that name, it is the skill's own page: it is sent as text, and the
// server answers its folder with 404 (site/serving.md, "The folder /skill/").
const ownPages = [...wanted.keys()].filter((inside) => /^skill\/(.+\/)?index\.html$/.test(inside) && existsSync(join(skill, ...inside.slice('skill/'.length).split('/'))));

const previous = existsSync(SOURCE_FILE) ? readFileSync(SOURCE_FILE, 'utf8') : '';
const nothingChanged = added.length + changed.length + removed.length === 0;

if (!nothingChanged) {
  // Build the new folder next to the old one, then swap them, so that site/mcp/ is never half done.
  const next = join(ROOT, 'site', `.mcp-sync-${process.pid}`);
  const old = join(ROOT, 'site', `.mcp-old-${process.pid}`);
  rmSync(next, { recursive: true, force: true });
  mkdirSync(next, { recursive: true });
  for (const inside of wanted.keys()) {
    const to = join(next, ...inside.split('/'));
    mkdirSync(dirname(to), { recursive: true });
    cpSync(join(dist, ...inside.split('/')), to);
  }
  if (existsSync(TARGET)) renameSync(TARGET, old);
  renameSync(next, TARGET);
  rmSync(old, { recursive: true, force: true });
}

const record = [
  '# Where site/mcp/ comes from: the built site (site/dist/) of the repository sc-blackbox-mcp.',
  '# tools/sync-mcp-site.mjs writes this file. Change neither it nor site/mcp/ by hand.',
  `commit: ${commit}`,
  `committed: ${committed}`,
  `checkout: ${uncommitted ? 'site/dist had changes that were not committed' : 'site/dist as committed'}`,
  `synced: ${new Date().toISOString().replace(/\.\d+Z$/, 'Z')}`,
  `files: ${wanted.size}`,
  `content: sha256:${fingerprint(wanted)}`,
  ...ownPages.map((inside) => `own page: ${inside}`),
  '',
].join('\n');
// The date is the date of the last change: syncing the same files from the same commit again changes nothing.
const sameSource = previous.replace(/^synced: .*$/m, '') === record.replace(/^synced: .*$/m, '');
if (!sameSource) writeFileSync(SOURCE_FILE, record);

const short = commit.slice(0, 7);
const list = (word, paths) => {
  const shown = paths.slice(0, 40).map((inside) => `    ${word.padEnd(8)} ${inside}`);
  if (paths.length > 40) shown.push(`    ...and ${paths.length - 40} more ${word}`);
  return shown;
};

console.log(nothingChanged
  ? `site/mcp/ already holds the built site of ${resolve(checkout)}: no file changed.`
  : `site/mcp/ now holds the built site of ${resolve(checkout)}.`);
console.log(`  commit ${short} (committed ${committed})${uncommitted ? '' : ', site/dist as committed'}`);
console.log(`  ${wanted.size} files: ${added.length} added, ${changed.length} changed, ${removed.length} removed, ${same} the same`);
for (const line of [...list('added', added), ...list('changed', changed), ...list('removed', removed)]) console.log(line);
if (skipped.length) console.log(`  left out (made by a computer, not by the build): ${skipped.join(', ')}`);
console.log(sameSource ? '  tools/mcp-site-source.txt already says so: left as it is.' : '  wrote tools/mcp-site-source.txt');

let problems = 0;
if (uncommitted) {
  problems++;
  console.log(`\nCareful: site/dist in that checkout has changes that are not committed, so commit ${short} does not describe these files exactly. Commit them there and sync again.`);
}
const caddyfile = readFileSync(CADDYFILE, 'utf8');
for (const inside of ownPages) {
  const folder = `/${inside.replace(/index\.html$/, '')}`;
  if (!caddyfile.includes(folder)) {
    problems++;
    console.log(`\nChange the Caddyfile: ${inside} is a page of the skill itself, so the server must answer ${folder} with 404. Add ${folder} to @own_pages in the block of blackbox.development.sc.`);
  }
}
console.log(`\nNext: sh tests/run.sh, then commit site/mcp/ and tools/mcp-site-source.txt together.`);
process.exit(problems ? 1 : 0);
