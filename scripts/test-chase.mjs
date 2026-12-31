import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { buildSync } from 'esbuild';
const { outputFiles } = buildSync({
  stdin: {
    contents:
      "export * from './src/game/roll';export * from './src/beyond/chase';export * from './src/game/renderer';",
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  platform: 'node',
  format: 'cjs',
  external: ['matter-js'],
});
const req = createRequire(import.meta.url),
  mod = { exports: {} };
new Function('module', 'exports', 'require', outputFiles[0].text)(mod, mod.exports, req);
const { rollingBloom, inheritRoll, settleBlooms, Chase, drawFlower } = mod.exports;
const M = req('matter-js');
for (const x of [39, 210, 381]) {
  const engine = M.Engine.create({
    gravity: { x: 0, y: 1.48, scale: 0.001 },
    positionIterations: 10,
    velocityIterations: 8,
  });
  const seed = rollingBloom(x, 58, 20, { frictionAir: 0.006, friction: 0.17, restitution: 0.255 });
  const wall = (...a) => M.Bodies.rectangle(...a, { isStatic: true });
  M.Composite.add(engine.world, [
    seed,
    wall(9, 300, 18, 600),
    wall(411, 300, 18, 600),
    wall(210, 588, 420, 24),
  ]);
  const tick = (n) => {
    for (let i = 0; i < n; i++) {
      M.Engine.update(engine, 1000 / 60);
      settleBlooms(engine, 1000 / 60);
    }
  };
  tick(36);
  assert.ok(seed.angle === 0 && seed.angularVelocity === 0 && Math.abs(seed.position.x - x) < 0.1);
  tick(64);
  const after = { ...seed.position },
    angle = seed.angle;
  tick(90);
  assert.ok(Math.abs(seed.angle - angle) < 0.03, 'shell keeps spinning at rest');
  assert.ok(Math.abs(seed.position.x - x) < 22, 'uncontrolled drift on a vertical drop');
  assert.ok(seed.position.y > 554 && seed.speed < 0.08);
  assert.ok(Math.abs(seed.position.x - after.x) < 3, 'bloom continues sliding');
}
// A glancing contact can still roll a bloom down its neighbour.
{
  const engine=M.Engine.create();
  const seed=rollingBloom(211,240,20,{friction:.17});
  const other=M.Bodies.circle(187,320,38,{isStatic:true});
  M.Composite.add(engine.world,[seed,other]);
  for(let n=0;n<30;n++) M.Engine.update(engine,1000/60);
  assert.ok(Math.abs(seed.angle)>.05 && seed.position.x>225);
}
// Track the transform used to draw each face without an image snapshot.
// Across all stages, the final arc is the smile and must stay level.
for (let stage = 0; stage < 11; stage++)
  for (const spin of [-4.45, 1.92, 7.5]) {
    let rotation = 0,
      smile = null;
    const stack = [],
      shell = [];
    const ctx = new Proxy(
      {
        globalAlpha: 1,
        save() {
          stack.push(rotation);
        },
        restore() {
          rotation = stack.pop();
        },
        rotate(angle) {
          rotation += angle;
          shell.push(rotation);
        },
        arc() {
          smile = rotation;
        },
        createRadialGradient() {
          return { addColorStop() {} };
        },
        createLinearGradient() {
          return { addColorStop() {} };
        },
      },
      { get: (t, k) => t[k] ?? (() => {}) },
    );
    drawFlower(ctx, stage, 0, 0, 36, spin);
    assert.equal(shell[0], spin);
    assert.equal(smile, 0);
    assert.equal(stack.length, 0);
  }
const a = rollingBloom(80, 120, 20, {}),
  b = rollingBloom(120, 120, 20, {});
M.Body.setVelocity(a, { x: 0, y: 6 });
const joined = rollingBloom(100, 120, 26, {});
inheritRoll(joined, a, b);
assert.ok(joined.angularVelocity < 0 && joined.angularVelocity >= -0.12);
console.log('Drops, flat floor, glancing merge and upright faces for all 11 species passed.');
for (const dt of [1 / 120, 1 / 60, 1 / 30, 0.074])
  for (const mirror of [true, false]) {
    for (const strategy of ['follow', 'idle', 'avoid']) {
      const run = new Chase(mirror);
      for (let t = 0; t < 26 && !run.result; t += dt) {
        const next = run.next;
        if (next && strategy !== 'idle') {
          let lane = next.sap;
          if (strategy === 'avoid' && next.blocks.length === 3) lane = next.sap === 0 ? -1 : 0;
          else if (strategy === 'avoid' && next.blocks.length < 2)
            lane = [0, -1, 1].find((v) => !next.blocks.includes(v) && v !== next.sap);
          if (run.lane !== lane) run.act(lane < run.lane ? 'left' : 'right');
          if (next.blocks.length === 3 && next.distance - run.distance < 3 && run.height === 0)
            run.act('jump');
        }
        run.advance(dt);
      }
      assert.equal(run.result, { follow: 'mended', idle: 'caught', avoid: 'patched' }[strategy]);
      if (strategy === 'follow') assert.deepEqual([run.sap, run.hits], [run.rows.length, 0]);
      const snap = JSON.stringify(run);
      run.act('left');
      run.advance(1);
      assert.equal(JSON.stringify(run), snap);
    }
  }
const shielded = new Chase(false, true);
shielded.advance(3.1);
assert.deepEqual([shielded.shield, shielded.hits], [false, 0]);
shielded.advance(14);
assert.equal(shielded.result, 'caught');
const centerOnly = new Chase();
for (let i = 0; i < 1400; i++) {
  const row = centerOnly.next;
  if (row && row.distance - centerOnly.distance < 3 && centerOnly.height === 0) centerOnly.act('jump');
  centerOnly.advance(1 / 60);
}
assert.equal(centerOnly.result, 'patched');
console.log(
  'Both route directions, perfect run, caught, partial escape, and result lock passed at four frame rates.',
);
