import assert from 'node:assert/strict';
import { buildSync } from 'esbuild';
const src = buildSync({
  entryPoints: ['src/beyond/quests.ts'],
  bundle: true,
  write: false,
  platform: 'node',
  format: 'esm',
});
const { collectRain } = await import(
  'data:text/javascript;base64,' + Buffer.from(src.outputFiles[0].contents).toString('base64')
);
const fresh = {
  coins: 100,
  powerUps: { rain: 2, bee: 2, sunshine: 2 },
  unlockedStages: [0, 1, 2, 3],
  bestScore: 520,
};
for (const pollen of [undefined, -1, 1.1, 0, 1, 2, '4', NaN, Infinity, 2 ** 53]) {
  const state = {...fresh, pollen};
  assert.equal(collectRain(state), state);
}
for (const pollen of [3,4,5,6,10]) {
  const state = {...fresh, pollen};
  const next = collectRain(state);
  assert.deepEqual(next, {...fresh, pollen:pollen%3,
    powerUps:{...fresh.powerUps, rain:2+Math.floor(pollen/3)}});
  assert.equal(collectRain(next),next);
  assert.equal(state.powerUps.rain,2);
}
console.log('Legacy pollen converts once. Invalid balances ignored.');
