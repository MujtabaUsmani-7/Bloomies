import {readiness} from '../game/ready';
import { paintInlay } from '../game/pottery';
import { roundedPath } from '../game/roundedPath';
import { drawFlower } from '../game/renderer';
import { wind } from './arenas';
import { meta, type Meta } from './vinesAndHybrids';
import { dropTraits } from './modifiers';
import type { WildRun } from './run';
import { W, clamp } from './wildConfig';

type Context=CanvasRenderingContext2D;
function oval(c:Context,x:number,y:number,r:number,color:string|CanvasGradient,h=r,angle=0){
  c.beginPath();c.ellipse(x,y,r,h,angle,0,Math.PI*2);c.fillStyle=color;c.fill();
}
function flower(c:Context,x:number,y:number,r:number,stage:number,angle:number,time:number,
  traits:{meteor?:boolean;curse?:boolean},hybrid?:Meta){
  c.save();c.translate(x,y);
  if(traits.meteor){
    for(let i=-1;i<=1;i++)oval(c,i*r*.42,-r,r*.26,'#be572c99',r*(i?1.5:2));
    oval(c,0,0,r+3,'#6b311d');
  }
  if(hybrid){
    const bomb=hybrid.hybridType==='Thorn Bomb',fan=hybrid.hybridType==='Spinner Fan';
    c.save();c.rotate(angle+(fan?time/130:0));
    if(bomb)oval(c,0,0,r+5+4*Math.sin(time/65),time-hybrid.spawnTime>W.arm?'#ff537c99':'#ff996644');
    for(let i=0;i<8;i++){
      c.rotate(Math.PI/4);
      oval(c,0,-18,bomb?3:9,bomb?'#68204c':fan?'#138b99':'#33906b',13,fan?.45:0);
      if(fan)oval(c,0,-18,5,'#88f7df',10,.45);
    }
    c.restore();
    const face=c.createRadialGradient(-5,-9,1,0,0,22);
    face.addColorStop(0,bomb?'#ef6896':'#ffaaa1');
    face.addColorStop(1,bomb?'#93255c':'#f14d57');
    oval(c,0,0,fan?12:22,fan?'#ffcc5c':face);
    if(fan){
      for(const x of [-4,4])oval(c,x,-2,1.6,'#41203e');
      c.strokeStyle='#41203e';c.lineWidth=1.6;c.beginPath();c.arc(0,1,3,.35,Math.PI-.35);c.stroke();
    }
    if(!fan){
      oval(c,0,7,16,'#582242',bomb?3:6+4*Math.sin(time/190));
      for(const d of [-1,1]){oval(c,d*8,-7,5,'white');oval(c,d*8,-6,3,'#361c39');oval(c,d*8-1,-7,1,'white');oval(c,d*16,0,3,'#ffacac',2)}
    }
  }else if(traits.curse){
    c.save();c.rotate(angle);
    for(let i=0;i<8;i++){c.rotate(Math.PI/4);oval(c,0,-r*.53,r*.49,'#41203e')}
    c.restore();
    oval(c,0,0,r*.6,'#833b72');oval(c,0,0,r*.43,'#29152f');
    for(const d of [-1,1])oval(c,d*r*.19,0,r*.1,'#fbcdeb',r*.17,d*.4);
  }else{
    drawFlower(c,stage,0,0,r,angle,1,1,time);
    if(traits.meteor){oval(c,0,0,r,'#672a1377');oval(c,-r*.4,-r*.47,r*.3,'#ffc982',r*.13,-.5)}
  }
  c.restore();
}
export function render(c:Context,g:WildRun,reduced:boolean){
  const a=g.field,t=reduced?0:g.time,weather=wind(a,g.time);
  const sky=c.createLinearGradient(0,0,0,600);
  sky.addColorStop(0,a.level===4?'#98d5de':'#b9e6dc');sky.addColorStop(.52,'#fff1c5');sky.addColorStop(1,'#98bd82');
  c.fillStyle=sky;c.fillRect(0,0,420,600);
  oval(c,345,86,51,'#fffbe4aa');
  for(let i=0;i<6;i++){
    oval(c,i*94-30,480,134,i%2?'#86bd93':'#aad49e',165+45*Math.sin(i));
    if(a.level===3){c.save();c.transform(1,0,-.32,1,0,0);c.fillStyle='#fff9c355';c.fillRect(i*131,0,50,600);c.restore()}
  }
  for(let i=0;i<28;i++)oval(c,(i*83)%420,60+(i*119)%512+5*Math.sin(i+t/800),2+i%4,'#fffef4bb');
  c.save();
  const f=clamp(g.phaseMs/(W.shatter/2),0,1);
  const zoom=g.phase==='pot_shatter'&&!reduced&&f<1?a.zoom+(W.widths[a.level]-a.zoom)*f*f*(3-2*f):a.zoom;
  c.translate(210,590);c.scale(1/zoom,1/zoom);c.translate(-a.mid,-590);
  const path=()=>{
    c.beginPath();for(const p of a.outline)c.lineTo(p.x,p.y);
  };
  const glass=a.level===1&&a.skin==='glass';
  c.lineCap='round';c.lineJoin='round';
  path();c.fillStyle=glass?'#e5ffff88':'#fff5ddda';c.fill();
  if(a.level===2){
    c.save();c.clip();c.fillStyle='#99572918';
    for(let i=0;i<10;i++)c.fillRect(0,a.rim+i*52,a.width,3);
    c.restore();
  }
  if(a.level===4)for(let x=42;x<a.width-36;x+=7)oval(c,x,a.floor-6,4,'#94c159',11+x%8,Math.sin(x)*.4);
  path();c.strokeStyle='#59344b44';c.lineWidth=26;c.stroke();
  c.strokeStyle=a.color;c.lineWidth=22;c.stroke();
  c.strokeStyle=glass?'#eaffff77':'#ffffff33';c.lineWidth=13;c.stroke();
  if(!g.mods.pinball)paintInlay(c,a.level===1?a.skin:a.level===2?'terracotta':a.level===3?'glass':'rooftop',a.outline);
  path();
  if(g.mods.pinball){c.strokeStyle='#ffef66';c.shadowColor='#ff9b00';c.shadowBlur=12;c.setLineDash([38,14]);c.stroke();c.setLineDash([]);c.shadowBlur=0}
  for(const x of [a.outline[0].x,a.outline.at(-1)!.x]){
    oval(c,x,a.rim,16,a.color,10);oval(c,x-3,a.rim-4,9,'#ffffff88',3);
  }
  const span=a.limit(a.rim,0);
  c.beginPath();c.moveTo(a.mid-span,a.danger);c.lineTo(a.mid+span,a.danger);
  c.lineWidth=3;c.strokeStyle=g.danger?'#c62250':'#a8565988';c.setLineDash([6,8]);c.stroke();c.setLineDash([]);
  if(g.danger){c.fillStyle='#cd3056';c.fillRect(a.mid-span,a.danger-6,span*2*g.danger/g.grace,6)}
  for(const [u,v] of g.roots.links.values()){
    const p=u.position,q=v.position;
    c.beginPath();c.moveTo(p.x,p.y);c.quadraticCurveTo((p.x+q.x)/2+12*Math.cos(t/280),(p.y+q.y)/2+13*Math.sin(t/330),q.x,q.y);
    c.strokeStyle='#23835b';c.lineWidth=7;c.stroke();c.strokeStyle='#caff75';c.lineWidth=3;c.stroke();
  }
  // Draw the aiming dots behind blooms, never across their faces.
  if(g.canPlay&&!g.power){
    const r=g.radius(g.current),x=a.aim(g.aim,r);
    for(let y=W.spawnY+r+8;y<a.floor;y+=17)oval(c,x,y,2,'#4d456a55');
  }
  for(const b of g.bodies.values()){
    if(g.core.includes(b))continue;
    const {x,y}=b.position,m=meta(b),r=b.circleRadius!;
    if(g.swap===b||g.mods.sap){oval(c,x,y,r+3,g.swap===b?'#56b3ff':'#ffaf30aa')}
    if(m.kind==='bloom' && g.swap!==b && (g.power==='bee'||(g.power==='sunshine'&&m.stage<=4))){
      oval(c,x,y,r+3,g.power==='bee'?'#78c4ef':'#ffc531');
    }
    flower(c,x,y,r,m.stage,b.angle,t,{meteor:m.meteor,curse:m.kind==='curse'},m.kind==='hybrid'?m:undefined);
  }
  if(g.canPlay&&!g.power){
    const r=g.radius(g.current),x=a.aim(g.aim,r);
    readiness(c,x,W.spawnY,r,g.time-g.lastDrop,W.dropMs,g.time-g.blockedAt);
    c.globalAlpha=clamp((g.time-g.lastDrop)/W.dropMs,.18,1);
    flower(c,x,W.spawnY,r,g.current,0,t,dropTraits(g.drops+1,g.mods));c.globalAlpha=1;
  }
  if(weather.warning||weather.x)for(let i=0;i<16;i++)
    oval(c,210+weather.dir*((t*.18+i*73)%480-240),130+i*27,10,'#659c49',4,Math.sin(i+t/310));
  for(const p of g.particles){
    c.globalAlpha=Math.min(1,p.life*3);
    if(p.shard){c.save();c.translate(p.x,p.y);c.rotate(p.life*7);c.fillStyle=p.color;c.beginPath();c.moveTo(-10,-7);c.lineTo(11,-8);c.lineTo(3,17);c.fill();c.restore()}
    else oval(c,p.x,p.y,6,p.color,3,p.life*5);
  }
  c.restore();
  if(g.shock){
    c.save();c.globalAlpha=g.shock;c.fillStyle='#211935';c.fillRect(0,0,420,600);
    oval(c,210,305,reduced?270:500*(1-g.shock),'#ffda7244');c.lineWidth=15;c.strokeStyle='#fff5ad';c.stroke();c.restore();
  }
  if(a.level>1&&g.phase==='playing'){
    c.fillStyle='#32574d';c.textAlign='center';c.font='bold 20px sans-serif';
    c.fillText(a.name,210,38);
    c.font='bold 15px sans-serif';
    c.fillText(a.level===4?'Endless garden  ·  ×'+g.chain+' score':'Match two Golden Lotuses to expand',210,62);
  }
  const message=g.age<g.toastUntil?g.toast:weather.warning?(weather.dir>0?'Wind coming  →':'←  Wind coming'):
    g.phase==='pot_shatter'?'Growing into a bigger garden!':!g.drops&&g.canPlay?'Aim and release to drop':
    g.drops===1&&g.matches===0&&!g.record.best?'Drop its twin in the same spot':'';
  if(message){c.fillStyle='#342744e0';c.beginPath();roundedPath(c, 44,144,332,39,19);c.fill();c.textAlign='center';c.fillStyle='white';c.font='bold 17px sans-serif';c.fillText(message,210,169,313)}
  g.fever?.draw(c,reduced);
}
