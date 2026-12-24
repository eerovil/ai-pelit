// The shelf's game pages ask for lists by the names in public/scores.js; server/api.js refuses a
// name it does not know, and the player then reads "ei verkkoyhteyttä". So the two must agree (#756).
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { GAMES as SERVER } from '../../server/api.js';

function shelfGames() {
  const store = { getItem: () => null, setItem() {}, removeItem() {} };
  const script = { src: 'https://pelit.example/scores.js', dataset: {}, getAttribute: () => null, hasAttribute: (n) => n === 'data-shelf' };
  const window = { addEventListener() {} };
  const document = { currentScript: script, addEventListener() {}, querySelector: () => null,
    createElement: () => ({ style: {}, setAttribute() {}, addEventListener() {}, appendChild() {} }) };
  vm.runInNewContext(readFileSync(new URL('../../public/scores.js', import.meta.url), 'utf8'),
    { window, document, addEventListener() {}, localStorage: store, location: { pathname: '/', href: 'https://pelit.example/' }, URL, navigator: {}, setTimeout, clearTimeout, fetch: () => Promise.reject(new Error('offline')) });
  return window.AiPelitScores.games;
}

test('every list a game page on the shelf asks for is one the server knows', () => {
  const games = shelfGames(), wrong = [];
  assert.ok(Object.keys(games).length > 30);
  for (const [slug, g] of Object.entries(games)) {
    const takes = (board) => !!SERVER[slug] && SERVER[slug].boards.test(board);
    if (g.lists) { for (const [id] of g.lists) if (!takes(id)) wrong.push(`${slug} ${id}`); continue; }
    if (!g.boards) { if (!takes('main')) wrong.push(`${slug} main`); continue; }
    const prefix = g.boardPrefix || 'taso-', last = g.boardLast || 999;
    if (!takes(prefix + 1) || !takes(prefix + last) || takes(prefix + (last + 1))) wrong.push(`${slug} ${prefix}1–${last}`);
  }
  assert.deepEqual(wrong, []);
});
