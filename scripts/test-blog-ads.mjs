import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {buildSync} from 'esbuild';

const widgetFile=readFileSync('blog/garden-widget.html','utf8');
const baseWidget=widgetFile.split('<script>')[1].split('</script>')[0];
// Turn the three extra placements on with fake unit keys for the tests.
const activeWidget=baseWidget.replace(/(gameBottom|postMid|postEnd):\{key:''/g,"$1:{key:'test-$1'");
assert.notEqual(activeWidget,baseWidget,'test units should be enabled');
const notify=buildSync({
  entryPoints:['src/game/blogRound.ts'],bundle:true,write:false,format:'iife',
  globalName:'blog',define:{'process.env.NODE_ENV':'"production"'}
}).outputFiles[0].text;
const origin='https://bloomies.mustacreations.workers.dev';
const parentOrigin='https://www.bloomiesgarden.com';
const legacy='https://bloomiesgarden.blogspot.com';
for(const referrer of [parentOrigin+'/',legacy+'/',parentOrigin+'.example.org/','']){
  const messages=[];
  const parent={postMessage:(_,to)=>messages.push(to)};
  vm.runInNewContext(notify+";blog.notifyBlogRound('classic',false,false)",{document:{referrer},window:{parent,location:{origin}}});
  assert.deepEqual(messages,[referrer===legacy+'/'?legacy:parentOrigin]);
}
const OLD_KEY='c660d0c2a6d019532b7f6dffe05d7a0b';

class ClassList{
  constructor(){this.s=new Set()}
  add(...c){for(const x of c)this.s.add(x)}
  contains(c){return this.s.has(c)}
}

class El{
  constructor(tag,doc){
    this.tagName=String(tag).toUpperCase();this.doc=doc;this.children=[];this.parentNode=null;
    this.hidden=false;this.style={_m:{},setProperty(k,v){this._m[k]=v},getPropertyValue(k){return this._m[k]||''}};this.dataset={};this.attrs={};this.classList=new ClassList();
    this._text='';this.id='';this.className='';this.src='';this.type='';this._html='';
  }
  get textContent(){return this.children.length?this.children.map(c=>c.textContent).join(''):this._text}
  set textContent(v){for(const c of this.children)c.parentNode=null;this.children=[];this._text=String(v)}
  get lastElementChild(){return this.children[this.children.length-1]||null}
  get parentElement(){return this.parentNode}
  get nextSibling(){if(!this.parentNode)return null;const a=this.parentNode.children;return a[a.indexOf(this)+1]||null}
  get previousElementSibling(){if(!this.parentNode)return null;const a=this.parentNode.children;const i=a.indexOf(this);return i>0?a[i-1]:null}
  set innerHTML(v){
    this._html=v;this.children=[];
    if(v.includes('Allow Adsterra')){
      this.appendChild(new El('span',this.doc));
      const a=new El('button',this.doc);a.textContent='Allow';this.appendChild(a);
      const d=new El('button',this.doc);d.textContent='No thanks';this.appendChild(d);
    }else if(v.includes('<summary>More')){
      this.appendChild(new El('summary',this.doc));
      const d=new El('div',this.doc);
      for(const m of v.matchAll(/<a[^>]*href="([^"]*)"[^>]*>([^<]*)<\/a>/g)){
        const a=new El('a',this.doc);a.attrs.href=m[1];a.textContent=m[2];a.classList.add('mobile');d.appendChild(a);
      }
      this.appendChild(d);
    }else if(v.includes('<strong>')){
      for(const m of v.matchAll(/<a([^>]*)>([^<]*)<\/a>/g)){
        const a=new El('a',this.doc);a.attrs.href=(m[1].match(/href="([^"]*)"/)||[])[1]||'';a.textContent=m[2];this.appendChild(a);
      }
    }
  }
  get innerHTML(){return this._html}
  appendChild(c){return this.insertBefore(c,null)}
  insertBefore(c,ref){
    if(c.parentNode)c.parentNode.removeChild(c);
    c.parentNode=this;c.doc=this.doc;
    const i=ref?this.children.indexOf(ref):-1;
    if(i>=0)this.children.splice(i,0,c);else this.children.push(c);
    if(c.tagName==='SCRIPT'&&String(this.className).includes('garden-ad'))this.doc.onScript(this,c);
    return c;
  }
  append(...cs){for(const c of cs)this.appendChild(c)}
  prepend(...cs){for(const c of cs.reverse())this.insertBefore(c,this.children[0]||null)}
  before(...cs){if(this.parentNode)for(const c of cs)this.parentNode.insertBefore(c,this)}
  removeChild(c){const i=this.children.indexOf(c);if(i>=0){this.children.splice(i,1);c.parentNode=null}return c}
  remove(){if(this.parentNode)this.parentNode.removeChild(this)}
  replaceChildren(...cs){for(const c of this.children)c.parentNode=null;this.children=[];for(const c of cs)this.appendChild(c)}
  setAttribute(k,v){this.attrs[k]=v}
  focus(){}
  scrollIntoView(){}
  contains(x){for(const c of this.children){if(c===x||c.contains(x))return true}return false}
  matches(sel){
    if(sel.startsWith('#'))return this.id===sel.slice(1);
    if(sel.startsWith('.'))return String(this.className).split(/\s+/).includes(sel.slice(1));
    if(sel.startsWith('a[href*="'))return this.tagName==='A'&&String(this.attrs.href||'').includes(sel.slice(10,-2));
    if(sel.startsWith('a[href="'))return this.tagName==='A'&&this.attrs.href===sel.slice(9,-2);
    return this.tagName===sel.toUpperCase();
  }
  find(sel){
    for(const c of this.children){
      if(c.matches(sel))return c;
      const r=c.find(sel);if(r)return r;
    }
    return null;
  }
  querySelector(sel){return this.find(sel)}
  querySelectorAll(sel){const out=[];const walk=e=>{for(const c of e.children){if(c.matches(sel))out.push(c);walk(c)}};walk(this);return out}
}

function makeTimers(){
  let now=0,seq=0;const q=[];
  return {
    setTimeout(fn,ms){const t={id:++seq,at:now+ms,fn};q.push(t);return t.id},
    clearTimeout(id){const i=q.findIndex(t=>t.id===id);if(i>=0)q.splice(i,1)},
    advance(ms){now+=ms;for(;;){q.sort((a,b)=>a.at-b.at);const n=q[0];if(!n||n.at>now)break;q.shift();n.fn()}}
  };
}
function makeStorage(map=new Map()){
  return {map,getItem:k=>map.has(k)?map.get(k):null,setItem:(k,v)=>map.set(k,String(v))};
}
function findByText(root,text){
  if(root.textContent===text&&root.tagName==='BUTTON')return root;
  for(const c of root.children){const r=findByText(c,text);if(r)return r}
  return null;
}

function buildFixture({kind,storage,source=activeWidget,pathname}){
  if(pathname===undefined)pathname=kind==='post'?'/2026/12/how-to-play-bloomies-calm-guide-to.html':'/';
  const timers=makeTimers();
  const events={};
  const scripts=[];
  let game=null,home=null,body=null,root=null;
  const mk=(tag,text='')=>{const e=new El(tag,doc);if(text)e.textContent=text;return e};
  const doc={
    readyState:'complete',
    createElement:tag=>new El(tag,doc),
    getElementById:id=>id==='bloomies-home'?home:null,
    querySelector:sel=>{
      if(sel.startsWith('iframe'))return game;
      if(sel==='.post-body')return body;
      return null;
    },
    addEventListener(){},
    onScript(slot,tag){scripts.push({slot,src:tag.src})}
  };
  root=mk('div');
  if(kind==='home'){
    home=mk('div');home.id='bloomies-home';root.appendChild(home);
    game=mk('iframe');game.src=origin+'/';game.contentWindow={};home.appendChild(game);
  }else if(kind==='play'){
    const embed=mk('div');root.appendChild(embed);
    const stage=mk('div');stage.className='bloomies-stage';embed.appendChild(stage);
    game=mk('iframe');game.src=origin+'/';game.contentWindow={};stage.appendChild(game);
    const actions=mk('div');actions.className='bloomies-actions';embed.appendChild(actions);
    embed.appendChild(mk('p','Drag and drop to play.'));
  }else if(kind==='post'){
    body=mk('div');body.className='post-body';root.appendChild(body);
    body.appendChild(mk('p','intro'));body.appendChild(mk('h2','One'));body.appendChild(mk('p','a'));
    body.appendChild(mk('p','b'));body.appendChild(mk('h2','Two'));body.appendChild(mk('p','c'));
  }
  const window={addEventListener(k,fn){(events[k]||(events[k]=[])).push(fn)}};
  const context={window,document:doc,location:{pathname},innerWidth:390,
    localStorage:storage,setTimeout:timers.setTimeout,clearTimeout:timers.clearTimeout,
    MutationObserver:class{constructor(cb){this.cb=cb}observe(){}disconnect(){}},
    console};
  vm.runInNewContext(source,context);
  const choice=root.find('#garden-choice');
  const api={
    kind,context,events,timers,doc,root,storage,
    get choice(){return choice},get slot(){return root.find('#garden-slot')},
    get slotBottom(){return root.find('#garden-slot-bottom')},
    get mid(){return root.find('#garden-ad-mid')},get end(){return root.find('#garden-ad-end')},
    get body(){return body},get embed(){return root.find('.bloomies-stage')?.parentNode},
    get actions(){return root.find('.bloomies-actions')},
    get nav(){return root.find('#garden-nav')},
    get privBtn(){const p=root.find('.garden-ad-priv');return p?p.find('button'):null},
    get settingsBtn(){return findByText(root,'Privacy settings')},
    allow(){choice.find('button').onclick()},
    deny(){choice.lastElementChild.onclick()},
    run(mode,replay=false){
      const parent={postMessage(data,target){
        assert.equal(target,parentOrigin);assert.equal(data.mode,mode);
        assert.equal(data.phase,replay?'replay':'start');
        for(const fn of events.message||[])fn({data,source:game.contentWindow,origin});
      }};
      vm.runInNewContext(notify+';blog.notifyBlogRound(mode,replay,false)',{mode,replay,window:{parent,location:{origin}}});
    },
    resize(w){context.innerWidth=w;for(const fn of events.resize||[])fn()},
    loads(){return scripts.map(s=>s.src)}
  };
  return api;
}

// --- Game home overlay: existing top placement flows -----------------------------------
for(const mode of ['classic','daily','wild']){
  const storage=makeStorage();
  const a=buildFixture({kind:'home',storage});
  assert(a.choice&&!a.choice.hidden,'consent prompt shows before a decision');
  assert.equal(a.loads().length,0);
  a.run(mode);assert.equal(a.loads().length,0,'round start before consent loads nothing');
  a.allow();
  assert.deepEqual(a.loads(),['https://bauval.org/22/'+OLD_KEY]);
  assert.equal(a.slot.style.getPropertyValue('--ad-w'),'320px');
  assert.equal(a.slot.style.getPropertyValue('--ad-h'),'50px');
  assert.equal(a.slot.hidden,false);assert.equal(a.choice.hidden,true);
  a.run(mode,true);a.timers.advance(2000);
  assert.equal(a.loads().length,1,'one placement, no reload on replay');
  assert.equal(a.root.find('#garden-slot-bottom'),null,'no extra placement in the home overlay');

  const b=buildFixture({kind:'home',storage});
  assert.equal(b.choice.hidden,true,'remembered consent hides the prompt');
  b.events.message.forEach(fn=>fn({origin,source:{},data:{type:'bloomies:round',phase:'start'}}));
  b.timers.advance(2000);assert.equal(b.loads().length,0,'wrong source ignored');
  b.resize(305);b.run(mode);b.timers.advance(2000);assert.equal(b.loads().length,0,'no banner under 320px');
  b.resize(375);b.timers.advance(2000);assert.equal(b.loads().length,1);
  // More -> Privacy settings reopens the consent bar; No thanks withdraws the banner
  assert(b.settingsBtn,'privacy settings in More menu');
  b.settingsBtn.onclick();assert.equal(b.choice.hidden,false,'privacy settings reopens the bar');
  b.deny();
  assert.equal(b.choice.hidden,true);assert.equal(b.slot.hidden,true);
  assert.equal(b.slot.children.length,0,'withdrawal clears the banner');
  assert.equal(b.storage.getItem('bloomies_ad_consent_v1'),'no');
  // Allow again after withdrawal restores the banner
  b.settingsBtn.onclick();b.allow();b.timers.advance(1000);
  assert.equal(b.loads().length,2);
  console.log(mode,'start, replay, persistence, withdrawal and resize passed');
}

// --- Dormant new placements: with empty keys nothing extra loads ------------------------
{
  const storage=makeStorage();storage.setItem('bloomies_ad_consent_v1','yes');
  const p=buildFixture({kind:'post',storage,source:baseWidget});
  p.timers.advance(2000);
  assert.equal(p.loads().length,0,'post placements stay off while their keys are empty');
  const pl=buildFixture({kind:'play',storage,source:baseWidget});
  pl.run('classic');pl.timers.advance(2000);
  assert.deepEqual(pl.loads(),['https://bauval.org/22/'+OLD_KEY],'only the existing gameTop unit loads');
}

// --- Play page: existing top banner + new banner below the game buttons ------------------
{
  const storage=makeStorage();
  const p=buildFixture({kind:'play',storage});
  assert(p.choice&&!p.choice.hidden);
  assert(p.slotBottom,'bottom placement exists');
  assert.equal(p.embed.find('.bloomies-actions')&&p.slotBottom.previousElementSibling,p.actions,'bottom slot sits right after the game buttons');
  assert.equal(p.loads().length,0,'nothing loads before consent');
  p.allow();
  assert.deepEqual(p.loads().map(s=>s.replace('https://bauval.org/22/','')),['test-gameBottom'],'bottom placement loads after Allow; top waits for a round');
  assert.equal(p.slotBottom.style.getPropertyValue('--ad-w'),'320px');
  assert.equal(p.slotBottom.style.getPropertyValue('--ad-h'),'50px');
  p.run('classic');p.timers.advance(2000);
  assert.deepEqual(p.loads().map(s=>s.replace('https://bauval.org/22/','')),['test-gameBottom',OLD_KEY],'top placement loads when a round starts');
  assert.equal(p.slot.hidden,false);assert.equal(p.slotBottom.hidden,false);
  p.run('classic',true);p.timers.advance(2000);assert.equal(p.loads().length,2,'no duplicate placement on replay');
  console.log('play page top + bottom placements passed');
}

// --- Blog posts: mid-article and end-of-article placements -------------------------------
{
  const storage=makeStorage();
  const p=buildFixture({kind:'post',storage});
  assert(p.choice&&!p.choice.hidden,'consent bar shows above an undecided article');
  assert.equal(p.choice.nextSibling,p.body,'consent bar is inserted right before the post body');
  assert(p.mid&&p.end);
  const heads=p.body.querySelectorAll('h2');
  assert.equal(p.mid.nextSibling,heads[1],'mid slot sits before the second section heading');
  assert.equal(p.end.parentNode,p.body,'end slot is inside the post body');
  assert(p.privBtn,'privacy settings button at the end of the post');
  assert.equal(p.loads().length,0,'no ad requests before consent');
  assert(p.mid.hidden&&p.end.hidden);
  p.allow();
  assert.equal(p.choice.hidden,true);
  assert.equal(p.loads().length,1,'first placement loads right after Allow');
  p.timers.advance(2000);
  assert.deepEqual(p.loads().map(s=>s.replace('https://bauval.org/22/','')),['test-postMid','test-postEnd'],'second placement follows 600ms later');
  assert.equal(p.mid.style.getPropertyValue('--ad-w'),'300px');
  assert.equal(p.mid.style.getPropertyValue('--ad-h'),'250px');
  assert.equal(p.end.style.getPropertyValue('--ad-w'),'320px');
  assert.equal(p.end.style.getPropertyValue('--ad-h'),'50px');
  assert.equal(p.mid.hidden,false);assert.equal(p.end.hidden,false);

  const p2=buildFixture({kind:'post',storage});
  assert.equal(p2.choice.hidden,true,'remembered consent hides the prompt');
  p2.timers.advance(2000);
  assert.equal(p2.loads().length,2,'both placements load on later visits');

  const fresh=makeStorage();
  const p3=buildFixture({kind:'post',storage:fresh});
  p3.deny();p3.timers.advance(2000);
  assert.equal(p3.choice.hidden,true);assert.equal(p3.loads().length,0,'No thanks loads no ads');
  assert(p3.mid.hidden&&p3.end.hidden);
  p3.privBtn.onclick();
  assert.equal(p3.choice.hidden,false,'privacy settings reopens the consent bar');
  p3.allow();p3.timers.advance(2000);
  assert.equal(p3.loads().length,2,'Allow after declining loads both placements');
  p3.privBtn.onclick();p3.deny();
  assert(p3.mid.hidden&&p3.end.hidden);assert.equal(p3.mid.children.length,0,'withdrawal clears ads');
  assert.equal(p3.storage.getItem('bloomies_ad_consent_v1'),'no');

  const about=buildFixture({kind:'post',storage:makeStorage(),pathname:'/p/about.html'});
  assert.equal(about.choice,null,'no prompt on static pages');
  about.timers.advance(2000);assert.equal(about.loads().length,0,'no ads on static pages');
  console.log('post mid + end placements, privacy settings and withdrawal passed');
}
console.log('All blog ad placement checks passed');
