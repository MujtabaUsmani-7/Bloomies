import {drawFlower} from '../game/renderer';
type Point={x:number;y:number};
const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
export function gardenPulse(node:Element|null){
 if(!node)return;
 if(reduced()){node.animate([{opacity:.68},{opacity:1}],180);return}
 node.animate([{transform:'scale(1)'},{transform:'scale(1.08)',boxShadow:'0 0 16px #74dfa7'},{transform:'scale(1)'}],290);
 node.querySelector('svg')?.animate([{transform:'rotate(-14deg)'},{transform:'rotate(18deg)'},{transform:'rotate(0)'}],290);
}
function center(node:Element):Point{
 const r=node.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};
}
export function flight(stage:number|null,source:string|Point,target:string,danger:boolean){
 const end=document.querySelector(target);
 const start=typeof source==='string'?document.querySelector(source):source;
 if(!start||!end)return ()=>{};
 if(reduced()||danger){gardenPulse(end);return ()=>{}}
 const a=start instanceof Element?center(start):start,b=center(end);
 const token=document.createElement('div');
 token.className='garden-flight';
 token.setAttribute('aria-hidden','true');
 if(stage===null){
  const icon=document.querySelector('.play-dock-btn svg');
  if(icon)token.append(icon.cloneNode(true));
 }else if(stage<0)token.textContent='✦';
 else{
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=96;token.append(canvas);
  drawFlower(canvas.getContext('2d')!,stage,48,48,38,0,1,1,1200,false);
 }
 document.body.append(token);
 const duration=stage===-1?390:stage===null?610:790;
 const delay=stage===-1?0:180;
 const nodes=[token];
 const effects:Animation[]=[];
 for(let j=0;j<4;j++){
  const node=j?document.createElement('div'):token;
  if(j){node.className='garden-flight fleck';node.textContent='✦';node.ariaHidden='true';nodes.push(node);document.body.append(node)}
  effects.push(node.animate(Array.from({length:19},(_,k)=>{
   const t=k/18,arc=Math.sin(Math.PI*t);
   const x=a.x+(b.x-a.x)*t+arc*(j*4-10);
   const y=a.y+(b.y-a.y)*t-arc*Math.min(92,Math.min(a.y,b.y)*.5);
   return {transform:'translate('+x+'px,'+y+'px) scale('+(1-t*.35)+')',opacity:j?arc*.92:.96};
  }),{duration,delay:delay+j*40,easing:'ease-in-out',fill:'backwards'}))
 }
 const clear=()=>{effects.forEach(e=>e.cancel());nodes.forEach(n=>n.remove());window.removeEventListener('resize',clear)};
 window.addEventListener('resize',clear);
 effects[0].onfinish=()=>{token.remove();gardenPulse(end)};
 effects[3].onfinish=clear;
 return clear;
}
