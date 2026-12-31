"""Run after npm run build:all with Python Playwright and Chrome installed.
Serve the ZIP in memory. No ad traffic or writes to real platform storage.
"""
import re
from zipfile import ZipFile
from playwright.sync_api import sync_playwright

mock = """
const query=new URLSearchParams(location.search), listeners={};
window.calls=[];
const realNow=performance.now.bind(performance);
window.advance=0;
performance.now=()=>realNow()+window.advance;
window.emit=(e,v)=>listeners[e]?.(v);
const on=(e,f)=>listeners[e]=f, hang=()=>new Promise(()=>{});
function show(kind,key){
  calls.push(key);
  const event=kind+'_state_changed';
  if(window.stall)return;
  if(window.failAd){emit(event,'failed');return}
  emit(event,'opened');
  setTimeout(()=>{
    if(kind==='rewarded'&&!window.skip)emit(event,'rewarded');
    if(!window.holdEndCard)emit(event,'closed');
  },80);
}
window.bridge={
 initialize:query.has('init')?hang:async()=>{},
 setGameLoadingProgress(){},
 device:{type:navigator.maxTouchPoints?'mobile':'desktop'},
 platform:{on,language:'en',sendMessage:m=>{
   if(m==='game_ready' && query.has('retry') && !window.rejected){
     window.rejected=true;
     return Promise.reject(new Error('host not ready'));
   }
   calls.push(m)
 }},
 storage:{
   get:query.has('read')?hang:async keys=>keys.map(k=>localStorage.getItem(k)),
   set:async(keys,values)=>keys.forEach((k,i)=>localStorage.setItem(k,values[i]))
 },
 advertisement:{on,isRewardedSupported:true,isInterstitialSupported:true,
   showInterstitial:k=>show('interstitial',k),showRewarded:k=>show('rewarded',k)}
};
"""
archive=ZipFile('bloomies-playgama.zip')
assert archive.testzip() is None
base='https://bloomies.test/'
def test(browser,w,h,touch):
    page=browser.new_page(viewport={'width':w,'height':h},is_mobile=touch,has_touch=touch)
    page.set_default_timeout(5000)
    errors=[]
    if touch: page.add_init_script('delete CanvasRenderingContext2D.prototype.roundRect')
    page.on('pageerror',lambda e: errors.append(str(e)))
    def serve(route):
        url=route.request.url
        if not url.startswith(base):
            errors.append(url)
            return route.abort()
        name=url[len(base):].split('?')[0] or 'index.html'
        data=archive.read(name)
        if name=='playgama-bridge.js':
            data=b'' if '?missing' in route.request.frame.url else mock.encode()
        # The overflow test alone accelerates the loss condition in memory.
        if name.startswith('assets/App-') and name.endswith('.js') and '?overflow' in route.request.frame.url:
            data,n=re.subn(rb'\w+\.dangerSeconds>=1\.5',b'window.forceLoss',data)
            assert n==1 and b'this.danger>=this.grace' in data
            data=data.replace(b'this.danger>=this.grace',b'window.forceLoss')
            data=re.sub(rb'\w+\?\((\w+\.dangerSeconds\+=)',rb'window.forceLoss?(\1',data)
        ext=name.split('.')[-1]
        route.fulfill(body=data,content_type={'html':'text/html','js':'text/javascript','css':'text/css','mp3':'audio/mpeg','woff2':'font/woff2'}.get(ext,'application/octet-stream'))
    page.route('**/*',serve)
    def button(name):
        return page.get_by_role('button',name=re.compile(name,re.I)).filter(visible=True).first
    def click(name):
        b=button(name)
        b.tap() if touch else b.click()
    def start(q=''):
        page.goto(base+q,wait_until='domcontentloaded')
        button('Play Classic').wait_for(timeout=15000)
        if not q or q=='?overflow':
            page.wait_for_function("calls.includes('game_ready')")
            assert page.evaluate("calls.filter(x=>x==='game_ready').length")==1
    def drop(ratio=0.5):
        b=page.locator('canvas[aria-label]:visible').bounding_box()
        x,y=b['x']+b['width']*ratio,b['y']+b['height']/2
        assert 0<x<w and 0<y<h,(w,h,b)
        page.touchscreen.tap(x,y) if touch else page.mouse.click(x,y)
    def pause(flag):
        page.evaluate("v=>emit('pause_state_changed',v)",flag)
        page.wait_for_timeout(120)
    try:
        start('?retry')
        page.wait_for_function("window.rejected && calls.includes('game_ready')")
        assert page.evaluate("calls.filter(x=>x==='game_ready').length===1")
        start()
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        page.screenshot(path=f'../pg-menu-{w}.png')
        click('Sound volume')
        click('^Mute sound')
        page.wait_for_function("JSON.parse(localStorage.bloomies_garden_progress_v1||'{}').soundEnabled===false")
        start()
        click('Sound volume')
        click('Unmute sound')
        click('Sound volume')
        click('^Pot Skins$|^Pots( .*Day.*)?$')
        click('50 Coins')
        page.wait_for_function("calls.includes('bonus_coins')")
        page.wait_for_function("JSON.parse(localStorage.bloomies_garden_progress_v1).coins===160")
        modes=['Play Classic','Daily Garden','Wild Garden']
        for mode in modes:
            start()
            click(mode)
            page.wait_for_timeout(350)
            drop()
            if mode=='Play Classic':
                page.get_by_text('2/2 · Drop its twin',exact=False).wait_for()
                page.wait_for_timeout(750)
                drop(.78)
                page.get_by_text('Goal reached!',exact=False).wait_for()
                page.wait_for_function("JSON.parse(localStorage.bloomies_garden_progress_v1).mission.count===1")
                assert page.evaluate("JSON.parse(localStorage.bloomies_garden_progress_v1).coins>=170")
                page.screenshot(path=f'../pg-merge-{w}.png')
            if mode=='Wild Garden':
                page.wait_for_timeout(750)
                drop()
                page.wait_for_function("JSON.parse(localStorage.bloomies_wild_records_v1||'{}').best>0")
            if not touch: page.keyboard.press('ArrowRight')
            assert page.evaluate("calls.includes('gameplay_started')")
            pause(True)
            assert page.evaluate("calls.includes('gameplay_stopped')")
            if mode=='Wild Garden': assert page.locator('.wild-layout').evaluate('el=>el.inert')
            pause(False)
            click('^Pause')
            pause(True)
            pause(False)
            assert page.evaluate("!calls.includes('manual_pause')")
            click('^Resume')
            page.wait_for_function("calls.at(-1)==='gameplay_started'")
            page.evaluate("window.advance+=155000")
            click('^Pause')
            page.wait_for_function("calls.includes('manual_pause')")
            button('^Resume').wait_for()
            page.wait_for_timeout(180)
            page.screenshot(path=f'../rain-{mode}-{w}.png')
            offer='Watch ad.*Rain'
            for flag in ['failAd','skip']:
                page.evaluate('k=>window[k]=true',flag)
                click(offer)
                page.get_by_text('Ad incomplete',exact=False).wait_for()
                page.evaluate('k=>window[k]=false',flag)
                assert button(offer).is_enabled()
            if not touch and mode=='Play Classic':
                page.evaluate('window.holdEndCard=true')
                click(offer)
                assert page.locator('.safe-area-page').evaluate('el=>el.inert')
                page.keyboard.press('p')
                page.wait_for_timeout(5400)
                assert page.get_by_role('dialog',name='Advertisement').is_visible()
                page.evaluate("window.holdEndCard=false;emit('rewarded_state_changed','closed')")
            else:
                click(offer)
            page.get_by_text('+1 Rain added',exact=True).wait_for()
            click('^Resume')
            click('^Pause')
            assert not button(offer).count()
            assert page.evaluate("calls.filter(k=>k==='manual_pause').length===1")
            click('^Resume')
            assert page.evaluate("calls.filter(x=>x==='rain_refill').length===3")
            assert not errors,errors
            print(w,h,mode,'drop, pause and resume passed',flush=True)
        # Selecting a power-up must never release the queued bloom on pointerup.
        page.add_init_script('''window.drops=0;const play=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(...args){if(this.src.includes("sfx-drop"))window.drops++;return play.apply(this,args)}''')
        start()
        click('Play Classic')
        page.wait_for_timeout(320)
        field=page.locator('canvas[aria-label]:visible')
        b=field.bounding_box()
        def tap(x,y):
            (page.touchscreen.tap if touch else page.mouse.click)(b['x']+x*b['width'],b['y']+y*b['height'])
        tap(.25,.46)
        page.wait_for_timeout(1200)
        tap(.75,.46)
        page.wait_for_timeout(1300)
        click('^Bee')
        assert abs(field.bounding_box()['y']-b['y'])<1
        # Target the rendered blooms where they settled, even after rolling.
        def center(side):
            return field.evaluate('''(el,side)=>{
                const w=el.width,h=el.height,data=el.getContext('2d').getImageData(0,0,w,h).data
                let X=0,Y=0,N=0
                for(let y=Math.ceil(h*.68);y<h*.956;y++)for(let x=Math.ceil(w*(side ? .51 : .08));x<w*(side ? .92 : .49);x++){
                    let i=(y*w+x)*4
                    if(data[i+3]>210&&Math.min(...data.slice(i,i+3))<195){X+=x;Y+=y;N++}
                }
                if(!N)throw Error('no flower')
                return [X/N/w,Y/N/h]
            }''',side)
        tap(*center(0))
        tap(*center(1))
        page.wait_for_timeout(200)
        click('^Sunshine')
        tap(*center(0))
        page.wait_for_timeout(200)
        assert page.evaluate('drops')==2
        assert '1 left' in button('^Bee').inner_text() and '1 left' in button('^Sunshine').inner_text()
        print(w,h,'Bee and Sunshine consumed once without extra drops',flush=True)
        for mode in modes:
            start('?overflow')
            click(mode)
            page.wait_for_timeout(350)
            drop()
            page.evaluate('window.forceLoss=true')
            button('Play Again').wait_for()
            page.evaluate('window.forceLoss=false')
            page.wait_for_timeout(200)
            assert page.evaluate("calls.filter(k=>k==='game_over').length")==1
            if mode=='Play Classic':
                page.evaluate('window.skip=true')
                click('2x Coins')
                page.wait_for_timeout(250)
                assert button('2x Coins').is_enabled()
                page.evaluate('window.skip=false')
                click('2x Coins')
                button('2x Coins Claimed').wait_for()
                click('Second Chance')
                button('^Pause').wait_for()
                assert page.evaluate("calls.includes('second_chance')")
            elif mode=='Wild Garden':
                page.evaluate('window.skip=true')
                click('Replay with 50')
                page.wait_for_timeout(250)
                button('Play Again').wait_for()
                page.evaluate('window.skip=false')
                click('Replay with 50')
                button('^Pause').wait_for()
                page.locator('.wild-score').get_by_text('50',exact=True).wait_for()
                assert page.evaluate("calls.filter(k=>k==='game_over').length")==1
            else:
                click('Play Again')
                button('^Pause').wait_for()
            print(w,h,mode,'overflow and ad flow passed',flush=True)
        if not touch:
            start('?overflow')
            page.evaluate('window.stall=true')
            click('Wild Garden')
            page.evaluate('window.forceLoss=true')
            page.get_by_role('dialog',name='Advertisement').wait_for()
            page.get_by_role('dialog',name='Advertisement').wait_for(state='hidden',timeout=15000)
            page.evaluate('window.forceLoss=false')
            click('Play Again')
            button('^Pause').wait_for()
            assert page.evaluate("calls.filter(k=>k==='game_over').length")==1
            for failure in ['read','init','missing']:
                old=page.evaluate('localStorage.bloomies_garden_progress_v1')
                start('?'+failure)
                page.get_by_text('Saves unavailable',exact=False).wait_for()
                click('Play Classic')
                page.wait_for_timeout(850)
                assert old==page.evaluate('localStorage.bloomies_garden_progress_v1')
            print('Missing ad, storage and initialization callback recovery passed',flush=True)
        assert not errors,errors
    except Exception:
        print(page.url,errors,ascii(page.locator('body').inner_text()[:350]),flush=True)
        raise
    finally:
        page.close()

with sync_playwright() as p:
    browser=p.chromium.launch(channel='chrome',headless=True)
    for size in [(1366,768,False),(390,844,True),(844,390,True)]:
        test(browser,*size)
    browser.close()
