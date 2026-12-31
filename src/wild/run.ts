import M from 'matter-js';
import { rollingBloom, inheritRoll, settleBlooms } from '../game/roll';
import { FLOWER_STAGES as flowers, POT_SKINS } from '../game/flowers';
import type { PotSkinId, PowerUpType } from '../game/types';
import { freeDrop } from '../game/daily';
import { getBridgeValue, isPlaygamaMode, setBridgeValue } from '../game/playgama';
import { soundEngine as audio } from '../game/sound';
import { W, clamp, dist, type Point, type WildPhase } from './wildConfig';
import { arena, wind } from './arenas';
import { draft, fresh, dropTraits, keys, type Card } from './modifiers';
import { Roots, recipe, meta, detonate, tickHybrid, type Bloom, type Hybrid, type Meta } from './vinesAndHybrids';
import { Fever } from './supernovaFever';

const saveKey='bloomies_wild_records_v1';
export function records(){
  const blank={best:0,arena:1,discoveries:[] as string[]};
  try{
    const raw=isPlaygamaMode()?getBridgeValue(saveKey):localStorage.getItem(saveKey);
    const data=JSON.parse(raw??'null');
    if(data&&Number.isSafeInteger(data.best)&&Number.isInteger(data.arena)&&Array.isArray(data.discoveries)){
      blank.best=data.best; blank.arena=data.arena;
      blank.discoveries=data.discoveries.filter((v:unknown)=>typeof v==='string');
    }
  }catch{/* Storage can be unavailable inside an iframe. */}
  return blank;
}
export function owned(id:PotSkinId,unlocked:PotSkinId[]):PotSkinId {
  return unlocked.includes(id)&&POT_SKINS.some(s=>s.id===id)?id:'terracotta';
}
interface Particle extends Point { vx:number;vy:number;color:string;life:number;shard:boolean }
interface Contact {a:Bloom;b?:Bloom;speed:number;normal:Point}
export type Snapshot=ReturnType<WildRun['snapshot']>;
export class WildRun {
  engine=M.Engine.create({gravity:{x:0,y:W.gravity,scale:W.gravityScale}});
  roots=new Roots(this.engine.world);
  field:ReturnType<typeof arena>;
  bodies=new Map<number,Bloom>();
  phase:WildPhase='playing';
  paused=false;
  mods=fresh();
  hand:Card[]=[];
  current=freeDrop(0);
  next=freeDrop(0);
  matches=0;
  rainClaimed=false;
  refillEmpty(key: PowerUpType){
    if(this.disposed||this.stock[key]||this.phase!=='playing')return;
    this.stock[key]=1;
    this.dirty=true;
    this.flush();
  }
  grantRain(){
    if(this.disposed||this.rainClaimed)return;
    this.rainClaimed=true;
    this.stock.rain++;
    this.dirty=true;
    this.flush();
  }
  score=0;coins=0;drops=0;highest=0;danger=0;time=0;phaseMs=0;age=0;chain=1;
  blockedAt=-Infinity;
  lastDrop=-W.dropMs; aim=210;
  power:PowerUpType|null=null;
  swap?:Bloom;
  stock={rain:Number(W.powers),sunshine:Number(W.powers),bee:Number(W.powers)};
  fever?:Fever;
  core:Bloom[]=[];
  record=records();
  particles:Particle[]=[];
  toast='';toastUntil=0;
  shock=0;
  private contacts:Contact[]=[];
  private nextDraft:number=W.draftScore;
  private increment:number=W.draftStep;
  private draftDue=false;
  private lastDraft=-Infinity;
  private lastMutation=-Infinity;
  private dirty=false;
  private disposed=false;
  private listener:(e:M.IEventCollision<M.Engine>)=>void;
  constructor(skin:PotSkinId,private notify:(s:Snapshot)=>void, private onUse?:(type:PowerUpType)=>void){
    if(!this.record.best){
      this.current=Math.floor(Math.random()*3);
      this.next=this.current;
    }
    this.field=arena(1,skin);
    M.Composite.add(this.engine.world,this.field.wall);
    // Record contacts before Matter resolves velocities. Never modify the world in the callback.
    this.listener=e=>{
      if(this.phase!=='playing')return;
      for(const pair of e.pairs){
        const a=this.bodies.get(pair.bodyA.parent.id),b=this.bodies.get(pair.bodyB.parent.id);
        if(!a&&!b)continue;
        const v=M.Vector.sub(pair.bodyA.parent.velocity,pair.bodyB.parent.velocity);
        const normal=pair.collision.normal;
        this.contacts.push({a:(a??b)!,b:a?b:undefined,speed:Math.abs(M.Vector.dot(v,normal)),normal});
      }
    };
    M.Events.on(this.engine,'collisionStart',this.listener);
  }
  snapshot(){
    return {highest:this.highest,matches:this.matches,drops:this.drops,rainClaimed:this.rainClaimed,phase:this.phase,paused:this.paused,score:this.score,coins:this.coins,chain:this.chain,
      stock:{...this.stock},power:this.power,arena:this.field.name,level:this.field.level,
      active:keys.filter(k=>this.mods[k]),hand:this.hand,record:{...this.record},next:this.next,
      nextCurse:dropTraits(this.drops+2,this.mods).curse};
  }
  private flush(){
    if(this.dirty){
      if(this.score>this.record.best)this.save();
      this.dirty=false;
      this.notify(this.snapshot());
    }
  }
  private save(){
    this.record.best=Math.max(this.record.best,this.score);
    this.record.arena=Math.max(this.record.arena,this.field.level);
    try{const serialized=JSON.stringify(this.record);if(isPlaygamaMode())setBridgeValue(saveKey,serialized);else localStorage.setItem(saveKey,serialized)}catch{/* session-only record */}
  }
  private change(phase:WildPhase){
    this.phase=phase;this.phaseMs=0;this.power=null;this.swap=undefined;this.contacts.length=0;
    this.engine.gravity.x=0;this.dirty=true;
  }
  pause(){
    if(this.disposed||this.phase==='draft')return;
    if(!this.paused)this.save();
    this.paused=!this.paused;this.dirty=true;this.flush();
  }
  say(text:string){this.toast=text;this.toastUntil=this.age+W.toastMs}
  burst=(p:Point,color:string,shard=false)=>{
    for(let i=0;i<(shard?4:12)&&this.particles.length<W.particleCap;i++){
      this.particles.push({...p,color,vx:(Math.random()-.5)*240,vy:-Math.random()*220,life:shard?1.5:.7,shard});
    }
  };
  reward=(points:number,coins:number)=>{
    this.score+=points*this.chain;this.coins+=coins;this.dirty=true;
    if(this.score>=this.nextDraft)this.draftDue=true;
  };
  remove=(b:Bloom)=>{
    if(!this.bodies.delete(b.id))return;
    if(this.swap===b)this.swap=undefined;
    this.roots.remove(b);M.Composite.remove(this.engine.world,b);
  };
  radius(stage:number){return Math.min(W.maxRadius,flowers[stage].radius*W.radiusScale)}
  spawn(stage:number,p:Point,opts:{hybrid?:Hybrid;curse?:boolean;meteor?:boolean;depth?:number}={}){
    const r=opts.hybrid?W.hybridRadius:opts.depth?W.miniRadius:this.radius(stage);
    const pos=this.field.confine(p,r);
    const plugin:Meta={kind:opts.hybrid?'hybrid':opts.curse?'curse':'bloom',stage,
      hybridType:opts.hybrid,spawnTime:this.time,lastBounce:-Infinity,depth:opts.depth??0,
      meteor:!!opts.meteor,origin:pos,bites:0,nextBite:this.time+W.chompMs};
    const b=rollingBloom(pos.x,pos.y,r,{plugin,label:plugin.kind,
      density:W.density*(opts.meteor?W.meteorDensity:1),friction:W.friction*(this.mods.sap?W.sap:1),
      restitution:this.field.level===2?W.woodBounce:W.bounce,frictionAir:W.air}) as Bloom;
    this.bodies.set(b.id,b);M.Composite.add(this.engine.world,b);return b;
  }
  drop(){
    if(this.canPlay&&!this.power&&this.time-this.lastDrop<W.dropMs)this.blockedAt=this.time;
    if(!this.canPlay||this.power||this.time-this.lastDrop<W.dropMs||this.bodies.size>=W.bodyCap)return;
    const traits=dropTraits(++this.drops,this.mods);
    this.aim=this.field.aim(this.aim,this.radius(this.current));
    const b=this.spawn(this.current,{x:this.aim,y:W.spawnY},traits);
    if(traits.meteor)M.Body.setVelocity(b,{x:0,y:W.meteorSpeed});
    const previous=this.current;
    this.lastDrop=this.time;this.current=this.next;
    this.next=freeDrop(this.highest,this.current,previous);
    audio.playDrop();this.dirty=true;this.flush();
  }
  get canPlay(){return !this.disposed&&!this.paused&&this.phase==='playing'}
  get grace(){return this.mods.magnet?W.magnetGrace:W.overflow}
  private enterDraft(){
    if(!this.canPlay)return;
    this.draftDue=false;this.hand=draft(this.mods);
    if(!this.hand.length){this.nextDraft=Infinity;return}
    this.change('draft');this.save();
  }
  choose(index:number){
    const card=this.hand[index];
    if(this.phase!=='draft'||!card||this.disposed)return;
    this.mods[card]=true;this.hand=[];this.lastDraft=this.time;
    if(this.score>=this.nextDraft){
      this.increment+=W.draftStep;
      this.nextDraft=this.score+this.increment;
    }
    if(card==='sap')for(const b of this.bodies.values())b.friction=W.friction*W.sap;
    this.change('playing');this.flush();
  }
  private grow(stage:number,p:Point){
    const grown=this.spawn(stage,p);
    if(this.highest<W.discovery&&stage>=W.discovery)this.draftDue=true;
    this.highest=Math.max(this.highest,stage);
    this.reward(flowers[stage].points,W.coinPerMerge);this.burst(p,flowers[stage].primaryColor);
    audio.playMerge(stage,1);
    return grown;
  }
  private split(b:Bloom){
    const m=meta(b);
    if(!this.mods.split||m.kind!=='bloom'||m.stage!==0||m.depth>=W.splitDepth||this.bodies.size>=W.bodyCap)return false;
    this.remove(b);
    for(const dir of [-1,1]){
      const mini=this.spawn(0,{x:b.position.x+dir*(W.miniRadius+1),y:b.position.y-5},{depth:m.depth+1});
      M.Body.setVelocity(mini,{x:dir*W.splitKick,y:-W.splitKick});
    }
    return true;
  }
  private resolve({a,b,speed,normal}:Contact){
    if(!this.bodies.has(a.id)||(b&&!this.bodies.has(b.id)))return;
    const u=meta(a);
    if(!b){
      if(this.split(a))return;
      if(this.mods.pinball&&u.kind==='bloom'&&speed>W.minBounce&&this.time-u.lastBounce>=W.bumperCooldown){
        u.lastBounce=this.time;
        const dir=normal.x*(this.field.mid-a.position.x)+normal.y*(320-a.position.y)<0?-1:1;
        const n=M.Vector.mult(normal,dir),tangent=M.Vector.sub(a.velocity,M.Vector.mult(n,M.Vector.dot(n,a.velocity)));
        M.Body.setVelocity(a,M.Vector.mult(M.Vector.add(tangent,M.Vector.mult(n,speed)),W.pinball));
        this.reward(W.bounceBonus,0);this.burst(a.position,'#ffd451');
      }
      return;
    }
    const v=meta(b),p=M.Vector.mult(M.Vector.add(a.position,b.position),.5);
    if(u.kind==='hybrid'||v.kind==='hybrid'){
      const hybrid=u.kind==='hybrid'?a:b,other=hybrid===a?b:a;
      if(meta(hybrid).hybridType==='Thorn Bomb'&&meta(other).kind==='bloom'&&this.time-meta(hybrid).spawnTime>=W.arm)
        detonate(hybrid,[...this.bodies.values()],this);
      else this.split(other);
      return;
    }
    if(u.kind==='curse'||v.kind==='curse'){
      const target=u.kind==='curse'?v:u;
      if(target.kind==='bloom'&&target.stage<=4){
        this.remove(a);this.remove(b);this.reward(W.cursePoints,W.curseCoins);this.burst(p,'#4b204e');
        this.say('Black Rose  +'+W.curseCoins+' coins');
      }
      return;
    }
    const splitA=this.split(a),splitB=this.split(b);
    if(splitA||splitB)return;
    if(u.stage===v.stage){
      if(u.stage===10){
        this.core=[a,b];
        for(const lotus of this.core){lotus.isSensor=true;M.Body.setStatic(lotus,true)}
        this.beginFever();
      }else{
        this.remove(a);this.remove(b);inheritRoll(this.grow(u.stage+1,p),a,b);
        this.matches++;
        if(this.matches===1||this.matches%5===0){
          const coins=this.matches===1?5:W.refill;
          this.reward(0,coins);
          this.say(this.matches+' matched · +'+coins+' wild coins');
          if(this.matches===1)this.save();
        }
      }
      return;
    }
    const type=recipe(a,b,speed);
    if(!type||this.time-this.lastMutation<W.mutationCooldown)return;
    this.lastMutation=this.time;this.remove(a);this.remove(b);this.spawn(0,p,{hybrid:type});
    if(!this.record.discoveries.includes(type)){this.record.discoveries.push(type);this.save()}
    this.burst(p,'#b06bdd');this.say('Mutant Hybrid!  '+type);this.dirty=true;audio.playMerge(6,1);
  }
  private beginFever(){
    if(!this.canPlay)return;
    this.roots.clear();this.change('supernova_fever');this.fever=new Fever();this.toast='';
    this.engine.timing.timeScale=W.slow;audio.playMerge(10,2);
  }
  private finishFever(){
    const f=this.fever!,a=this.field;let value=0;
    for(const lotus of this.core)this.remove(lotus);
    this.core=[];
    // Drift can create new resting pairs during Fever. Recheck them on resume.
    M.Engine.clear(this.engine);
    this.engine.world.isModified=true;
    for(const b of this.bodies.values())if(meta(b).kind==='bloom'&&b.position.y>=a.floor-(a.floor-a.rim)*W.clearFraction){
      value+=flowers[meta(b).stage].points;this.remove(b);
    }
    const bonus=(value+f.orbs*W.orbPoints)*f.multiplier;
    this.reward(bonus,W.feverCoins);this.say('Supernova  +'+bonus*this.chain+'  •  ×'+f.multiplier);
    this.fever=undefined;this.engine.timing.timeScale=1;this.shock=1;this.danger=0;
    if(a.level<4)this.shatter();
    else {this.chain+=W.endlessStep;this.change('playing');this.save()}
  }
  private shatter(){
    if(this.field.level===4)return;
    this.change('pot_shatter');this.roots.clear();this.particles.length=0;
    const a=this.field;
    for(let i=1;i<a.outline.length;i++){
      const p=a.outline[i-1],q=a.outline[i];
      for(let j=0;j<dist(p,q);j+=42)this.burst(M.Vector.add(p,M.Vector.mult(M.Vector.sub(q,p),j/dist(p,q))),a.color,true);
    }
    audio.playMerge(9,2);
  }
  private advance(){
    const old=this.field;
    this.field=arena(old.level+1,old.skin);
    M.Composite.remove(this.engine.world,old.wall);M.Composite.add(this.engine.world,this.field.wall);
    const dx=this.field.mid-old.mid;
    for(const b of this.bodies.values()){
      M.Body.setPosition(b,this.field.confine({x:b.position.x+dx,y:b.position.y},b.circleRadius!));
      meta(b).origin={...b.position};b.restitution=this.field.level===2?W.woodBounce:W.bounce;
    }
    for(const p of this.particles)p.x+=dx;
    this.aim+=dx;this.save();
  }
  private contain(){
    for(const b of this.bodies.values()){
      const p=this.field.confine(b.position,b.circleRadius!);
      if(dist(b.position,p)>.001){
        const vx=p.x===b.position.x?b.velocity.x:-Math.sign(b.position.x-p.x)*Math.abs(b.velocity.x)*W.rebound;
        const vy=p.y===b.position.y?b.velocity.y:0;
        M.Body.setPosition(b,p);M.Body.setVelocity(b,{x:vx,y:vy});
      }
      if(b.speed>W.speed)M.Body.setSpeed(b,W.speed);
    }
  }
  private simulate(dt:number){
    this.time+=dt;
    const all=[...this.bodies.values()];
    this.engine.gravity.x=wind(this.field,this.time).x;
    this.roots.update(all,dt,this.mods.magnet);
    for(const b of all)if(meta(b).kind==='hybrid')tickHybrid(b,[...this.bodies.values()],this.time,this.field.mid,this);
    M.Engine.update(this.engine,dt);
    settleBlooms(this.engine,dt);
    for(const contact of this.contacts.splice(0)){
      this.resolve(contact);if(!this.canPlay)break;
    }
    this.contain();
    if(!this.canPlay)return;
    const over=this.bodies.size>=W.bodyCap||[...this.bodies.values()].some(b=>this.time-meta(b).spawnTime>W.newborn&&b.position.y-b.circleRadius!<this.field.danger);
    this.danger=over?this.danger+dt:Math.max(0,this.danger-W.recovery*dt);
    if(this.danger>=this.grace){
      this.change('gameover');audio.playGameOver();this.destroy();return;
    }
    if(this.draftDue&&this.time-this.lastDraft>=W.draftCooldown)this.enterDraft();
  }
  tick(delta:number){
    if(this.disposed||this.paused||this.phase==='draft')return;
    const dt=clamp(delta,0,W.dtMax);if(!dt)return;
    this.age+=dt;this.phaseMs+=dt;this.shock=Math.max(0,this.shock-dt/W.shockMs);
    this.particles=this.particles.filter(p=>{
      p.life-=dt/1000;p.x+=p.vx*dt/1000;p.y+=p.vy*dt/1000;p.vy+=dt*.38;return p.life>0;
    });
    const steps=Math.ceil(dt/W.step);
    if(this.phase==='supernova_fever'){
      for(let i=0;i<steps;i++){M.Engine.update(this.engine,dt/steps);this.contain()}
      if(this.fever!.tick(dt))this.finishFever();
    }else if(this.phase==='pot_shatter'){
      if(this.phaseMs>=W.shatter/2&&this.phaseMs-dt<W.shatter/2)this.advance();
      if(this.phaseMs>=W.shatter){
        this.change('playing');this.danger=0;this.draftDue=false;this.enterDraft();
      }
    }else for(let i=0;i<steps&&this.canPlay;i++)this.simulate(dt/steps);
    this.flush();
  }
  private consume(type:PowerUpType){
    if(this.stock[type])this.stock[type]--;else this.coins-=W.refill;
    this.power=null;this.swap=undefined;this.dirty=true;audio.playPowerUp(type);this.flush();
    this.onUse?.(type);
  }
  activate(type:PowerUpType){
    if(!this.canPlay||(!this.stock[type]&&this.coins<W.refill))return;
    this.swap=undefined;
    if(type==='rain'){
      const targets=[...this.bodies.values()].filter(b=>meta(b).kind==='bloom'&&meta(b).stage<=2)
        .sort((a,b)=>meta(a).stage-meta(b).stage).slice(0,W.rainCap);
      if(!targets.length){this.say('Rain needs seeds, sprouts or buds');return}
      for(const b of targets){this.burst(b.position,'#76cafd');this.remove(b)}
      this.consume(type);return;
    }
    this.power=this.power===type?null:type;
    this.say(!this.power?'Cancelled':type==='bee'?'Tap two blooms to swap':'Tap a bloom up to Marigold');
    this.dirty=true;this.flush();
  }
  target(p:Point){
    if(!this.canPlay||!this.power)return;
    const b=[...this.bodies.values()].find(t=>meta(t).kind==='bloom'&&dist(t.position,p)<t.circleRadius!+4);
    if(!b)return;
    if(this.power==='sunshine'){
      if(meta(b).stage>4){this.say('Choose tier 1–5');return}
      this.remove(b);this.grow(meta(b).stage+1,b.position);this.consume('sunshine');
    }else if(this.power==='bee'){
      if(!this.swap||this.swap===b){this.swap=b;this.say('Choose the second bloom');return}
      const a=this.swap,pos={...a.position};
      this.roots.remove(a);this.roots.remove(b);
      M.Body.setPosition(a,this.field.confine(b.position,a.circleRadius!));
      M.Body.setPosition(b,this.field.confine(pos,b.circleRadius!));this.consume('bee');
    }
  }
  destroy(){
    if(this.disposed)return;
    if(this.score>0||this.phase==='gameover')this.save();
    this.disposed=true;this.roots.clear();this.contacts.length=0;this.fever=undefined;
    this.core=[];this.bodies.clear();this.particles.length=0;this.swap=undefined;this.mods=fresh();this.hand=[];
    M.Events.off(this.engine,'collisionStart',this.listener);M.Composite.clear(this.engine.world,false);M.Engine.clear(this.engine);
  }
  // The bindings themselves live only inside the DEV branch in WildGarden.
  declare static debug:(run:WildRun,key:string)=>void;
  static {
    if(import.meta.env.DEV){
      WildRun.debug=(run,key)=>{
        if(!run.canPlay)return;
        if(key==='d')run.enterDraft();
        if(key==='p')run.shatter();
        if(key==='f')run.beginFever();
        if(key==='v'){
          run.lastMutation=-Infinity;
          const x=run.field.mid;
          run.spawn(3,{x,y:310});const b=run.spawn(4,{x,y:209});M.Body.setVelocity(b,{x:0,y:15});
        }
        run.flush();
      };
    }
  }

}
