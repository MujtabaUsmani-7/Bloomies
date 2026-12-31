"""Exercise the neutral website ZIP offline in an isolated headless test profile."""
from pathlib import Path
import re
from zipfile import ZipFile
from playwright.sync_api import sync_playwright

z = ZipFile('bloomies-itch.zip')
assert z.read('audio/bgm.mp3') == Path('playgama/audio/bgm.mp3').read_bytes()
base = 'https://bloomies.test/'
def serve(route):
    url = route.request.url
    if not url.startswith(base):
        return route.abort()
    name = url[len(base):] or 'index.html'
    if name not in z.namelist():
        return route.abort()
    kind = {'js':'text/javascript','html':'text/html','css':'text/css','mp3':'audio/mpeg','woff2':'font/woff2'}
    route.fulfill(body=z.read(name),content_type=kind.get(name.split('.')[-1],'application/octet-stream'))

with sync_playwright() as p:
    browser = p.chromium.launch(channel='chrome',headless=True)
    for w,h,touch in [(1366,768,False),(390,844,True),(844,390,True),(320,640,True)]:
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
            page.goto(base)
            button('Play Classic').wait_for()
            assert page.evaluate('tracks.length===0 && document.documentElement.scrollWidth<=innerWidth'),(w,h)
            click(mode)
            duration={'Play Classic':32,'Daily Garden':24.96,'Wild Garden':23.08}[mode]
            page.wait_for_function("d=>tracks.some(t=>t.context.state==='running' && t.context.currentTime>.1 && Math.abs(t.buffer.duration-d)<.01)",arg=duration)
            field=page.locator('canvas[aria-label]:visible')
            field.scroll_into_view_if_needed()
            def drop():
                field.tap() if touch else field.click()
            drop()
            if mode=='Play Classic':
                page.get_by_text('Drop its twin',exact=False).wait_for()
                page.wait_for_timeout(720)
                drop()
                page.get_by_text('Goal reached!',exact=False).wait_for()
                page.wait_for_function('JSON.parse(localStorage.bloomies_garden_progress_v1).mission.count===1')
            click('Sound volume')
            click('^Mute sound')
            page.wait_for_function("tracks[0].context.state==='suspended'")
            page.reload()
            click('Sound volume')
            click('Unmute sound')
            page.wait_for_function("tracks.length===1 && tracks[0].context.state==='running' && tracks[0].context.currentTime>.1")
            print(w,h,mode,'music, mute, saved setting and resume passed',flush=True)
        page.close()
    browser.close()
