// tools/fill-facts.mjs: what it makes of GitHub's, Scorecard's and Best Practices' answers, and how it writes the
// facts into the front page of mcp.development.sc. No network: the answers are written here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FACTS, PAGE, checkedCoverage, escapeText, factsFrom, fillPage, formatDay, formatNumber, latestFrom } from '../tools/fill-facts.mjs';

const COVERAGE = '{"schemaVersion":1,"label":"coverage","message":"88%","color":"green"}';

const ANSWERS = {
  repository: { stargazers_count: 1234 },
  latest: { tag_name: 'v0.1.0', published_at: '2026-12-20T23:30:00Z' },
  releases: [
    {
      assets: [
        { name: 'sc-blackbox-mcp-windows-x86_64.zip', download_count: 1000 },
        { name: 'sc-blackbox-mcp-macos-arm64.tar.gz', download_count: 200 },
        { name: 'sc-blackbox-mcp-linux-x86_64.tar.gz', download_count: 30 },
        { name: 'sc-blackbox-skill.zip', download_count: 500 },
        { name: 'sc-blackbox-mcp.cdx.json', download_count: 7 },
        { name: 'coverage.json', download_count: 9000 },
        { name: 'SHA256SUMS', download_count: 40 },
      ],
    },
    { assets: [{ name: 'sc-blackbox-mcp-macos-x86_64.tar.gz', download_count: 4 }] },
  ],
  runs: { workflow_runs: [{ conclusion: 'success' }] },
  search: { total_count: 3 },
  commit: { commit: { committer: { date: '2026-12-21T01:02:03Z' } } },
  scorecard: { score: 7.43 },
  bestPractices: { badge_level: 'passing' },
  coverage: COVERAGE,
};

test('every fact of the contract gets its value, written as the contract asks', () => {
  assert.deepEqual(factsFrom(ANSWERS), {
    release: 'v0.1.0 (2026-12-20)',
    downloads: '1,234',
    checks: 'passing',
    coverage: '88%',
    scorecard: '7.4 of 10',
    'best-practices': 'passing',
    stars: '1,234',
    issues: '3',
    'last-commit': '2026-12-21',
  });
});

test('only the program\'s archives count as downloads, over every release', () => {
  const { downloads } = factsFrom({ releases: ANSWERS.releases });
  assert.equal(downloads, '1,234', '1000 + 200 + 30 + 4: not the skill, the SBOM, coverage.json or SHA256SUMS');
  assert.equal(factsFrom({ releases: [] }).downloads, '0', 'no release yet: nothing downloaded');
});

test('checks say passing or failing, and nothing for any other ending', () => {
  assert.equal(factsFrom({ runs: { workflow_runs: [{ conclusion: 'failure' }] } }).checks, 'failing');
  assert.equal(factsFrom({ runs: { workflow_runs: [{ conclusion: 'cancelled' }] } }).checks, '');
  assert.equal(factsFrom({ runs: { workflow_runs: [] } }).checks, '');
});

test('an answer that did not come, or came in another form, leaves its fact empty', () => {
  const facts = factsFrom({});
  assert.deepEqual(Object.keys(facts), FACTS);
  for (const name of FACTS) assert.equal(facts[name], '', name);
  const odd = factsFrom({ latest: { tag_name: 7 }, scorecard: { score: 'high' }, bestPractices: { badge_level: '<b>gold</b>' }, repository: {}, commit: { commit: {} }, coverage: '<html>' });
  for (const name of FACTS) assert.equal(odd[name], '', name);
});

test('the Best Practices level is shown only once it is passing, silver or gold', () => {
  for (const level of ['passing', 'silver', 'gold']) assert.equal(factsFrom({ bestPractices: { badge_level: level } })['best-practices'], level);
  assert.equal(factsFrom({ bestPractices: { badge_level: 'in_progress' } })['best-practices'], '', 'not yet passing: no level to show');
  assert.equal(factsFrom({ bestPractices: { badge_percentage_0: 100 } })['best-practices'], '');
});

test('numbers get commas from a thousand, days are the day in UTC', () => {
  assert.equal(formatNumber(0), '0');
  assert.equal(formatNumber(999), '999');
  assert.equal(formatNumber(1000), '1,000');
  assert.equal(formatNumber(1234567), '1,234,567');
  assert.equal(formatDay('2026-12-20T23:59:59-08:00'), '2026-12-21');
  assert.equal(formatDay('not a time'), '');
});

test('only a coverage file in shields.io\'s form, with a share as its message, is served', () => {
  assert.deepEqual(checkedCoverage(COVERAGE), JSON.parse(COVERAGE));
  assert.equal(checkedCoverage('{"schemaVersion":1,"label":"coverage","message":"<b>88%</b>","color":"green"}'), null);
  assert.equal(checkedCoverage('{"schemaVersion":2,"label":"coverage","message":"88%","color":"green"}'), null);
  assert.equal(checkedCoverage('Not Found'), null);
  assert.equal(checkedCoverage(`${COVERAGE}${' '.repeat(600)}`), null, 'nothing large');
  assert.equal(checkedCoverage(undefined), null);
});

test('values are written into the page as text, never as markup', () => {
  assert.equal(escapeText('<a href="x">&</a>'), '&lt;a href=&quot;x&quot;&gt;&amp;&lt;/a&gt;');
  const page = FACTS.map((name) => `<li>${name} <span data-fact="${name}"></span></li>`).join('\n');
  const filled = fillPage(page, { ...factsFrom({}), release: 'v1 <script>' });
  assert.ok(filled.includes('<span data-fact="release">v1 &lt;script&gt;</span>'));
  assert.ok(filled.includes('<span data-fact="stars"></span>'), 'an empty value leaves its element empty');
  assert.equal(filled.split('\n').length, FACTS.length, 'nothing else in the page changes');
});

test('a page without each element exactly once is refused', () => {
  const page = FACTS.map((name) => `<span data-fact="${name}"></span>`).join('');
  assert.throws(() => fillPage(page.replace('<span data-fact="issues"></span>', ''), factsFrom({})), /"issues" 0 times/);
  assert.throws(() => fillPage(`${page}<span data-fact="stars"></span>`, factsFrom({})), /"stars" 2 times/);
});

test('the front page of mcp.development.sc, as synced, has each fact\'s element once and empty', () => {
  const html = readFileSync(PAGE, 'utf8');
  for (const name of FACTS) {
    assert.equal(html.split(`<span data-fact="${name}"></span>`).length - 1, 1, name);
  }
  const named = [...html.matchAll(/data-fact="([^"]+)"/g)].map((match) => match[1]);
  assert.deepEqual(named, FACTS, 'and no fact this tool does not know');
});

test('latest.json names the newest release: its version, its page and its day, and nothing else', () => {
  assert.deepEqual(latestFrom(ANSWERS.latest), {
    version: '0.1.0',
    url: 'https://github.com/eugenebednik/sc-blackbox-mcp/releases/tag/v0.1.0',
    published: '2026-12-20',
  });
  assert.equal(
    `${JSON.stringify(latestFrom({ tag_name: 'v12.3.45', published_at: '2027-01-02T00:00:00Z', body: 'notes', author: { login: 'x' } }))}\n`,
    '{"version":"12.3.45","url":"https://github.com/eugenebednik/sc-blackbox-mcp/releases/tag/v12.3.45","published":"2027-01-02"}\n',
    'the file as it is written: one line, in this order, with nothing of the rest of the answer',
  );
});

test('without a release of a plain version there is no latest.json, and the address answers 404', () => {
  for (const latest of [
    undefined,
    null,
    {},
    { message: 'Not Found' },
    { tag_name: 'v0.2.0-rc.1', published_at: '2026-12-20T23:30:00Z' },
    { tag_name: '0.2.0', published_at: '2026-12-20T23:30:00Z' },
    { tag_name: 'v0.2', published_at: '2026-12-20T23:30:00Z' },
    { tag_name: 'v0.2.0', published_at: 'soon' },
    { tag_name: 'v0.2.0', published_at: '2026-12-20T23:30:00Z', prerelease: true },
    { tag_name: 'v0.2.0', published_at: '2026-12-20T23:30:00Z', draft: true },
    { tag_name: 'v0.2.0<script>', published_at: '2026-12-20T23:30:00Z' },
  ]) {
    assert.equal(latestFrom(latest), null, JSON.stringify(latest));
  }
});
