// Run from the repository root with node scripts/test-wild.mjs.
import { buildSync } from 'esbuild';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const req=createRequire(import.meta.url);
// Host and dialog checks in the web game also run under the Node test harness.
globalThis.location={hostname:'localhost'};
const load=dev=>{
  const {outputFiles}=buildSync({
    external:['react','react-dom','lucide-react'],jsx:'automatic',loader:{'.css':'empty'},
    stdin:{contents:"export {default as App} from './src/App';"+['wild/WildGarden','wild/DraftModal','wild/WildHudBadges','wild/run','wild/vinesAndHybrids','wild/supernovaFever','wild/wildConfig',
      'wild/modifiers','wild/arenas','wild/render','game/daily','game/sound','game/flowers']
      .map(path=>"export * from './src/"+path+"';").join('\n'),resolveDir:process.cwd()},
    define:{'import.meta.env.DEV':String(dev)},write:false,bundle:true,platform:'node',format:'cjs'
  });
  const mod={exports:{}};
  new Function('module','exports','require',outputFiles[0].text)(mod,mod.exports,req);
  return mod.exports;
};
const {attach,App,DraftModal,WildHudBadges,WildRun,arena,wind,owned,recipe,recipes,meta,segmentHit,Fever,W,dist,dropTraits,detonate,tickHybrid,
  fresh,soundEngine,createSeededRng,freeDrop,pickDropStage}=load(true);
assert.equal(load(false).WildRun.debug,undefined);
const saves=new Map();
Object.defineProperty(globalThis,'localStorage',{value:{getItem:k=>saves.get(k),setItem:(k,v)=>saves.set(k,v)}});
Math.random=createSeededRng('wild-regression');
soundEngine.setSettings(false,false);
const dailySequence = day => {
  const rng=createSeededRng('bloomies_daily_'+day);
  return Array.from({length:100},(_,i)=>pickDropStage(rng,i,0));
};
assert.deepEqual(dailySequence('2026-12-27'),dailySequence('2026-12-27'));
assert.notDeepEqual(dailySequence('2026-12-27'),dailySequence('2026-12-28'));
const series=new Set();
for(let run=0;run<100;run++){
  const rng=createSeededRng('run'+run), seq=[];
  for(let i=0;i<100;i++){
    const stage=freeDrop(i<50?0:4,seq.at(-1),seq.at(-2),rng);
    assert(stage>=0 && stage<=(i<50?3:4));
    assert(stage!==seq.at(-1)||stage!==seq.at(-2));
    seq.push(stage);
  }
  series.add(seq.slice(0,12).join(''));
}
assert.equal(series.size,100);
console.log('100 distinct openings, 10000 free drops and date-seeded replays passed');
const make=(skin='terracotta')=>new WildRun(skin,()=>{});
const menu=renderToStaticMarkup(createElement(App));
for(const label of ['Play Classic Garden','Daily Challenge','Wild Garden','Leaderboard'])assert(menu.includes(label));
const overlay=renderToStaticMarkup(createElement(DraftModal,{hand:['curse','split','magnet'],choose:()=>{}}));
assert.equal(overlay.match(/<button/g).length,3);assert(overlay.includes('1.5s'));
const badges=renderToStaticMarkup(createElement(WildHudBadges,{state:{...make().snapshot(),active:['meteor','split','magnet','pinball']}}));
assert.equal(badges.match(/<button/g).length,4);
const advance=(g,ms)=>{for(let t=0;t<ms;t+=50)g.tick(Math.min(50,ms-t))};
function verify(g){
  assert(g.bodies.size<=W.bodyCap&&g.particles.length<=W.particleCap);
  assert.equal(g.engine.world.constraints.length,g.roots.links.size);
  assert(g.roots.links.size<=6);
  for(const b of g.bodies.values()){
    assert(dist(g.field.confine(b.position,b.circleRadius),b.position)<.002);
  }
  for(const [a,b] of g.roots.links.values())assert(g.bodies.has(a.id)&&g.bodies.has(b.id));
}
function locked(g){
  const n=g.drops,stock={...g.stock},danger=g.danger;
  g.drop();g.activate('rain');g.activate('bee');g.activate('sunshine');g.tick(10);
  assert.equal(g.drops,n);assert.equal(g.power,null);assert.deepEqual(g.stock,stock);assert.equal(g.danger,danger);
}
assert.deepEqual(Array.from({length:1000},(_,i)=>pickDropStage(()=>(i+.5)/1000,5,4))
  .reduce((v,i)=>{v[i]++;return v},[0,0,0,0,0]),[280,250,220,150,100]);
assert.equal(pickDropStage(()=>.9999,5,3),3);
assert.equal(owned('glass',['terracotta']),'terracotta');
assert.equal(owned('glass',['terracotta','glass']),'glass');
for(const skin of ['glass','golden','rooftop','terracotta']){
  const a=arena(1,skin);
  assert(a.wall.isStatic&&a.wall.parts.length>=6);
  for(const r of [16,20.8,26.4,33.6,41.6])for(const x of [-500,900]){
    const pos=a.aim(x,r);
    assert(Math.abs(pos-a.mid)+r<=(skin==='glass'?103:192));
  }
  if(skin==='rooftop'){
    assert(wind(a,6000).warning);assert(wind(a,8100).x>0);assert(wind(a,17100).x<0);
  }
  const g=make(skin);
  for(let i=0;i<1950&&g.phase!=='gameover';i++){
    if(g.phase==='draft')g.choose(0);
    if(i%13===0){g.aim=i%3===0?-100:Math.random()*620;g.drop()}
    g.tick(50);verify(g);
  }
  console.log(skin,g.drops,'drops',g.score,'points',g.phase);
  g.destroy();verify(g);assert.equal(g.engine.world.bodies.length,0);
}
{
  const g=make();g.tick(2000);assert(Math.abs(g.time-50)<.001);
  const all=Array.from({length:14},(_,i)=>g.spawn(0,{x:120+50*(i%2),y:178+50*Math.floor(i/2)}));
  g.roots.update(all,2999,false);assert.equal(g.roots.links.size,0);
  g.roots.update(all,1,false);assert.equal(g.roots.links.size,6);
  g.remove(all[0]);assert.equal(g.roots.links.size,5);
  WildRun.debug(g,'f');assert.equal(g.roots.links.size,0);verify(g);
  g.destroy();assert.equal(g.fever,undefined);
}
{
  const g=make();g.spawn(3,{x:180,y:460});g.spawn(3,{x:240,y:460});g.tick(16);
  assert.equal(g.phase,'draft');locked(g);assert.equal(g.highest,4);
  for(let i=0;i<4;i++){
    assert.equal(new Set(g.hand).size,3);assert(g.hand.every(k=>!g.mods[k]));
    g.choose(2);WildRun.debug(g,'d');
  }
  assert.equal(g.phase,'playing');assert.equal(g.snapshot().active.length,4);
  g.destroy();assert.deepEqual(g.mods,fresh());
}
{
  const g=make();
  for(const [a,b,name] of recipes){
    const u=g.spawn(a,{x:180,y:300}),v=g.spawn(b,{x:210,y:350});
    assert.equal(recipe(u,v,10),undefined);assert.equal(recipe(v,u,11),name);
    g.remove(u);g.remove(v);
  }
  WildRun.debug(g,'v');advance(g,250);
  assert.equal(meta([...g.bodies.values()][0]).hybridType,'Snapdragon');
  g.activate('rain');assert.equal(g.bodies.size,1);
  g.destroy();
}
{
  const g=make();g.mods.split=true;g.current=0;g.drop();advance(g,900);
  assert.equal(g.bodies.size,2);assert([...g.bodies.values()].every(b=>meta(b).depth===1));
  assert.equal(dropTraits(10,{...fresh(),curse:true,meteor:true}).meteor,true);
  g.destroy();
}
{
  const g=make();g.spawn(0,{x:210,y:556});
  g.spawn(10,{x:120,y:270});g.spawn(10,{x:300,y:270});g.tick(16);
  assert.equal(g.phase,'supernova_fever');assert.equal(g.core.length,2);
  for(let i=1;i<=5;i++){
    if(i>1)WildRun.debug(g,'f');
    locked(g);const f=g.fever;
    WildRun.debug(g,'f');assert.equal(f,g.fever);assert.equal(g.engine.timing.timeScale,.2);
    advance(g,7989);assert.equal(g.phase,'supernova_fever');g.tick(1);
    assert.equal(g.engine.timing.timeScale,1);assert.equal(g.bodies.size,0);
    if(i<4){
      assert.equal(g.phase,'pot_shatter');locked(g);
      advance(g,1590);assert.equal(g.field.level,i+1);assert.equal(g.engine.world.bodies.length,1);
      assert.equal(g.phase,'draft');g.choose(0);
    }else assert.equal(g.chain,i-2);
    assert.equal(g.phase,'playing');verify(g);
  }
  g.destroy();
}
{
  const g=make('glass');
  for(let i=0;i<3;i++){
    g.spawn(i,{x:-100,y:700});
    WildRun.debug(g,'p');advance(g,1600);verify(g);g.choose(0);
    assert.equal(g.bodies.size,i+1);
  }
  g.destroy();
}
{
  const g=make();const b=g.spawn(0,{x:210,y:55});
  b.plugin.spawnTime=-5000;g.danger=2999;g.tick(16);
  assert.equal(g.phase,'gameover');verify(g);assert.equal(g.engine.world.bodies.length,0);
  assert.equal(g.engine.events.collisionStart.length,0);
}
{
  const f=new Fever();
  assert(segmentHit({x:0,y:0},{x:200,y:0},{x:100,y:10},11));
  for(let i=0;i<3;i++){
    f.tick(470);const orb=f.targets.find(t=>t.orb);f.slice(orb,orb,true);
  }
  assert.equal(f.orbs,3);assert.equal(f.multiplier,10);
  for(let i=0;i<100;i++)f.tick(50);
  assert(f.multiplier<10&&f.targets.length<=W.feverCap);
}
{
  const g=make(),p={x:210,y:340};
  const snap=g.spawn(0,p,{hybrid:'Snapdragon'});
  for(let i=1;i<=3;i++){
    g.spawn(0,p);tickHybrid(snap,[...g.bodies.values()],i*4000,210,g);
  }
  assert.equal(g.bodies.size,0);assert.equal(g.coins,9);
  const fan=g.spawn(0,p,{hybrid:'Spinner Fan'});
  const bomb=g.spawn(0,p,{hybrid:'Thorn Bomb'});
  const big=g.spawn(9,p);
  for(let i=0;i<6;i++)g.spawn(i,p);
  detonate(bomb,[...g.bodies.values()],g);
  assert.equal(g.bodies.size,4);assert(g.bodies.has(big.id)&&g.bodies.has(fan.id));
  tickHybrid(fan,[...g.bodies.values()],10000,210,g);assert.equal(g.coins,15);
  g.destroy();
}
{
  const g=make();
  g.mods.meteor=true;g.drops=4;g.drop();
  const b=[...g.bodies.values()][0];assert(Math.abs(b.density-W.density*5)<1e-6);
  g.remove(b);
  g.spawn(4,{x:200,y:350});g.spawn(0,{x:225,y:350},{curse:true});
  g.tick(16);assert.equal(g.score,W.cursePoints);assert.equal(g.bodies.size,0);
  g.spawn(5,{x:200,y:350});g.spawn(0,{x:225,y:350},{curse:true});
  g.tick(16);assert.equal(g.bodies.size,2);g.destroy();
}
{
  const g=make();g.reward(1500,0);g.tick(16);assert.equal(g.phase,'draft');
  g.choose(0);g.reward(2250,0);advance(g,44950);assert.equal(g.phase,'playing');
  advance(g,100);assert.equal(g.phase,'draft');g.destroy();
}
assert.deepEqual([...saves.keys()],['bloomies_wild_records_v1']);
assert.equal(make().record.arena,4);
// Exercise the actual input bindings with scaled canvas rectangles and synthetic events.
globalThis.window=Object.assign(new EventTarget(),{matchMedia:()=>({matches:false}),devicePixelRatio:2});
globalThis.document=Object.assign(new EventTarget(),{getElementById:()=>null});
globalThis.HTMLButtonElement=class {};
globalThis.requestAnimationFrame=()=>1;
globalThis.cancelAnimationFrame=()=>{};
function send(target,type,props){target.dispatchEvent(Object.assign(new Event(type),props))}
for(const [width,height,layout] of [[420,600,'desktop'],[266,380,'phone'],[224,320,'landscape']]){
  const g=make();
  const canvas=Object.assign(new EventTarget(),{
    getContext:()=>({scale(){}}),focus(){},setPointerCapture(){},
    getBoundingClientRect:()=>({left:37,top:80,width,height})
  });
  const cleanup=attach(canvas,g);
  const pointer=(type,id,x=.25,y=.7)=>send(canvas,'pointer'+type,{
    pointerId:id,button:0,clientX:37+width*x,clientY:80+height*y,
    pointerType:layout==='desktop'?'mouse':'touch'
  });
  const key=(key,shiftKey=false)=>send(window,'keydown',{key,shiftKey});
  pointer('down',1);pointer('cancel',1);
  pointer('down',2);pointer('up',2);
  assert.equal(g.drops,1,layout+' must accept the next pointer after cancellation');
  assert(Math.abs([...g.bodies.values()][0].position.x-105)<.01);
  advance(g,650);key('ArrowRight');key(' ');assert.equal(g.drops,2);
  key('P');assert(g.paused);key('p');assert(!g.paused);
  key('D',true);assert.equal(g.phase,'draft');key('2');assert.equal(g.phase,'playing');
  key('F',true);g.tick(16);
  const orb=g.fever.targets.find(t=>t.orb);
  pointer('down',3,0,orb.y/600);pointer('move',3,1,orb.y/600);pointer('up',3,1,orb.y/600);
  assert.equal(g.fever.orbs,1);assert.equal(g.drops,2);
  cleanup();key('p');assert(!g.paused);verify(g);
  console.log(layout,'pointer, keyboard, draft, swipe and teardown passed');
}
console.log('Wild Garden regression checks passed');
