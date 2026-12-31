// Row zero is the top of the trellis. Only the lowest gap in a column is playable.
export const COLS = 7,
  ROWS = 6;
export type Side = 'flower' | 'bramble';
export type Cell = Side | null;
export type Match = {
  board: Cell[];
  turn: Side;
  last: number;
  line: number[];
  result: Side | 'draw' | null;
};
export function newMatch(): Match {
  return { board: Array(COLS * ROWS).fill(null), turn: 'flower', last: -1, line: [], result: null };
}

export function landing(board: Cell[], column: number) {
  if (!Number.isInteger(column) || column < 0 || column >= COLS) return -1;
  for (let i = column + (ROWS - 1) * COLS; i >= 0; i -= COLS) if (!board[i]) return i;
  return -1;
}

// Precompute every straight run of four, with no wrapping at the edges.
const runs: number[][] = [];
for (let y = 0; y < ROWS; y++)
  for (let x = 0; x < COLS; x++) {
    for (const [dx, dy] of [
      [1, 0],
      [0, 1],
      [1, 1],
      [-1, 1],
    ]) {
      if (x + 3 * dx < 0 || x + 3 * dx >= COLS || y + 3 * dy >= ROWS) continue;
      runs.push([0, 1, 2, 3].map((i) => (y + dy * i) * COLS + x + dx * i));
    }
  }
export function play(match: Match, column: number): Match {
  const last = landing(match.board, column);
  if (match.result || last < 0) return match;
  const board = match.board.slice();
  board[last] = match.turn;
  // A single drop can complete two lines or join a run longer than four.
  const line = [
    ...new Set(
      runs.filter((run) => run.includes(last) && run.every((i) => board[i] === match.turn)).flat(),
    ),
  ];
  const result = line.length ? match.turn : board.every(Boolean) ? 'draw' : null;
  return { board, turn: match.turn === 'flower' ? 'bramble' : 'flower', last, line, result };
}

export const columns = Array.from({ length: COLS }, (_, i) => i);
// Bramble sees immediate wins, blocks and unsafe supports. A small variation in
// quieter positions keeps rematches fresh without missing a forced move.
export function brambleMove(match: Match, random = Math.random) {
  if (match.turn !== 'bramble' || match.result) return -1;
  let best = -Infinity,
    move = -1;
  for (const col of columns) {
    const next = play(match, col);
    if (next === match) continue;
    if (next.result === 'bramble') return col;
    const block = play({ ...match, turn: 'flower' }, col).result === 'flower';
    const unsafe = columns.some((c) => play(next, c).result === 'flower');
    let score = (block ? 1000 : 0) - (unsafe ? 2000 : 0) + random() * 12;
    for (const run of runs) {
      if (!run.includes(next.last)) continue;
      if (run.some((i) => next.board[i] === 'flower')) continue;
      const n = run.filter((i) => next.board[i] === 'bramble').length;
      score += n === 3 ? 10 : n === 2 ? 3 : 1;
    }
    if (score > best) {
      best = score;
      move = col;
    }
  }
  return move;
}
