import type { PotSkinId } from './types';

type Point = {x:number;y:number};
type Context = CanvasRenderingContext2D;

// Follow the actual wall segments, including the narrow neck of the glass jar.
export function paintInlay(c:Context, id:PotSkinId, path:Point[]) {
  c.save();
  c.lineCap='round';
  const glass=id==='glass', gold=id==='golden', sage=id==='rooftop';
  c.strokeStyle=glass?'#ffffffdf':gold?'#fff5bb':sage?'#dcf9da':'#ffdab5';
  c.fillStyle=c.strokeStyle;
  c.lineWidth=2;
  for(let i=1;i<path.length;i++){
    const a=path[i-1],b=path[i],dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy);
    c.save();
    c.translate(a.x,a.y);
    c.rotate(Math.atan2(dy,dx));
    const n=Math.floor(len/(glass?65:gold?47:41));
    for(let k=0;k<n;k++){
      c.save();
      c.translate((k+.5)*len/n,0);
      c.beginPath();
      if(id==='orchid'){
        c.fillStyle='#ffedab';
        c.moveTo(-10,0);c.lineTo(-2,-2);c.lineTo(0,-6);c.lineTo(2,-2);
        c.lineTo(10,0);c.lineTo(2,2);c.lineTo(0,6);c.lineTo(-2,2);c.fill();
      }else if(id==='lagoon'){
        c.fillStyle='#e2ffff';
        c.arc(-4,1,4,0,2*Math.PI);c.fill();
        c.beginPath();c.arc(5,-2,2,0,2*Math.PI);c.fill();
      }else if(glass){
        if(k%2===0){
          c.arc(-5,0,3.8,0,Math.PI*2);c.stroke();
          c.beginPath();c.arc(5,-2,2,0,Math.PI*2);c.fill();
        }else{
          c.moveTo(-14,-2);c.lineTo(11,-2);c.stroke();
        }
      }else if(gold){
        for(let j=-1;j<=1;j++){
          c.beginPath();c.ellipse(6*j,0,2.4,6,j*.75,0,Math.PI*2);c.fill();
        }
        c.beginPath();c.arc(18,0,1.7,0,Math.PI*2);c.fill();
      }else if(sage){
        c.moveTo(-17,0);c.lineTo(17,0);c.stroke();
        for(const j of [-1,1]){
          c.beginPath();c.ellipse(5*j,3*j,5.5,2.2,-.44*j,0,Math.PI*2);c.fill();
        }
      }else{
        c.moveTo(-9,0);c.lineTo(0,-5);c.lineTo(9,0);c.lineTo(0,5);c.closePath();c.stroke();
        for(const j of [-1,1]){
          c.beginPath();c.arc(15*j,0,1.6,0,Math.PI*2);c.fill();
        }
      }
      c.restore();
    }
    c.restore();
  }
  c.restore();
}
