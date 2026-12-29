import { buildSync } from 'esbuild';
import assert from 'node:assert/strict';
const bundle=buildSync({
  stdin:{contents:"export * from './src/game/season';export {weeklyBoard} from './src/game/leaderboard'",resolveDir:process.cwd()},
  bundle:true,write:false,format:'esm',platform:'node',define:{'import.meta.env.DEV':'false'}
});
const {season,checkIn,weeklyBoard}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
let p={coins:100,unlockedSkins:['terracotta']};
for(let i=1;i<=9;i++) {
  const date='2026-03-0'+i;
  const before=p.coins;
  p=checkIn(p,date);
  assert.equal(p.login.streak,i);
  assert.equal(p.coins-before,Math.min(40,5+i*5));
  assert.equal(checkIn(p,date),p);
}
assert.equal(checkIn(p,'2026-03-05'),p);
assert.equal(checkIn(p,'2026-03-11').login.streak,1);
assert.equal(checkIn(checkIn({coins:0},'2028-02-29'),'2028-03-01').login.streak,2);
const week=season('2027-01-03');
assert.equal(week.days.length,7);
assert.equal(week.days[0],'2026-12-28');
assert.notEqual(week.pot,season('2027-01-04').pot);
assert.equal(season('2027-01-04').days.length,1);
const boards=week.days.map((date,i)=>({date,source:'global',entries:Array.from({length:25},(_,n)=>({
  id:String(n),score:1000-n,ts:100+i,isPlayer:n===1,
})),updatedAt:100+i}));
const result=weeklyBoard(week.days,boards);
assert.equal(result.entries.length,25);
assert.equal(result.entries[0].date,week.days[0]);
assert.equal(new Set(result.entries.map(e=>e.id)).size,25);
assert.equal(result.playerRank,8);
assert.equal(result.playerBest,999);
assert.equal(weeklyBoard(week.days,boards.map(b=>({...b,source:'local'}))).entries.length,7);
console.log('Streak, calendar, weekly ranking and local fallback checks passed');
