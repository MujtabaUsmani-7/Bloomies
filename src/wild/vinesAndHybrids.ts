import M from 'matter-js';
import { W, dist, type Point } from './wildConfig';
import { FLOWER_STAGES } from '../game/flowers';

export type Hybrid='Snapdragon'|'Thorn Bomb'|'Spinner Fan';
export const recipes: [number,number,Hybrid][]=[
  [3,4,'Snapdragon'],[6,7,'Thorn Bomb'],[2,8,'Spinner Fan'],
];
export interface Meta {
  kind:'bloom'|'hybrid'|'curse'; stage:number; hybridType?:Hybrid; spawnTime:number;
  meteor:boolean; depth:number; lastBounce:number; origin:Point; bites:number; nextBite:number;
}
export type Bloom=M.Body & {plugin:Meta};
export const meta=(b:Bloom):Meta=>b.plugin;
export function recipe(a:Bloom,b:Bloom,speed:number){
  const u=meta(a),v=meta(b);
  if(speed<=W.mutationSpeed||u.kind!=='bloom'||v.kind!=='bloom')return;
  return recipes.find(([l,h])=>l===Math.min(u.stage,v.stage)&&h===Math.max(u.stage,v.stage))?.[2];
}
export function pull(a:Bloom,target:Point,strength:number) {
  const d=Math.max(1,dist(a.position,target)),k=a.mass*strength/d;
  M.Body.applyForce(a,a.position,{x:(target.x-a.position.x)*k,y:(target.y-a.position.y)*k});
}

export class Roots {
  links=new Map<M.Constraint,[Bloom,Bloom]>();
  private since=new Map<string,number>();
  constructor(private world:M.World){}
  remove(b:Bloom){
    for(const [link,pair] of this.links)if(pair.includes(b))this.cut(link);
    for(const key of this.since.keys())if(key.startsWith(b.id+':')||key.endsWith(':'+b.id))this.since.delete(key);
  }
  private cut(link:M.Constraint){M.Composite.remove(this.world,link);this.links.delete(link)}
  clear(){for(const link of this.links.keys())this.cut(link);this.since.clear()}
  update(bodies:Bloom[],dt:number,magnet:boolean){
    const used=new Set<number>();
    for(const [link,[a,b]] of this.links){
      if(dist(a.position,b.position)>a.circleRadius!+b.circleRadius!+W.vineBreak)this.cut(link);
      else {used.add(a.id);used.add(b.id)}
    }
    const next=new Map<string,number>();
    const groups:Bloom[][]=Array.from({length:11},()=>[]);
    for(const a of bodies)if(meta(a).kind==='bloom')groups[meta(a).stage].push(a);
    for(const group of groups)for(let i=0;i<group.length;i++)for(let j=i+1;j<group.length;j++){
      const a=group[i],b=group[j],d=dist(a.position,b.position),gap=d-a.circleRadius!-b.circleRadius!;
      if(gap<=0)continue;
      if(magnet&&gap<=W.magnetGap){pull(a,b.position,W.magnetForce);pull(b,a.position,W.magnetForce)}
      if(gap>W.vineGap||used.has(a.id)||used.has(b.id)||this.links.size>=W.vineCap)continue;
      const key=a.id+':'+b.id, time=(this.since.get(key)??0)+dt;
      if(time<W.vineTime){next.set(key,time);continue}
      const link=M.Constraint.create({bodyA:a,bodyB:b,length:d*W.vineLength,
        stiffness:W.vineStiffness,damping:W.vineDamping});
      M.Composite.add(this.world,link);this.links.set(link,[a,b]);used.add(a.id);used.add(b.id);
    }
    this.since=next;
  }
}

export interface Effects {
  remove:(b:Bloom)=>void; reward:(points:number,coins:number)=>void;
  burst:(p:Point,color:string)=>void;
}
export function detonate(b:Bloom,all:Bloom[],fx:Effects){
  fx.remove(b);fx.burst(b.position,'#ea5376');
  let cleared=0;
  for(const other of all){
    const m=meta(other),d=dist(b.position,other.position);
    if(m.kind!=='bloom'||d>W.blastRange)continue;
    if(m.stage<=5&&cleared<W.blastCap){
      cleared++;fx.reward(FLOWER_STAGES[m.stage].points,0);fx.remove(other);fx.burst(other.position,'#f89c95');
    }else{
      const k=W.blastSpeed*(1-d/W.blastRange)/Math.max(1,d);
      M.Body.setVelocity(other,{x:(other.position.x-b.position.x)*k,y:(other.position.y-b.position.y)*k});
    }
  }
}
export function tickHybrid(b:Bloom,all:Bloom[],now:number,mid:number,fx:Effects){
  const m=meta(b),age=now-m.spawnTime;
  if(m.hybridType!=='Spinner Fan'){
    pull(b,m.origin,Math.min(W.anchorCap,dist(b.position,m.origin)*W.anchor));
    M.Body.applyForce(b,b.position,{x:0,y:-b.mass*W.gravity*W.gravityScale});
  }
  if(m.hybridType==='Snapdragon' && now>=m.nextBite){
    const food=all.find(t=>meta(t).kind==='bloom'&&meta(t).stage<2&&
      dist(t.position,b.position)<W.hybridRadius+t.circleRadius!+W.chompReach);
    if(!food)return;
    fx.reward(FLOWER_STAGES[meta(food).stage+1].points,W.chompCoins);
    fx.remove(food);fx.burst(food.position,'#88d556');m.nextBite=now+W.chompMs;
    if(++m.bites===W.chomps){fx.remove(b);fx.burst(b.position,'#ff8888')}
  }else if(m.hybridType==='Spinner Fan'){
    if(age>=W.fanLife){fx.remove(b);fx.reward(0,W.fanCoins);fx.burst(b.position,'#83d7de');return}
    for(const t of all)if(meta(t).kind==='bloom'&&meta(t).stage<=3&&dist(t.position,b.position)<W.fanReach){
      const twin=all.find(o=>o!==t&&meta(o).kind==='bloom'&&meta(o).stage===meta(t).stage&&dist(o.position,t.position)<W.fanReach);
      pull(t,twin?.position??{x:mid,y:t.position.y},W.fanForce);
    }
  }
}
