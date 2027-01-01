"""Run after npm run build:all. Isolated Chrome, no external requests or real analytics."""
import math, re, sys
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

site = 'https://www.bloomiesgarden.com'
game = 'https://bloomies.mustacreations.workers.dev'
widget = Path('blog/analytics.html').read_text(encoding='utf8')
# The production sitewide widget also contains the Social Bar. Keep all ads out of QA.
widget += Path('blog/social-bar.html').read_text(encoding='utf8').splitlines()[0]
parent = '''<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>body{margin:0}#bloomies-home{position:relative}iframe{border:0;width:100%;height:100%}</style>
<main id="bloomies-home"><iframe src="''' + game + '''/"></iframe></main>''' + widget
proof = Path('../clarity-check')
proof.mkdir(exist_ok=True)

def test(browser, mobile, mode, challenges=False):
    w,h = (390,844) if mobile else (1366,768)
    p = browser.new_page(viewport=dict(width=w,height=h),has_touch=mobile,is_mobile=mobile)
    p.set_default_timeout(15000)
    errors = []
    p.on('pageerror', lambda error:errors.append(str(error)))
    def route(r):
        url = r.request.url
        if url == site + '/':
            return r.fulfill(content_type='text/html',body=parent)
        if not url.startswith(game + '/'): return r.abort()
        path = Path('dist-itch') / (urlsplit(url).path[1:] or 'index.html')
        if not path.is_file(): return r.abort()
        if path.name.startswith('App-') and path.suffix == '.js':
            # Only this intercepted copy has short challenge gaps or an early overflow.
            js = path.read_text(encoding='utf8')
            if challenges:
                assert '[32,45,49,53]' in js
                js = js.replace('[32,45,49,53]', '[3,3,3,3]')
            else:
                js = re.sub(r'(\.position\.y-\w+)<116', r'\g<1><610', js)
                js = re.sub(r'this.bodies.size>=\w+\.bodyCap', 'this.bodies.size>=1', js)
            return r.fulfill(content_type='application/javascript',body=js)
        r.fulfill(path=path)
    p.route('**/*',route)
    p.add_init_script("""window.__tcfapi=(op,v,fn)=>fn({gdprApplies:false},true);
    window.scenes=[];window.addEventListener('message',e=>{
      if(e.data?.type==='bloomies:scene')scenes.push(e.data);
    })""")
    p.goto(site+'/')
    f = next(x for x in p.frames if x.url.startswith(game))
    def click(el):
        el.tap() if mobile else el.click()
    def tap(x,y):
        p.touchscreen.tap(x,y) if mobile else p.mouse.click(x,y)
    def events():
        return p.evaluate("dataLayer.filter(a=>a[0]==='event').map(a=>[a[1],a[2]])")
    def check():
        assert not errors, errors
        ev=events()
        ce=p.evaluate("clarity.q.filter(a=>a[0]==='event').map(a=>a[1])")
        names=[x[0] for x in ev]
        for name in set(names):assert ce.count(name)==names.count(name),(ce,names)
        print(w, mode, ev, flush=True)
        return names
    f.locator('.wild-feature').wait_for()
    click(p.locator('#bc-reject'))
    p.wait_for_timeout(500)
    assert p.evaluate("!window.clarity && !window.dataLayer && !scenes.length")
    p.evaluate('bloomiesCookieSettings()')
    click(p.locator('#bc-accept'))
    p.wait_for_function("scenes.length>0")
    assert not p.locator('bloomies-replay').is_visible()
    click(f.locator('.wild-feature') if mode=='wild' else f.get_by_role('button',name=re.compile('Play Classic' if mode=='classic' else 'Daily Garden')).first)
    surface = f.locator('.wild-frame canvas' if mode=='wild' else '.playfield-frame canvas[aria-label]').first
    surface.wait_for()
    def drop(i):
        box = surface.bounding_box()
        tap(box['x']+box['width']*(.5+.27*math.sin(.83*i)),box['y']+box['height']*.5)
    diagrams={}
    def diagram(name):
        markup=p.evaluate("""()=>[...document.querySelectorAll('style')].filter(s=>s.textContent.includes('bloomies-replay:state(live)')).map(s=>s.outerHTML).join('')+document.querySelector('bloomies-replay').outerHTML""")
        diagrams[name]=markup
    def render(name,markup):
        # Clarity registers an empty class for each custom element during replay.
        replay=browser.new_page(viewport=dict(width=w,height=h))
        replay.evaluate("customElements.define('bloomies-replay',class extends HTMLElement {})")
        replay.set_content('<meta charset="utf-8">'+markup)
        assert replay.locator('bloomies-replay').is_visible()
        replay.screenshot(path=proof/(str(w)+name+'.png'))
        replay.close()
    if not challenges:
        drop(0)
        again=f.get_by_role('button',name=re.compile('^Play again$',re.I)).first
        again.wait_for(timeout=11000)
        p.wait_for_timeout(500)
        assert p.evaluate('scenes.at(-1).phase') in ['gameover','GAME_OVER']
        click(again)
        p.wait_for_timeout(750)
        assert check()==['game_start','game_over','game_replay']
        assert all(row[1]['game_mode']==mode for row in events())
    else:
        seen=set()
        for n in range(4):
            for i in range(30):
                if f.locator('dialog[open]').count():break
                drop(i)
                p.wait_for_timeout(640)
                if i==4 and n==0:diagram('board')
            dialog=f.locator('dialog[open]')
            dialog.wait_for()
            p.wait_for_timeout(650)
            current=events()[-1]
            assert current[0]=='minigame_enter',current
            view=current[1]['minigame']
            print(w,'playing',view,flush=True)
            assert view not in seen
            seen.add(view)
            assert p.evaluate('scenes.at(-1).view')==view
            if view=='four':
                f.evaluate('window.rnd=Math.random;Math.random=()=>.5')
                for col in [3,3,2,4,5]:
                    f.wait_for_selector('.bf-game[data-ready=true]')
                    click(f.locator('.bf-col').nth(col))
                    f.wait_for_selector('.bf-game[data-ready=false]')
                f.evaluate('Math.random=window.rnd')
                f.wait_for_selector('[data-outcome=flower]')
                p.wait_for_timeout(450)
                diagram(view)
            elif view=='glow':
                f.wait_for_selector('.grove-lamp:enabled')
                diagram(view)
                for i in range(15):
                    if f.locator('[data-phase=end]').count():break
                    f.wait_for_selector('.grove-lamp:enabled')
                    click(f.locator('.grove-lamp').first)
                    p.wait_for_timeout(500)
            elif view=='chase':
                f.wait_for_selector('[data-phase=running]')
                p.wait_for_timeout(800)
                diagram(view)
                if mobile:
                    click(f.locator('[aria-label="Pause chase"]'))
                    click(f.get_by_role('button',name='Skip chase'))
            else:
                f.wait_for_selector('[data-phase=play]')
                p.wait_for_timeout(500)
                diagram(view)
                top,bottom=118,68
                unit=min(w/10.55,(h-top-bottom)/8.85)
                for i,(x,z) in enumerate([(-2.95,2.7),(-3.15,-2.35),(3.1,-2.2),(2.95,2.65),(0,3.76)]):
                    tap(w/2+x*unit,(h+top-bottom)/2+z*unit*math.sin(.97))
                    if i<4:f.get_by_text(str(i+1)+' / 4 sprouts',exact=True).wait_for(timeout=13000)

            dialog.wait_for(state='detached',timeout=80000)
            p.wait_for_timeout(600)
            assert p.evaluate('scenes.at(-1).view')==mode
            last=events()[-1]
            assert last[0]==('minigame_skip' if mobile and view=='chase' else 'minigame_complete'),last
            assert last[1]['minigame']==view
        names=check()
        assert names.count('minigame_enter')==4 and names.count('minigame_complete')==4-int(mobile)
    p.close()
    for key,markup in diagrams.items():render(key,markup)

with sync_playwright() as pw:
    b=pw.chromium.launch(channel='chrome',args=['--enable-unsafe-swiftshader'])
    for m in [False, True]:
        if '--mobile' in sys.argv and not m or '--desktop' in sys.argv and m: continue
        if '--mini' in sys.argv: test(b,m,'daily' if m else 'classic',True)
        else:
            for mode in ['classic','daily','wild']:test(b,m,mode)
    b.close()
