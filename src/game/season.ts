import type {PlayerProgress, PotSkinId} from './types';

// Calendar arithmetic on date labels avoids DST jumps in local time.
const DAY = 86400000;
const day = (key:string) => Date.parse(key+'T00:00:00Z') / DAY;
const keyOf = (n:number) => new Date(n*DAY).toISOString().slice(0,10);
export function season(key:string) {
  const today = day(key);
  const monday = today - (today+3)%7;
  return {
    days: Array.from({length:today-monday+1},(_,i)=>keyOf(monday+i)),
    end:keyOf(monday+6),
    pot: (Math.floor(monday/7)%2 ? 'orchid' : 'lagoon') as PotSkinId
  };
}
export const isSpecial = (id:PotSkinId) => id==='orchid'||id==='lagoon';
export const reward = (streak:number) => 10 + Math.min(6,streak-1)*5;
export function checkIn(p:PlayerProgress, key:string):PlayerProgress {
  const last=p.login;
  const gap=last ? day(key)-day(last.date) : Infinity;
  if(gap<=0) return p;
  const streak=gap===1 && last && Number.isSafeInteger(last.streak) && last.streak>0 ? last.streak+1 : 1;
  return {...p,login:{date:key,streak},coins:p.coins+reward(streak)};
}
