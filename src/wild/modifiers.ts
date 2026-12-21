import { Orbit, Flame, Sprout, Droplet, Flower2, Magnet, type LucideIcon } from 'lucide-react';
import { W } from './wildConfig';

export interface RunModifiers {
  pinball:boolean; meteor:boolean; split:boolean; sap:boolean; curse:boolean; magnet:boolean;
}
export type Card = keyof RunModifiers;
export const fresh = ():RunModifiers => ({
  pinball:false, meteor:false, split:false, sap:false, curse:false, magnet:false,
});
export const cards:Record<Card,{name:string; icon:LucideIcon; text:string; stackable:false}> = {
  pinball:{name:'Pinball Walls',icon:Orbit,text:'Bounce off glowing walls for +6 points per hit.',stackable:false},
  meteor:{name:'Meteor Seed',icon:Flame,text:'Every fifth drop weighs five times more. Punch through gaps.',stackable:false},
  split:{name:'Split Pod',icon:Sprout,text:'Seeds burst into two tiny seeds on first impact.',stackable:false},
  sap:{name:'Sticky Sap',icon:Droplet,text:'Triple friction helps blooms grip steep walls.',stackable:false},
  curse:{name:'Black Rose',icon:Flower2,text:'Every tenth drop consumes a tier 1–5 bloom for points and coins.',stackable:false},
  magnet:{name:'Breeze Magnet',icon:Magnet,text:'Nearby twins attract. Overflow time drops from 3s to 1.5s.',stackable:false},
};
export const keys = Object.keys(cards) as Card[];
export function draft(mods:RunModifiers, rng=Math.random):Card[] {
  const pool=keys.filter(k=>!mods[k]);
  // Retire the draft rather than offer a duplicate or an incomplete hand.
  if(pool.length<W.handSize)return [];
  return Array.from({length:W.handSize},()=>pool.splice(Math.floor(rng()*pool.length),1)[0]);
}
export function dropTraits(n:number,m:RunModifiers) {
  return {meteor:m.meteor && n%W.meteorEvery===0, curse:m.curse && n%W.curseEvery===0};
}
