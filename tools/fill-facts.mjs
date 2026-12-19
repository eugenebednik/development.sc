// Fills in the facts on the front page of mcp.development.sc, and puts the coverage badge's
// file and the version file in place, from GitHub's API, OpenSSF Scorecard and OpenSSF Best Practices. site/serving.md of sc-blackbox-mcp,
// "The facts on the front page" and "/latest.json", is the contract: which facts, from where, written how.
//
// The deploy runs it on its own copy of the repository, before the image is built, and again
// once a day. Nothing it writes is committed. It never stops a release: a fact it cannot get
// stays empty, and the page then shows that fact's name as a plain link.
//
//   node tools/fill-facts.mjs        (GITHUB_TOKEN, when set, is sent to GitHub's API only)
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const REPOSITORY = 'eugenebednik/sc-blackbox-mcp';
export const PAGE = new URL('../site/mcp/index.html', import.meta.url);
/** The server's own folder for the badge's file: served at /badges/ (Caddyfile), never committed. */
export const BADGES = new URL('../site/badges/', import.meta.url);
/** The server's own folder for the version file: served at /latest.json (Caddyfile), never committed. */
export const VERSION = new URL('../site/version/', import.meta.url);
/** The facts of the contract, in its order. */
export const FACTS = ['release', 'downloads', 'checks', 'coverage', 'scorecard', 'best-practices', 'stars', 'issues', 'last-commit'];
/** The project's entry at OpenSSF Best Practices, and the levels of its badge that are shown. */
export const BEST_PRACTICES = 'https://www.bestpractices.dev/projects/18380.json';
const LEVELS = ['passing', 'silver', 'gold'];
/** The program's archives: only these count as downloads (not the skill, SBOM, coverage or sums). */
const ARCHIVE = /^sc-blackbox-mcp-.+\.(?:zip|tar\.gz)$/;

/** 1234 -> "1,234" */
export function formatNumber(number) {
  return String(Math.trunc(number)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/** An ISO time -> its day in UTC, "2026-12-20" */
export function formatDay(time) {
  const day = new Date(time);
  return Number.isNaN(day.getTime()) ? '' : day.toISOString().slice(0, 10);
}

/** Text for an HTML element: never markup. */
export function escapeText(text) {
  return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/**
 * The coverage badge's file, if it is one: shields.io's endpoint form, small, with a share as
 * its message. Anything else is not served.
 */
export function checkedCoverage(text) {
  if (typeof text !== 'string' || text.length > 512) return null;
  try {
    const badge = JSON.parse(text);
    const ok = badge && badge.schemaVersion === 1 && typeof badge.label === 'string' && typeof badge.color === 'string'
      && typeof badge.message === 'string' && /^\d{1,3}(?:\.\d+)?%$/.test(badge.message);
    return ok ? badge : null;
  } catch {
    return null;
  }
}

/**
 * The file that the program's daily version check reads, from GitHub's newest release: its
 * version without the "v", the address of its page and its day. Only a release whose tag is a
 * plain version, such as v0.2.0, gives one; anything else gives null, and /latest.json then
 * answers 404, which the program takes as no answer.
 */
export function latestFrom(latest) {
  if (!latest || typeof latest.tag_name !== 'string' || latest.draft || latest.prerelease) return null;
  const tag = /^v(\d+\.\d+\.\d+)$/.exec(latest.tag_name);
  const day = formatDay(latest.published_at);
  if (!tag || !day) return null;
  return { version: tag[1], url: `https://github.com/${REPOSITORY}/releases/tag/${latest.tag_name}`, published: day };
}

/**
 * The value of each fact, from the answers that were got. A missing answer, or one of an
 * unexpected form, gives an empty value.
 */
export function factsFrom({ repository, latest, releases, runs, search, commit, scorecard, bestPractices, coverage } = {}) {
  const facts = Object.fromEntries(FACTS.map((name) => [name, '']));
  if (latest && typeof latest.tag_name === 'string') {
    const day = formatDay(latest.published_at);
    facts.release = day ? `${latest.tag_name} (${day})` : latest.tag_name;
  }
  if (Array.isArray(releases)) {
    let total = 0;
    for (const release of releases) {
      for (const asset of release?.assets ?? []) {
        if (ARCHIVE.test(asset?.name ?? '') && Number.isFinite(asset.download_count)) total += asset.download_count;
      }
    }
    facts.downloads = formatNumber(total);
  }
  const conclusion = runs?.workflow_runs?.[0]?.conclusion;
  if (conclusion === 'success') facts.checks = 'passing';
  if (conclusion === 'failure') facts.checks = 'failing';
  const badge = checkedCoverage(coverage);
  if (badge) facts.coverage = badge.message;
  if (Number.isFinite(scorecard?.score)) facts.scorecard = `${scorecard.score.toFixed(1)} of 10`;
  if (LEVELS.includes(bestPractices?.badge_level)) facts['best-practices'] = bestPractices.badge_level;
  if (Number.isFinite(repository?.stargazers_count)) facts.stars = formatNumber(repository.stargazers_count);
  if (Number.isFinite(search?.total_count)) facts.issues = formatNumber(search.total_count);
  const day = formatDay(commit?.commit?.committer?.date);
  if (day) facts['last-commit'] = day;
  return facts;
}

/**
 * The page with each fact's empty element filled. Each element must stand in the page once,
 * empty, as the contract writes it; otherwise the page is not this contract's and is refused.
 */
export function fillPage(html, facts) {
  let page = html;
  for (const name of FACTS) {
    const element = `<span data-fact="${name}"></span>`;
    const count = page.split(element).length - 1;
    if (count !== 1) throw new Error(`the page has the element of the fact "${name}" ${count} times, not once`);
    page = page.replace(element, `<span data-fact="${name}">${escapeText(facts[name] ?? '')}</span>`);
  }
  return page;
}

/** One answer from GitHub, Scorecard or Best Practices, or undefined when it does not come. */
export async function get(url, { json = true, github = false } = {}) {
  const headers = { 'user-agent': 'development.sc facts' };
  if (github) {
    headers.accept = 'application/vnd.github+json';
    headers['x-github-api-version'] = '2022-11-28';
    if (process.env.GITHUB_TOKEN) headers.authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  }
  try {
    const response = await fetch(url, { headers, redirect: 'follow', signal: AbortSignal.timeout(20000) });
    if (!response.ok) {
      console.log(`  ${url}: ${response.status}`);
      return undefined;
    }
    return json ? await response.json() : await response.text();
  } catch (error) {
    console.log(`  ${url}: ${error.message}`);
    return undefined;
  }
}

async function allReleases() {
  const releases = [];
  for (let page = 1; page <= 20; page += 1) {
    const some = await get(`https://api.github.com/repos/${REPOSITORY}/releases?per_page=100&page=${page}`, { github: true });
    if (!Array.isArray(some)) return page === 1 ? undefined : releases;
    releases.push(...some);
    if (some.length < 100) break;
  }
  return releases;
}

async function main() {
  const api = `https://api.github.com/repos/${REPOSITORY}`;
  console.log(`Facts of ${REPOSITORY}:`);
  const [repository, latest, releases, runs, search, commit, scorecard, bestPractices, coverage] = await Promise.all([
    get(api, { github: true }),
    get(`${api}/releases/latest`, { github: true }),
    allReleases(),
    get(`${api}/actions/workflows/ci.yml/runs?branch=main&event=push&status=completed&per_page=1`, { github: true }),
    get(`https://api.github.com/search/issues?q=${encodeURIComponent(`repo:${REPOSITORY} type:issue state:open`)}`, { github: true }),
    get(`${api}/commits/main`, { github: true }),
    get(`https://api.scorecard.dev/projects/github.com/${REPOSITORY}`),
    get(BEST_PRACTICES),
    get(`https://github.com/${REPOSITORY}/releases/latest/download/coverage.json`, { json: false }),
  ]);
  const facts = factsFrom({ repository, latest, releases, runs, search, commit, scorecard, bestPractices, coverage });
  for (const name of FACTS) console.log(`  ${name}: ${facts[name] || '(left empty)'}`);

  try {
    writeFileSync(PAGE, fillPage(readFileSync(PAGE, 'utf8'), facts));
    console.log(`Wrote the facts into ${fileURLToPath(PAGE)}.`);
  } catch (error) {
    console.log(`::warning::The facts were not written into the page: ${error.message}. It keeps its plain links.`);
  }

  rmSync(BADGES, { recursive: true, force: true });
  if (checkedCoverage(coverage)) {
    mkdirSync(BADGES, { recursive: true });
    writeFileSync(new URL('coverage.json', BADGES), coverage);
    console.log('Wrote badges/coverage.json, as the newest release has it.');
  } else {
    console.log('No coverage.json in a release yet: /badges/coverage.json answers 404.');
  }

  rmSync(VERSION, { recursive: true, force: true });
  const newest = latestFrom(latest);
  if (newest) {
    mkdirSync(VERSION, { recursive: true });
    writeFileSync(new URL('latest.json', VERSION), `${JSON.stringify(newest)}\n`);
    console.log(`Wrote latest.json: version ${newest.version}, published ${newest.published}.`);
  } else {
    console.log('No release with a plain version: /latest.json answers 404.');
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
