import assert from 'node:assert/strict';
import { buildSync } from 'esbuild';
const src = buildSync({
  entryPoints: ['src/beyond/quests.ts'],
  bundle: true,
  write: false,
  platform: 'node',
  format: 'esm',
});
const { discover, trailFor, buyRain, collectRain } = await import(
  'data:text/javascript;base64,' + Buffer.from(src.outputFiles[0].contents).toString('base64')
);
const fresh = {
  coins: 100,
  powerUps: { rain: 2, bee: 2, sunshine: 2 },
  unlockedStages: [0, 1, 2, 3],
  bestScore: 520,
};
let state = fresh;
for (const [n, day] of ['2026-12-31', '2027-01-01'].entries()) {
  assert.equal(trailFor(state, day).pollen, 0);
  const pickup = (index) => discover(state, day, { index });
  for (const index of [3, 4, 5, -1, 1.5]) assert.equal(pickup(index), state);
  for (const index of [2, 0, 1]) {
    if (!n) assert.equal(buyRain(state), state);
    state = pickup(index);
    assert.equal(pickup(index), state);
  }
  assert.equal(state.pollen, (n + 1) * 3);
}
assert.equal(trailFor(state, '2027-01-02').planted, 7);
assert.equal(trailFor({ ...fresh, trail: { day: 'today', pollen: 31 } }, 'today').pollen, 7);
assert.deepEqual(collectRain(state),buyRain(buyRain(state)));
state = collectRain(state);
assert.equal(collectRain(state),state);
assert.equal(collectRain({...fresh,pollen:7}).pollen,1);
assert.equal(buyRain(state), state);
assert.equal(state.pollen, 0);
assert.deepEqual(state.powerUps, { rain: 4, bee: 2, sunshine: 2 });
assert.equal(state.bestScore, 520);
assert.equal(state.coins, 100);
assert.deepEqual(state.unlockedStages, fresh.unlockedStages);
assert.equal(fresh.powerUps.rain, 2);
console.log('Pollen carryover, exchange, repeat prevention, legacy save and rollover passed');
const lib = buildSync({
  entryPoints: ['src/beyond/route.ts'],
  bundle: true,
  write: false,
  platform: 'node',
  format: 'esm',
});
const { route } = await import(
  'data:text/javascript;base64,' + Buffer.from(lib.outputFiles[0].contents).toString('base64')
);
const obstacles = [
  { x: -5.5, z: -1.6, r: 1.84 },
  { x: 5.5, z: -2.5, r: 1.35 },
  { x: -1.82, z: -7.75, r: 0.56 },
  { x: 1.82, z: -7.75, r: 0.56 },
];
const beds = [
  [-1.75, 3.25],
  [1.8, 2.7],
  [-2.25, 0.12],
  [2, -1.3],
  [-2.35, -3.7],
  [3.15, -4.9],
  [-5.5, 3.5],
  [5.65, 2.75],
  [6.7, -0.2],
  [-5.4, -4.87],
  [0, -8.3],
];
const radii = [20, 26, 33, 42, 52, 62, 73, 85, 99, 113, 130];
beds.forEach(([x, z], i) => obstacles.push({ x, z, r: 0.38 + (0.65 + radii[i] / 195) * 0.35 }));
const destinations = [
  [0, 5.5],
  [-5.5, 0.36],
  [5.5, -0.66],
  [0, -6.85],
  [-0.22, 4.07],
  [-4.09, 1.97],
  [-2.61, -2.28],
].map(([x, z]) => ({ x, z }));
for (const start of destinations)
  for (const end of destinations) {
    const path = route(start, end, obstacles);
    assert.deepEqual(path.at(-1), end);
    let from = start;
    for (const target of path) {
      for (let i = 0; i <= 100; i++) {
        const x = from.x + ((target.x - from.x) * i) / 100,
          z = from.z + ((target.z - from.z) * i) / 100;
        for (const o of obstacles) assert.ok(Math.hypot(o.x - x, o.z - z) >= o.r);
      }
      from = target;
    }
  }
console.log('All 49 pairs of spawn, pollen and landmark locations have unobstructed routes');
