"""Exercise the local game through its UI and meter the real Web Audio output."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys, re
width,height=map(int,sys.argv[1:3])
mobile=width<1000
proof=Path('../beyond-proof')
with sync_playwright() as pw:
 b=pw.chromium.launch(channel="chrome",args=['--enable-unsafe-swiftshader'])
 p=b.new_page(viewport={'width':width,'height':height},has_touch=mobile,is_mobile=mobile)
 p.set_default_timeout(9000)
 p.add_init_script("""
 window.loops=[];window.cues=[];
 const connect=AudioNode.prototype.connect;
 AudioNode.prototype.connect=function(next,...args){
   if(next===this.context.destination && this instanceof GainNode){
    window.master=this;window.ac=this.context;window.meter=this.context.createAnalyser();
    meter.fftSize=4096;connect.call(this,meter);
   }
   return connect.call(this,next,...args)
 };
 const start=AudioBufferSourceNode.prototype.start;
 AudioBufferSourceNode.prototype.start=function(...args){
   if(this.loop)loops.push(this.buffer.duration);
   else cues.push(args.slice(1));
   return start.call(this,...args)
 };
 window.readVol=()=>{const a=new Float32Array(4096);meter.getFloatTimeDomainData(a);return [ac.state,master.gain.value,Math.max(...a.map(Math.abs)),loops.slice(),cues.length]};
 """)
 errors=[]
 p.on('pageerror',lambda e: errors.append(str(e)))
 p.on('response',lambda r: errors.append(str(r.status)+' '+r.url) if r.status>=400 else None)
 p.route('**/*',lambda r:r.continue_() if r.request.url.startswith("http://127.0.0.1") else r.abort())
 def shot(name):p.screenshot(path=proof/('audio'+str(width)+name+'.png'))
 def click(e): e.tap() if mobile else e.click()
 def vol():
  v=p.evaluate('readVol()')
  print(width,v,flush=True)
  return v
 def speaker():click(p.locator('.volume-button:visible').first)
 def panel():
  speaker()
  p.locator('input[type=range]:visible').wait_for()
  p.wait_for_timeout(200)
  return p.get_by_role('slider')
 def test(v):
  p.wait_for_function("v=>window.ac && ac.state==='running' && Math.abs(master.gain.value-v)<.015 && readVol()[2]>.00005",arg=v)
  assert vol()[0]=='running'
 def close():speaker()
 try:
  p.goto('http://127.0.0.1:48327/')
  p.locator('.wild-feature').wait_for()
  s=panel(); test(.8);shot("Title")
  box=s.bounding_box()
  assert 0<=box['x'] and box['x']+box['width']<=width
  x=box['x']+box['width']*.32;y=box['y']+box['height']/2
  if mobile:p.touchscreen.tap(x,y)
  else:p.mouse.click(x,y)
  v=int(s.input_value())
  assert 25<=v<=35,v
  test(v/100)
  s.press('ArrowRight');assert int(s.input_value())==v+1
  v+=1;click(p.get_by_role('button',name='Mute sound'))
  p.wait_for_function("ac.state==='suspended' && master.gain.value===0")
  assert s.input_value()=='0'
  click(p.get_by_role('button',name='Unmute sound'))
  test(v/100);close()
  p.reload();p.locator('.wild-feature').wait_for()
  s=panel();assert int(s.input_value())==v
  s.press('End');test(1)
  s.press('Home');p.wait_for_function("ac.state==='suspended'")
  s.press('ArrowRight');test(.01)
  s.press("Escape")
  assert not p.locator('.volume-panel').count()
  click(p.get_by_role('button',name=re.compile('Play Classic')).filter(visible=True).first)
  s=panel();s.press('End');test(1)
  shot('Pot');close()
  click(p.locator('.play-actionbar button').nth(2))
  p.wait_for_function("loops.some(d=>Math.abs(d-24.96)<.01)")
  p.wait_for_timeout(800);test(1)
  click(p.get_by_role("button",name="Pause game",exact=True).filter(visible=True).first)
  p.wait_for_function("ac.state==='suspended'")
  p.keyboard.press("p")
  p.wait_for_function("ac.state==='running'")
  click(p.locator('.game-header-inner > button').first)
  click(p.locator('.wild-feature').first)
  p.wait_for_function("loops.some(d=>Math.abs(d-23.08)<.01)")
  p.wait_for_timeout(700); test(1)
  s=panel();shot('Wild');s.press('ArrowLeft');test(.99);close()
  assert not errors,errors
  print('PASS',width)
 except Exception:
  print('errors',errors)
  shot('Err')
  raise
 finally:b.close()
