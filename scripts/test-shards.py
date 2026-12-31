"""Check every sampled transition frame against the pot bounds using the production renderer."""
from subprocess import check_output
from playwright.sync_api import sync_playwright

source = check_output(['node','-e',"""
process.stdout.write(require('esbuild').buildSync({entryPoints:['src/beyond/wipes.ts'],
 bundle:true,write:false,format:'iife',globalName:'wipes'}).outputFiles[0].text)
"""],encoding='utf8')
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel='chrome')
    for w,h,x,y,size,dpr in [(1280,780,194,77,482,1),(390,844,6,196,378,3),(844,390,228,22,245,2)]:
        page=browser.new_page(viewport=dict(width=w,height=h),device_scale_factor=dpr)
        page.set_content('<style>canvas{position:fixed;inset:0;width:100%;height:100%}</style><canvas id="pot"></canvas><canvas id="overlay"></canvas>')
        page.add_script_tag(content=source)
        summary=page.evaluate("""([x,y,size])=>{
          const pot=document.querySelector('#pot'), overlay=document.querySelector('#overlay');
          pot.width=420;pot.height=600;
          Object.assign(pot.style,{left:x+'px',top:y+'px',width:size+'px',height:size*600/420+'px'});
          const field=pot.getBoundingClientRect();
          const stamp=pot.getContext('2d');
          stamp.fillStyle='#ff99aa';stamp.fillRect(0,0,pot.width,pot.height);
          const ctx=overlay.getContext('2d',{willReadFrequently:true});
          const draw=wipes.createWipe(overlay,pot,'four',false);
          let max=0, frames=0;
          for(let i=0;i<=40;i++){
            draw(i/40);
            const {a:scale}=ctx.getTransform(), {width:W,height:H}=overlay;
            const pixels=new Uint32Array(ctx.getImageData(0,0,W,H).data.buffer);
            const bg=pixels[0];
            let minX=W,maxX=0,minY=H,maxY=0;
            for(let j=0;j<pixels.length;j++){
              if(pixels[j]===bg)continue;
              const y=Math.floor(j/W), x=j-y*W;
              minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);
            }
            if(minX>maxX)continue;
            frames++;
            const dist=Math.max(0,field.left-minX/scale,maxX/scale-field.right,
                field.top+field.height*123/600-minY/scale,maxY/scale-field.bottom);
            const limit=i<20?0:Math.min(16,size*.038);
            if(dist>limit+1.05)throw Error('frame '+i+' escaped pot '+dist+'px');
            max=Math.max(max,dist);
          }
          if(!max || frames<30)throw Error('missing shards');
          return {frames,maxSpillPx:Math.round(max*10)/10};
        }""",[x,y,size])
        print(w,h,summary,flush=True)
        page.close()
    browser.close()
