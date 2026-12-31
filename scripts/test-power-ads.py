"""Exercise the neutral website ZIP offline in an isolated headless test profile."""
from pathlib import Path
import re, sys
from zipfile import ZipFile
from playwright.sync_api import sync_playwright

z = ZipFile('bloomies-itch.zip')
assert z.read('audio/bgm.mp3') == Path('playgama/audio/bgm.mp3').read_bytes()
base = 'https://bloomies.mustacreations.workers.dev/'
def serve(route):
    url = route.request.url
    if not url.startswith(base):
        return route.abort()
    name = url[len(base):] or 'index.html'
    if name not in z.namelist():
        return route.abort()
    kind = {'js':'text/javascript','html':'text/html','css':'text/css','mp3':'audio/mpeg','woff2':'font/woff2'}
    data=z.read(name)
    if name=='config.js':
        data=data.replace(b"const h5Client = ''",b"const h5Client = 'ca-pub-0000000000000000'")
    route.fulfill(body=data,content_type=kind.get(name.split('.')[-1],'application/octet-stream'))

with sync_playwright() as p:
    browser = p.chromium.launch(channel='chrome',headless=True)
    for w,h,touch in [(844,390,True),(390,844,True),(1366,768,False)]:
        if len(sys.argv)>1 and w!=int(sys.argv[1]):continue
        page=browser.new_page(viewport={'width':w,'height':h},has_touch=touch,is_mobile=touch)
        page.set_default_timeout(6000)
        page.route('**/*',serve)
        page.add_init_script("""
          window.tracks=[];
          const start=AudioBufferSourceNode.prototype.start;
          AudioBufferSourceNode.prototype.start=function(...args){
            if(this.loop) tracks.push(this);
            return start.apply(this,args);
          };
        """)
        def button(name):
            return page.get_by_role('button',name=re.compile(name,re.I)).filter(visible=True).first
        def click(name):
            b=button(name)
            b.tap() if touch else b.click()
        for mode in ['Play Classic','Daily Garden','Wild Garden']:
            page.goto(base,wait_until='domcontentloaded')
            click(mode)
            page.wait_for_timeout(420)
            canvas=page.locator('canvas[aria-label]:visible').first
            def tap(x,y):
                b=canvas.bounding_box()
                (page.touchscreen.tap if touch else page.mouse.click)(b['x']+x*b['width'],b['y']+y*b['height'])
            promo=page.get_by_role('dialog',name='Musta Creations promotion')
            click('^Rain')
            assert not promo.count()
            tap(.28,.48)
            page.wait_for_timeout(1250)
            tap(.72,.48)
            page.wait_for_timeout(1350)
            click('^Bee')
            page.screenshot(path=f'../aim-{mode}-{w}.png')
            assert not promo.count()
            def center(side):
                return canvas.evaluate('''(el,side)=>{
                    const w=el.width,h=el.height,data=el.getContext('2d').getImageData(0,0,w,h).data
                    let X=0,Y=0,N=0
                    for(let y=Math.ceil(h*.68);y<h*.956;y++)for(let x=Math.ceil(w*(side ? .51 : .08));x<w*(side ? .92 : .49);x++){
                        let i=(y*w+x)*4
                        if(data[i+3]>210&&Math.min(...data.slice(i,i+3))<195){X+=x;Y+=y;N++}
                    }
                    if(!N)throw Error('no flower')
                    return [X/N/w,Y/N/h]
                }''',side)
            def target(x):
                if mode!='Wild Garden':
                    tap(*center(int(x>.5)))
                    return
                # Locate the blue Bee or gold Sunshine target ring on the actual canvas.
                spot=canvas.evaluate('''(el,right)=>{
                    const w=el.width,h=el.height,data=el.getContext('2d').getImageData(0,0,w,h).data
                    let X=0,Y=0,N=0
                    for(let y=Math.ceil(h*.7);y<h;y++)for(let x=right?w/2:0;x<(right?w:w/2);x++){
                        const i=(y*w+x)*4,r=data[i],g=data[i+1],b=data[i+2]
                        if((r===120&&g===196&&b===239)||(r>240&&Math.abs(g-197)<12&&Math.abs(b-49)<14)){X+=x;Y+=y;N++}
                    }
                    if(!N)throw Error('missing Wild target highlight')
                    return [X/N/w,Y/N/h]
                }''',x>.5)
                tap(*spot)
            target(.28)
            assert not promo.count()
            target(.72)
            promo.wait_for(timeout=1300)
            assert page.evaluate('tracks.length>0 && tracks.every(t=>t.context.state!=="running")')
            page.screenshot(path=f'../power-{mode}-{w}.png')
            if mode=='Play Classic':
                promo.wait_for(state='hidden',timeout=4200)
            else: click('Back to game')
            page.wait_for_timeout(450)
            assert page.evaluate('tracks.some(t=>t.context.state==="running")')
            # Opt into the simulated provider and exercise no fill, a thrown error or a stall.
            page.evaluate('''() => {
              window.adsbygoogle[0].onReady();
              window.adBreak = p => {
                if(innerWidth===390) throw Error('no inventory');
                if(innerWidth!==844) p.adBreakDone();
              };
            }''')
            click('^Sunshine')
            page.wait_for_timeout(450)
            page.screenshot(path=f'../sun-{mode}-{w}.png')
            assert not promo.count()
            target(.28)
            promo.wait_for(timeout=3400)
            click('Back to game')
            page.wait_for_timeout(420)
            page.evaluate('''window.placements=[]; window.adsbygoogle[0].onReady();
              window.adBreak=p=>{placements.push(p.name);p.beforeAd();window.endPaid=()=>{p.afterAd();p.adBreakDone()}};void 0''')
            click('^Rain')
            assert page.evaluate("placements.join()==='power-rain'"),mode
            assert not promo.count()
            assert page.evaluate('tracks.length>0 && tracks.every(t=>t.context.state!=="running")')
            page.evaluate('endPaid()')
            page.wait_for_timeout(350)
            assert not promo.count()
            assert page.evaluate('tracks.some(t=>t.context.state==="running")')
            print(w,mode,'Bee, Sunshine, paid Rain and resume passed',flush=True)
        page.close()
    browser.close()
