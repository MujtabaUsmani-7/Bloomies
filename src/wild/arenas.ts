import Matter from 'matter-js';
import { POT_SKINS } from '../game/flowers';
import type { PotSkinId } from '../game/types';
import { W, clamp, type Point } from './wildConfig';

type Profile = [y:number,halfWidth:number][];
export function arena(level:number,skin:PotSkinId) {
  const zoom=W.widths[level-1];
  const width=420*zoom, mid=width/2, edge=mid-18, floor=W.floor;
  const rim=level===1 && skin==='rooftop'?W.shallowRim:W.rim[level-1];
  const pot=POT_SKINS.find(s=>s.id===skin)??POT_SKINS[0];
  const name=[pot.name,'Wooden Windowsill','Greenhouse Table','Backyard Garden Bed'][level-1];
  const color=[pot.potColor,'#b87953','#62ab94','#72934e'][level-1];
  const profile:Profile=level!==1?[[rim,edge],[floor,edge-12]]:
    skin==='glass'?[[rim,103],[187,103],[204,109],[228,145],[252,176],[279,190],[310,edge],[550,edge],[floor,167]]:
    skin==='golden'?[[rim,edge],[196,169],[280,119],[322,115],[416,181],[482,edge],[floor,162]]:
    skin==='rooftop'?[[rim,edge],[floor,edge-5]]:[[rim,edge],[floor,144]];
  // The guide above the visible lip keeps incoming and rebounding blooms in the mouth.
  const guide:Profile=[[0,profile[0][1]],...profile];
  const left=profile.map(([y,r])=>({x:mid-r,y})),right=profile.map(([y,r])=>({x:mid+r,y}));
  const outline=[...left,...right.reverse()];
  const segments=[{x:left[0].x,y:0},...outline,{x:mid+profile[0][1],y:0}];
  const parts=segments.slice(1).map((end,i)=>{
    const start=segments[i], dx=end.x-start.x, dy=end.y-start.y, len=Math.hypot(dx,dy);
    const body=Matter.Bodies.rectangle((start.x+end.x)/2-dy/len*W.wall/2,
      (start.y+end.y)/2+dx/len*W.wall/2,len+W.overlap,W.wall,
      {angle:Math.atan2(dy,dx),chamfer:{radius:3},isStatic:true,plugin:{kind:'wall'}});
    return body;
  });
  const wall=Matter.Body.create({isStatic:true,friction:W.wallFriction,parts,label:'arena',plugin:{kind:'wall'}});
  // Intersect the circle with each sloping wall's inward offset, including vertices.
  function limit(y:number,r:number) {
    let span=edge-r;
    for(let i=1;i<guide.length;i++){
      const [y0,w0]=guide[i-1], [y1,w1]=guide[i];
      if(y+r<y0 || y-r>y1)continue;
      const slope=(w1-w0)/(y1-y0);
      const dy=clamp(-slope*r/Math.hypot(1,slope),y0-y,y1-y);
      span=Math.min(span,w0+slope*(y+dy-y0)-Math.sqrt(Math.max(0,r*r-dy*dy)));
    }
    return Math.max(0,span);
  }
  function confine(p:Point,r:number){
    const y=clamp(p.y,r,floor-r),span=limit(y,r);
    return {x:clamp(p.x,mid-span,mid+span),y};
  }
  function aim(x:number,r:number){
    const span=Math.min(limit(W.spawnY,r+W.spawnPadding),limit(rim,r+W.spawnPadding));
    return clamp(x,mid-span,mid+span);
  }
  return {level,skin,zoom,width,mid,floor,rim,danger:rim-W.dangerOffset,name,color,outline,wall,limit,confine,aim};
}
export type Arena=ReturnType<typeof arena>;
export function wind(a:Arena,ms:number){
  if(a.level!==1||a.skin!=='rooftop')return {warning:false,x:0,dir:1};
  const dir=Math.floor(ms/W.windCycle)%2?-1:1;
  const t=ms%W.windCycle-(W.windCycle-W.windDuration);
  return {warning:t>=-W.windWarning&&t<0,dir,x:t>0?dir*W.windStrength*Math.sin(Math.PI*t/W.windDuration):0};
}
