// Says whether blackbox.development.sc should be put live again now, between the daily runs:
// when SC Blackbox has a newer release, a new level of its OpenSSF Best Practices badge, or
// another number of stars than the live front page shows. The newest release matters soon,
// because the programs learn of it from the live site. The other facts (downloads, issues and
// the rest) wait for the daily run: downloads change all the time.
//
// .github/workflows/refresh.yml runs it once an hour, and starts ci.yml when it says "changed".
//
//   node tools/facts-changed.mjs        (GITHUB_TOKEN, when set, is sent to GitHub's API only)
import { appendFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { BEST_PRACTICES, REPOSITORY, factsFrom, get } from './fill-facts.mjs';

/** The facts that put the site live again when they change. */
export const WATCHED = ['release', 'best-practices', 'stars'];
export const LIVE_PAGE = 'https://blackbox.development.sc/';

const ENTITIES = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'" };

/** The value of each watched fact on a page, as text; an empty string when the page has none. */
export function liveFacts(html) {
  const facts = {};
  for (const name of WATCHED) {
    const match = html.match(new RegExp(`<span data-fact="${name}">([^<]*)</span>`));
    facts[name] = match ? match[1].replace(/&(?:amp|lt|gt|quot|#39);/g, (entity) => ENTITIES[entity]) : '';
  }
  return facts;
}

/**
 * The names of the watched facts whose fresh value differs from the live one. A fresh value
 * that could not be got is empty, and never counts: the site is not put live to lose a fact.
 */
export function whatChanged(live, fresh) {
  return WATCHED.filter((name) => (fresh[name] ?? '') !== '' && fresh[name] !== (live[name] ?? ''));
}

async function main() {
  const [repository, latest, bestPractices, page] = await Promise.all([
    get(`https://api.github.com/repos/${REPOSITORY}`, { github: true }),
    get(`https://api.github.com/repos/${REPOSITORY}/releases/latest`, { github: true }),
    get(BEST_PRACTICES),
    get(`${LIVE_PAGE}?facts=${Date.now()}`, { json: false }),
  ]);
  const fresh = factsFrom({ repository, latest, bestPractices });
  const live = liveFacts(page ?? '');
  const changed = page === undefined ? [] : whatChanged(live, fresh);
  for (const name of WATCHED) console.log(`  ${name}: live "${live[name]}", now "${fresh[name] || '(not got)'}"`);
  console.log(changed.length ? `Changed: ${changed.join(', ')}. The site is put live again.` : 'Nothing changed that cannot wait for the daily run.');
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `changed=${changed.length > 0}\n`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
