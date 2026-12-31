import assert from 'node:assert/strict';
import { buildSync } from 'esbuild';
async function load(name) {
  const src = buildSync({
    entryPoints: ['src/beyond/' + name + '.ts'],
    bundle: true,
    format: 'esm',
    write: false,
  });
  return import(
    'data:text/javascript;base64,' + Buffer.from(src.outputFiles[0].contents).toString('base64')
  );
}
const { newMatch, play, brambleMove, columns, landing } = await load('four');
const { winFour } = await load('quests');
const moves = (seq) => seq.reduce(play, newMatch());
const empty = newMatch();
for (const x of [-1, 7, 2.51, NaN]) assert.equal(play(empty, x), empty);
assert.equal(play(empty, 1).last, 36);
assert.equal(empty.board[36], null);
const full = moves([3, 3, 3, 3, 3, 3]);
assert.equal(landing(full.board, 3), -1);
assert.equal(play(full, 3), full);
const diagonal = [0, 1, 1, 2, 3, 2, 2, 3, 4, 3, 3];
for (const seq of [
  [0, 5, 1, 4, 2, 5, 3],
  [1, 2, 1, 2, 1, 2, 1],
  diagonal,
  diagonal.map((x) => 6 - x),
]) {
  const m = moves(seq);
  assert.equal(m.result, 'flower');
  assert.equal(m.line.length, 4);
  assert.equal(play(m, 0), m);
  assert.equal(brambleMove(m), -1);
}
const double = moves([0, 6, 2, 6, 4, 5, 3, 5, 1]);
assert.equal(double.line.length, 5);
// Two alternating rows shifted by two prevent diagonal runs.
const draw = newMatch();
draw.board = Array.from({ length: 42 }, (_, i) =>
  (Math.floor(i / 7) + Math.floor((i % 7) / 2)) % 2 === 0 ? 'flower' : 'bramble',
);
draw.board[0] = null;
assert.equal(play(draw, 0).result, 'draw');
for (const rand of [0, 0.47, 0.999]) {
  const block = moves([3, 4, 3, 5, 3]);
  assert.equal(
    brambleMove(block, () => rand),
    3,
  );
  const win = moves([0, 3, 0, 3, 0, 3, 6]);
  assert.equal(
    brambleMove(win, () => rand),
    3,
  );
  const unsafe = moves([2, 0, 0, 1, 1, 4, 2]);
  assert.notEqual(
    brambleMove(unsafe, () => rand),
    3,
  );
}
let seed = 5;
const random = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
for (let i = 0; i < 150; i++) {
  let m = newMatch();
  for (let n = 0; n < 42 && !m.result; n++) {
    const legal = columns.filter((c) => !m.board[c]);
    const c =
      m.turn === 'flower' ? legal[Math.floor(random() * legal.length)] : brambleMove(m, random);
    assert.ok(legal.includes(c));
    m = play(m, c);
    assert.equal(m.board.filter(Boolean).length, n + 1);
  }
  assert.ok(m.result);
}
const original = { powerUps: { rain: 0, bee: 2, sunshine: 0 }, coins: 42 };
const first = winFour(original, '2027-01-01');
assert.equal(original.powerUps.bee, 2);
assert.equal(first.powerUps.bee, 3);
assert.equal(winFour(first, '2027-01-01'), first);
assert.equal(winFour(first, '2027-01-02').powerUps.bee, 4);
console.log(
  'Four in Bloom passed gravity, bad moves, both diagonals, horizontal, vertical, five, draw, win and block, 150 games and daily Bee.',
);
