from playwright.sync_api import sync_playwright
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
import threading,os,re,sys
sys.stdout.reconfigure(encoding="utf-8")
from pathlib import Path
from tempfile import mkdtemp
output=Path('../beyond-proof');output.mkdir(exist_ok=True)
print('Preview directory:',str(output))
from PIL import Image
site=Path(__file__).resolve().parents[1]/'dist-itch'
class H(SimpleHTTPRequestHandler):
 def __init__(self,*a,**kw):super().__init__(*a,directory=str(site),**kw)
 def log_message(self,*a):pass
server=ThreadingHTTPServer(('127.0.0.1',0),H)
threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as pw:
 b=pw.chromium.launch(channel="chrome",args=['--enable-unsafe-swiftshader'])
 failures=[]
 for w,h in [(1280,780),(390,844),(844,390)]:
  m=w!=1280
  p=b.new_page(viewport={'width':w,'height':h},is_mobile=m,has_touch=m)
  p.set_default_timeout(12000)
  p.on('pageerror',lambda e:failures.append(str(e)))
  p.on('console',lambda e:print(e.text[:160],flush=True) if e.type=='error' else None)
  p.route('**/*',lambda r:r.continue_() if r.request.url.startswith('http://127.0.0.1') else r.abort())
  def shot(label):
   f=str(output)+'/bt'+str(w)+label+'.png'
   p.screenshot(path=f)
   i=Image.open(f);i.thumbnail((830,630));i.save(f[:-4]+'-s.png')
  def click(el):
   el.tap() if m else el.click()
  try:
   p.emulate_media(reduced_motion="reduce" if m else "no-preference")
   def save():return p.evaluate("JSON.parse(localStorage.getItem('bloomies_garden_progress_v1'))")
   p.goto('http://127.0.0.1:%s/'%server.server_port)
   def sel(q):return p.locator(q).filter(visible=True).first
   def start():
    click(p.get_by_role('button',name=re.compile('Play Classic')).filter(visible=True).first)
   def drop():
    click(sel('canvas[aria-label]'));p.wait_for_timeout(690)
   def score():return sel('.play-hud-score').inner_text()
   start()
   for i in range(5):
    drop()
    if i==1:shot('merge')
   p.wait_for_timeout(900)
   shot('board')
   initial=score()
   assert save()['bestScore']>=int(initial.replace(',',''))
   print(w,'score',initial)
   switch=sel('.play-actionbar button:nth-child(3)')
   click(switch)
   for i in range(15):
    drop()
    if score()!='0':break
   p.wait_for_timeout(1500)
   print(w,'daily score',score(),save()['dailyBestByDate'])
   assert score()!='0'
   daily=score()
   click(switch)
   assert score()==initial,score()
   click(sel('.game-header-inner > button'))
   click(sel('.wild-feature'))
   p.locator('.wild-frame').wait_for()
   click(sel('[aria-label="Back to gardens"]'))
   click(p.get_by_text('Resume Classic Garden',exact=True))
   assert score()==initial
   click(switch)
   assert score()==daily
   click(switch)
   for _ in range(2):
    click(switch);assert score()==daily
    click(switch);assert score()==initial
   print(w,'modes PASS')
   classicBest=save()['bestScore']
   combo=save()['bestCombo']
   p.reload();p.locator('.visit-title').wait_for()
   assert save()['bestScore']==classicBest and save()['bestCombo']==combo
   assert max(save()['dailyBestByDate'].values())>=int(daily.replace(',',''))
   print(w,'records after reload PASS',classicBest,combo)
   p.evaluate("()=>{let k='bloomies_garden_progress_v1',s=JSON.parse(localStorage[k]);s.powerUps={rain:0,bee:0,sunshine:0};s.coins=500;localStorage[k]=JSON.stringify(s)}")
   p.reload();start()
   shot('empty')
   for i,key in enumerate(['bee','sunshine','rain']):
    click(sel('.play-dock-btn:nth-child('+str([2,3,1][i])+')'))
    card=p.locator('#stock-'+key)
    p.wait_for_timeout(450)
    if i==0:shot('shop')
    assert card.locator('button').first.evaluate('(e)=>e.getBoundingClientRect().bottom<=innerHeight && e.getBoundingClientRect().top>=0'),key
    if key!='rain':click(card.locator('button').first)
    p.keyboard.press('Escape')
    card.wait_for(state='hidden')
   assert save()['coins']==305
   print(w,'shop PASS')
   drop()
   click(sel('.enter-pot'))
   p.locator('[data-phase=explore]').wait_for(timeout=35000)
   shot('garden')
   for n in range(1,4):
    click(sel('.bt-find'))
    p.locator('.water').wait_for(timeout=25000)
    if n==2 and not m:
     sel('.water').hover();p.mouse.down();p.wait_for_timeout(1550);p.mouse.up()
    else:click(sel('.water'))
    p.locator('.bt-pollen').filter(has_text=str(n)+' / 3').wait_for(timeout=18000)
    p.locator('.water').wait_for(state='hidden')
    if n==2:shot('two')
   click(sel('.bt-find'))
   p.locator('.beyond').wait_for(state='detached',timeout=20000)
   p.wait_for_timeout(250)
   assert p.evaluate("document.activeElement.tagName")=='CANVAS'
   p.keyboard.press('Space');p.wait_for_timeout(800)
   assert not p.locator('.beyond').count()
   print('returned',save()['powerUps'],save().get('pollen'))
   p.wait_for_timeout(300)
   assert save()['powerUps']['rain']==1
   click(sel('.play-dock-btn'))
   p.wait_for_timeout(300)
   assert save()['powerUps']['rain']==0
   print(w,'watering, Space, trade and Rain PASS')
  except Exception as e:
   import traceback
   traceback.print_exc(limit=2)
   failures.append((w,str(e)[:220]));shot('err')
  finally:p.close()
 b.close()
 assert not failures,failures
