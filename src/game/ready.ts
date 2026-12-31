const gentle=typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):null;
export function readiness(c:CanvasRenderingContext2D,x:number,y:number,r:number,elapsed:number,duration:number,blocked:number){
 const ready=elapsed>=duration;
 if(ready && (elapsed>=duration+165||gentle?.matches))return;
 c.save();
 const pulse=ready?(elapsed-duration)/165:0;
 c.lineCap='round';c.lineWidth=blocked<120?5:3;
 c.strokeStyle=blocked<120?'#f29248':'#218467';
 c.globalAlpha=1-pulse;
 c.beginPath();c.arc(x,y,r+4+6*pulse,-Math.PI/2,2*Math.PI*Math.min(1,Math.max(0,elapsed/duration))-Math.PI/2);
 c.stroke();c.restore();
}
