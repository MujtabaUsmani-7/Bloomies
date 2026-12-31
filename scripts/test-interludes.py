"""Test the local build through player inputs. --short only shortens the gaps
in the browser's test copy, so a single small pot can exercise all four games.
Run the normal path separately to measure real timing."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import math, re, sys, time

out = Path('../beyond-proof')
out.mkdir(exist_ok=True)
width, height = map(int, sys.argv[1:3])
mobile = width < 1000
short = '--short' in sys.argv
count = 1 if not short else 2 if '--pair' in sys.argv else 8 if '--twice' in sys.argv else 5
prefix = ('fast' if short else 'real') + str(width)
with sync_playwright() as pw:
    b = pw.chromium.launch(channel='chrome', args=['--enable-unsafe-swiftshader'])
    p = b.new_page(viewport={'width':width,'height':height},is_mobile=mobile,has_touch=mobile,
                   reduced_motion='reduce' if '--reduced' in sys.argv else 'no-preference')
    p.set_default_timeout(18000)
    p.add_init_script("""
      window.scoreLoops=[];window.cueTimes=[];
      const play=AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start=function(...args){
        if(this.loop)scoreLoops.push(this.buffer.duration)
        else if(args.length===3)cueTimes.push(args[1]);
        return play.apply(this,args)
      }
    """)
    errors, requests = [], []
    p.on('pageerror', lambda e: errors.append(str(e)))
    def network(r):
        url=r.request.url
        if not url.startswith('http://127.0.0.1:'):
            r.abort()
            return
        requests.append(url)
        if short and '/App-' in url and url.endswith('.js'):
            response=r.fetch()
            js=response.text()
            assert '[32,45,49,53]' in js
            r.fulfill(response=response,body=js.replace('[32,45,49,53]','[4,4,4,4]'))
        else:
            r.continue_()
    p.route('**/*',network)
    p.goto('http://127.0.0.1:48327/')
    def shot(name):
        p.screenshot(path=out/(prefix+name+'.png'))
    def click(el):
        el.tap() if mobile else el.click()
    def tap(x,y):
        p.touchscreen.tap(x,y) if mobile else p.mouse.click(x,y)
    def progress():
        return p.evaluate('JSON.parse(localStorage.bloomies_garden_progress_v1)')
    def verify_mixer(label):
        icon=p.locator('dialog[open] .volume-button')
        click(icon)
        slider=p.get_by_role('slider',name='Volume')
        slider.press('ArrowLeft')
        p.wait_for_timeout(180)
        shot(label+'Sound')
        assert slider.input_value()=='79'
        slider.press('ArrowRight')
        slider.press('Escape')
        assert not p.locator('.volume-panel').count()
    def play_four():
        p.wait_for_selector('.bf-game[data-ready=true]')
        shot('fourPlay')
        verify_mixer('four')
        p.evaluate('window.rnd=Math.random;Math.random=()=>.5')
        for col in [3,3,2,4,5]:
            p.wait_for_selector('.bf-game[data-ready=true]')
            if mobile: click(p.locator('.bf-col').nth(col))
            else:p.keyboard.press(str(col+1))
            p.wait_for_selector('.bf-game[data-ready=false]')
        p.evaluate('Math.random=window.rnd')
        p.wait_for_selector('[data-outcome=flower]')
        shot('fourWin')
    def play_chase():
        p.wait_for_selector('[data-phase=reveal]')
        shot('chaseIntro')
        p.wait_for_selector('[data-phase=running]')
        shot('chasePlay')
        verify_mixer('chase')
        click(p.locator('[aria-label="Pause chase"]'))
        if '--skip' in sys.argv:
            click(p.get_by_role('button',name='Skip chase'))
        else:
            click(p.get_by_role('button',name='Resume',exact=True))
            p.wait_for_selector('[data-phase=end]',timeout=74000)
            shot('chaseEnd')
    def play_pond():
        p.wait_for_selector('[data-phase=intro]')
        shot('pondIntro')
        p.wait_for_selector('[data-phase=play]')
        shot('pondPlay')
        verify_mixer('pond')
        top,bottom=(66,22) if height<=520 else (118,68)
        unit=min(width/10.55,(height-top-bottom)/8.85)
        for i,(x,z) in enumerate([(-2.95,2.7),(-3.15,-2.35),(3.1,-2.2),(2.95,2.65),(0,3.76)]):
            tap(width/2+x*unit,(height+top-bottom)/2+z*unit*math.sin(.97))
            if i<4:p.get_by_text(str(i+1)+' / 4 sprouts',exact=True).wait_for(timeout=13000)
        p.wait_for_selector('[data-phase=end]')
        assert 'Back at the dock' in p.locator('.root-result').inner_text()
    def play_glow():
        p.wait_for_selector('[data-phase=intro]')
        shot('glowIntro')
        p.wait_for_selector('[data-phase=play]')
        p.evaluate("""() => {
            window.sequence=[];
            const obs=new MutationObserver(()=>{
              for(const e of document.querySelectorAll('.grove-lamp[data-lit=true]'))
                if(document.querySelector('.adventure-tip')?.textContent.includes('Watch') &&
                   window.sequence.at(-1)!==e.innerText)window.sequence.push(e.innerText);
            });
            obs.observe(document.querySelector('.garden-game'),{subtree:true,attributes:true,attributeFilter:['data-lit']});
        }""")
        p.wait_for_timeout(820)
        shot('glowPlay')
        for i in range(3):
            p.wait_for_selector('.grove-lamp:enabled')
            seq=p.evaluate('window.sequence.splice(0)')
            assert len(seq)==i+2,seq
            for j in seq:
                if mobile:click(p.locator('.grove-lamp').nth(int(j)-1))
                else:p.keyboard.press(j)
                p.wait_for_timeout(140)
        p.wait_for_selector('[data-phase=end]')
        assert 'Home before dark' in p.locator('.root-result').inner_text()
    try:
        p.locator('.wild-feature').wait_for()
        assert not p.locator('.enter-pot, .visit-title, .bt-top, .play-four').count()
        shot('Title')
        first='Daily Garden' if '--daily' in sys.argv else 'Play Classic'
        click(p.get_by_role('button',name=re.compile(first)).filter(visible=True).first)
        surface=p.locator('.playfield-frame canvas[aria-label]').first
        box=surface.bounding_box()
        shot('Pot')
        if not short:
            p.wait_for_timeout(2800)
            assert not p.locator('dialog[open]').count()
        played=[]
        for n in range(count):
            start=time.monotonic()
            for drop in range(55):
                if p.locator('dialog[open]').count():break
                tap(box['x']+box['width']*(.5+math.sin(drop*.8)*.24+math.cos(drop*1.46)*.074),
                    box['y']+box['height']*.5)
                try:
                    p.locator('.crossing').wait_for(timeout=675 if short else 1550)
                    break
                except Exception:
                    if errors: raise AssertionError(errors)
            wipe=p.locator('.crossing')
            game=wipe.get_attribute('data-to',timeout=3000)
            delay=round(time.monotonic()-start,1)
            print(prefix,game,delay,'seconds,',drop+1,'drops,',progress()['totalMerges'],'merges',flush=True)
            if not short:assert delay>=25
            assert not played or game!=played[-1],played
            assert game not in played[(n//4)*4:],played
            p.screenshot(path=out/(prefix+game+'Crack.png'))
            played.append(game)
            p.wait_for_timeout(150 if game!='chase' else 250)
            shot(game+'In')
            p.wait_for_timeout(310)
            shot(game+'Out')
            if game=='four':
                p.wait_for_timeout(145)
                shot('fourChips')
            held=progress()['totalMerges']
            {'chase':play_chase,'glow':play_glow,'pond':play_pond,'four':play_four}[game]()
            p.locator('dialog[open]').wait_for(state='detached')
            p.wait_for_timeout(250)
            shot(game+'Back')
            music,cues=p.evaluate('[scoreLoops,cueTimes]')
            dur,at={'chase':(22,1.5657),'pond':(18.82,3.1449),'four':(26.667,0),'glow':(25,4.8799)}[game]
            print('music',music,'entrance',at in cues,flush=True)
            assert any(abs(dur-t)<.01 for t in music) and at in cues
            assert abs(music[-1]-(24.96 if '--daily' in sys.argv else 32))<.01
            assert not p.locator('.beyond').count()
            assert surface.is_visible()
            assert progress()['totalMerges']>=held
            print('back',progress()['powerUps'],flush=True)
        assert not any(re.search(r'/world-[^/]+[.]js',r) for r in requests)
        assert not errors,errors
        print('PASS',width,played,flush=True)
    except Exception:
        print('errors',errors)
        shot('Err')
        raise
    finally:
        b.close()
