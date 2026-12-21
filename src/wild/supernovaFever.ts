import { W, clamp, dist, type Point } from './wildConfig';
import { drawFlower } from '../game/renderer';

interface Target extends Point { orb:boolean;vx:number;vy:number;r:number }
const core={x:210,y:305};
export function segmentHit(a:Point,b:Point,p:Point,r:number){
  const dx=b.x-a.x,dy=b.y-a.y;
  const t=clamp(((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy||1),0,1);
  return dist(p,{x:a.x+t*dx,y:a.y+t*dy})<=r;
}
export class Fever {
  elapsed=0; tier=0; orbs=0; stop=0;
  targets:Target[]=[];
  private waveAt=0;
  private trail:(Point&{at:number;start:boolean})[]=[];
  private labels:(Point&{at:number;text:string})[]=[];
  get multiplier(){return W.multipliers[this.tier]}
  private hit(p:Point,text:string){
    this.stop=W.hitStop;this.labels.push({...p,at:this.elapsed,text});
  }
  slice(a:Point,b:Point,start=false){
    this.trail.push({...b,at:this.elapsed,start});
    if(this.trail.length>W.trailCap)this.trail.shift();
    this.targets=this.targets.filter(t=>{
      if(!segmentHit(a,b,t,t.r+4))return true;
      if(t.orb){this.orbs++;this.tier=Math.min(W.multipliers.length-1,this.tier+1)}
      this.hit(t,t.orb?'+'+W.orbPoints:'Blocked!');return false;
    });
  }
  tick(dt:number){
    this.elapsed+=dt;
    this.trail=this.trail.filter(p=>this.elapsed-p.at<W.trailMs);
    this.labels=this.labels.filter(p=>this.elapsed-p.at<550);
    if(this.elapsed>=W.fever)return true;
    this.stop=Math.max(0,this.stop-dt);
    if(this.stop>0)return false;
    if(this.elapsed>=this.waveAt&&this.targets.length<=W.feverCap-2){
      this.waveAt+=W.wave;
      const side=Math.random()<.5?-1:1, x=core.x+side*185,y=105+Math.random()*390;
      const k=W.pestSpeed/dist({x,y},core);
      this.targets.push({x,y,vx:(core.x-x)*k,vy:(core.y-y)*k,r:16,orb:false},
        {x:100+Math.random()*220,y:545,vx:(Math.random()-.5)*95,vy:-395-Math.random()*110,r:19,orb:true});
    }
    this.targets=this.targets.filter(t=>{
      t.x+=t.vx*dt/1000;t.y+=t.vy*dt/1000;
      if(t.orb){
        t.vy+=W.orbGravity*dt/1000;
        if(t.x<20||t.x>400)t.vx*=-1;
        return t.y<567;
      }
      if(dist(t,core)>46)return true;
      this.tier=Math.max(0,this.tier-1);this.hit(t,'Core hit!');return false;
    });
    return false;
  }
  draw(c:CanvasRenderingContext2D,reduced:boolean){
    c.save();
    const time=this.elapsed;
    if(this.stop&&!reduced)c.translate(Math.sin(time)*3,Math.cos(time)*2);
    const g=c.createRadialGradient(210,305,20,210,305,300);
    g.addColorStop(0,'#ffce54');g.addColorStop(.45,'#462956');g.addColorStop(1,'#121330');
    c.globalAlpha=Math.min(.94,.25+time/400);c.fillStyle=g;c.fillRect(-5,-5,430,610);c.globalAlpha=1;
    if(this.stop&&!reduced){c.fillStyle='#ffffff22';c.fillRect(0,0,420,600)}
    drawFlower(c,10,210,305,47+3*Math.sin(time/130),0,1,1,time);
    c.textAlign='center';
    const dot=(x:number,y:number,r:number,color:string)=>{c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,7);c.fill()};
    for(const t of this.targets){
      dot(t.x,t.y,t.r+2,t.orb?'#fff1ac':'#fa87ce');dot(t.x,t.y,t.r,t.orb?'#ffbb22':'#211831');
      if(t.orb){c.fillStyle='white';c.font='bold 24px sans-serif';c.fillText('✦',t.x,t.y+8)}
      else for(const s of [-1,1]){dot(t.x+s*9,t.y-14,6,'#cb96ee');dot(t.x+s*5,t.y,3,'#ff966d')}
    }
    c.strokeStyle='#fff3ad';c.lineWidth=5;c.lineCap='round';c.beginPath();
    this.trail.forEach((p,i)=>i&&!p.start?c.lineTo(p.x,p.y):c.moveTo(p.x,p.y));c.stroke();
    c.fillStyle='white';c.font='bold 18px sans-serif';
    for(const p of this.labels)c.fillText(p.text,clamp(p.x,46,374),p.y-15-(time-p.at)*.06);
    c.fillStyle='#121330db';c.fillRect(0,568,420,32);
    c.fillStyle='white';
    c.fillText('GOLDEN SUPERNOVA FEVER',210,32);
    c.font='bold 29px sans-serif';c.fillStyle='#ffdf7a';
    c.fillText(((W.fever-time)/1000).toFixed(1)+'s    ×'+this.multiplier+'    '+this.orbs+' orbs',210,68);
    c.font='bold 16px sans-serif';c.fillStyle='#fff';c.fillText('Swipe or tap • Collect gold and stop pests',210,592);
    c.restore();
  }
}
