// tools/facts-changed.mjs: when the hourly check puts the site live again. No network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WATCHED, liveFacts, whatChanged } from '../tools/facts-changed.mjs';

const PAGE = '<li><a href="x">Latest release</a> <span data-fact="release">v0.1.0 (2026-12-19)</span></li>'
  + '<li><a href="y">Best practices</a> <span data-fact="best-practices">silver</span></li>'
  + '<li><a href="z">Stars</a> <span data-fact="stars">3</span></li>';

test('the watched facts are read from the live page as text', () => {
  assert.deepEqual(liveFacts(PAGE), { release: 'v0.1.0 (2026-12-19)', 'best-practices': 'silver', stars: '3' });
  assert.deepEqual(liveFacts('<span data-fact="release">a &amp; b</span>').release, 'a & b');
  assert.deepEqual(liveFacts('no facts here'), Object.fromEntries(WATCHED.map((name) => [name, ''])));
});

test('a newer release, a new badge level or another number of stars puts the site live again', () => {
  const live = liveFacts(PAGE);
  assert.deepEqual(whatChanged(live, { release: 'v0.2.0 (2026-12-20)', 'best-practices': 'silver', stars: '3' }), ['release']);
  assert.deepEqual(whatChanged(live, { release: 'v0.1.0 (2026-12-19)', 'best-practices': 'gold', stars: '3' }), ['best-practices']);
  assert.deepEqual(whatChanged(live, { release: 'v0.1.0 (2026-12-19)', 'best-practices': 'silver', stars: '4' }), ['stars']);
  assert.deepEqual(whatChanged({ release: '', 'best-practices': '', stars: '' }, { release: 'v0.1.0 (2026-12-19)', 'best-practices': 'passing', stars: '0' }), WATCHED, 'a page that lost its facts gets them back');
});

test('nothing changed, or an answer that did not come, leaves the site as it is', () => {
  const live = liveFacts(PAGE);
  assert.deepEqual(whatChanged(live, live), []);
  assert.deepEqual(whatChanged(live, { release: '', 'best-practices': '', stars: '' }), [], 'GitHub or Best Practices did not answer');
  assert.deepEqual(whatChanged(live, {}), []);
});
