// Run from the project root with node scripts/test-adventures.mjs.
import assert from 'node:assert/strict';
import { buildSync } from 'esbuild';

const bundle = buildSync({
  entryPoints: ['src/beyond/adventures.ts'],
  bundle: true,
  write: false,
  platform: 'node',
  format: 'esm',
});
const { Rescue, Lanterns } = await import(
  'data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].contents).toString('base64')
);
const clockBundle = buildSync({
  entryPoints: ['src/beyond/interludes.ts'], bundle:true, write:false, platform:'node', format:'esm',
});
const { Interludes } = await import(
  'data:text/javascript;base64,' + Buffer.from(clockBundle.outputFiles[0].contents).toString('base64')
);
const games = ['chase', 'four', 'glow', 'pond'];
const gaps = [32, 45, 49, 53];

// Enumerate every possible first shuffle and every refill selection, including
// the boundary where the last game would otherwise be a legal first pick.
function* picks(firstChoices) {
  for (let a = 0; a < firstChoices; a++)
    for (let b = 0; b < 3; b++)
      for (let c = 0; c < 2; c++)
        yield [(a + .5) / firstChoices, (b + .5) / 3, (c + .5) / 2];
}
function nextEvent(clock, board) {
  const expected = clock.next;
  const warmed = [];
  for (let second = 0; second < 60; second++) {
    board.dropCount++;
    const event = clock.advance(1, board, false, id => warmed.push(id));
    if (event) {
      assert.equal(event.id, expected);
      assert.deepEqual(warmed, [expected]);
      if (event.id === 'chase') {
        assert.equal(clock.cracks, 4);
        assert.equal(clock.repair, null);
        clock.repair = 'mended';
      }
      return event.id;
    }
  }
  assert.fail('Transfer clock stopped');
}
const sequences = new Set();
for (const initial of picks(4)) {
  const refills = new Set();
  for (const refill of picks(3)) {
    const draws = [...initial, ...refill];
    const clock = new Interludes(() => draws.shift() ?? 0);
    const board = {dropCount:0, mergesThisRun:0, combo:1};
    const order = Array.from({length:8}, () => nextEvent(clock, board));
    assert.deepEqual([...order.slice(0,4)].sort(), games);
    assert.deepEqual([...order.slice(4)].sort(), games);
    assert.notEqual(order[3], order[4]);
    sequences.add(order.slice(0,4).join(','));
    refills.add(order.slice(4).join(','));
  }
  assert.equal(refills.size, 18);
}
assert.equal(sequences.size, 24);

for (const hz of [15,30,60,120]) for (const combo of [1,3]) {
  const clock = new Interludes(()=>combo===1 ? 0 : .99999);
  const board = {dropCount:0,mergesThisRun:0,combo};
  const warmed = [], played = [];
  const tick = (blocked=false)=> clock.advance(1/hz,board,blocked,id=>warmed.push(id));
  for(let i=0;i<40*hz;i++) assert.equal(tick(),undefined);
  assert.equal(clock.remaining,32);
  for(let index=0;index<12;index++) {
    const target = gaps[index % 4];
    const upcoming = clock.next;
    for(let i=0;i<hz*10;i++) assert.equal(tick(true),undefined);
    assert.equal(clock.remaining,target);
    let event,frame=0;
    while(!event && frame<(target+3)*hz){
      if(frame%Math.round(1.45*hz)===0 && !clock.hold){
        board.dropCount++;
        board.mergesThisRun++;
      }
      event=tick();
      frame++;
    }
    assert.deepEqual(event,{id:upcoming,bonus:combo===3});
    assert.notEqual(played.at(-1),event.id);
    played.push(event.id);
    if(played.length%4===0)assert.deepEqual(played.slice(-4).sort(),games);
    assert.ok(frame/hz>=target-6-.01 && frame/hz<target+1.1);
    assert.ok(!clock.hold);
    assert.deepEqual(warmed,played);
  }
}
const idleClock = new Interludes(()=>.1);
const quietBoard={dropCount:1,mergesThisRun:0,combo:0};
for(let i=0;i<1800;i++)assert.equal(idleClock.advance(1/30,quietBoard,false,()=>{}),undefined);
assert.ok(Math.abs(idleClock.remaining-26)<.1);
assert.equal(idleClock.hold,false);

const idle = { x: 0, z: 0 };
for (const hz of [15, 30, 60, 120])
  for (const mirror of [true, false]) {
    const rescue = new Rescue(false, mirror);
    const sail = (x, z, condition) => {
      rescue.steer(x, z);
      for (let i = 0; i < hz * 6 && !condition(); i++) rescue.advance(1 / hz, idle);
      assert.ok(condition());
    };
    for (const i of [0, 2, 3, 1]) {
      const p = rescue.sprouts[i];
      sail(p.x, p.z - 0.35, () => p.saved);
      assert.equal(rescue.result, null, 'must return the sprouts to the dock');
    }
    assert.equal(new Set(rescue.convoy).size, 4);
    sail(0, 3.76, () => !!rescue.result);
    assert.equal(rescue.result, 'success');
    rescue.advance(25, idle);
    assert.equal(rescue.result, 'success');
    const lost = new Rescue(false, mirror);
    lost.advance(20.1, idle);
    assert.equal(lost.result, 'miss');
    const protectedRun = new Rescue(true, mirror);
    protectedRun.advance(20.1, idle);
    assert.equal(protectedRun.result, null);
    protectedRun.advance(5, idle);
    assert.equal(protectedRun.result, 'miss');
    const bump = new Rescue(false, mirror);
    bump.steer(bump.eddies[1].x, bump.eddies[1].z);
    bump.advance(0.7, idle);
    assert.ok(bump.bump > 0);
    const lights = new Lanterns(false);
    function watch(model) {
      const shown = [];
      let last = -1;
      for (let i = 0; model.phase !== 'repeat' && i < 8 * hz; i++) {
        model.choose(0);
        model.advance(1 / hz);
        if (model.phase === 'watch' && model.bright !== last && model.bright >= 0)
          shown.push(model.bright);
        last = model.bright;
      }
      return shown;
    }
    for (let round = 0; round < 3; round++) {
      const shown = watch(lights);
      assert.deepEqual(shown, lights.pattern.slice(0, round + 2));
      if (!round) {
        lights.choose((shown[0] + 1) % 4);
        assert.equal(lights.mistakes, 1);
        assert.deepEqual(watch(lights), shown);
      }
      for (const i of shown) lights.choose(i);
      assert.equal(lights.rounds, round + 1);
    }
    assert.equal(lights.result, 'success');
    for (const shield of [false, true]) {
      const test = new Lanterns(shield, () => 0);
      assert.equal(test.chances, shield ? 4 : 3);
      for (let i = 0; i < test.chances; i++) {
        assert.equal(test.result, null);
        watch(test);
        test.choose(1);
      }
      assert.equal(test.result, 'miss');
    }
  }
console.log(
  '24 first orders × 18 legal refills, continuous pacing, idle and blocked timers, combo pacing, pond steering, rescue convoy, dock, swirls, firefly playback, retries, wins, losses and combo bonuses passed.',
);
