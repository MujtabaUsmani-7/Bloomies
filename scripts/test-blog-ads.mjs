import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {stripTypeScriptTypes} from 'node:module';

const widget=readFileSync('blog/garden-widget.html','utf8').split('<script>')[1].split('</script>')[0];
const notify=stripTypeScriptTypes(readFileSync('src/game/blogRound.ts','utf8')).replace('export function','function');
const origin='https://bloomies.mustacreations.workers.dev';
const parentOrigin='https://bloomiesgarden.blogspot.com';
const storage=new Map();
function fixture(){
  const events={};
  let loads=0,observe,menu,settings,choice,slot;
  const game={contentWindow:{}};
  const button={focus(){}};
  const nav={querySelector:()=>null,append:m=>menu=m};
  const home={prepend:(n,c,s)=>{choice=c;slot=s}};
  const doc={
    getElementById:id=>id==='bloomies-home'?home:null,
    querySelector:q=>q.startsWith('iframe')?game:null,
    addEventListener(){},
    createElement(tag){
      if(tag==='nav')return nav;
      if(tag==='details')return {querySelector:()=>({append:b=>settings=b})};
      if(tag==='script')return {dataset:{}};
      return {lastElementChild:{},querySelector:q=>q==='button'?button:undefined,
        setAttribute(){},replaceChildren(){},append(tag){
          assert.match(tag.src,/^https:\/\/bauval.org\/22\//);loads++;this.querySelector=()=>({});observe()
        }};
    }
  };
  const window={addEventListener:(k,fn)=>events[k]=fn};
  const context={window,document:doc,innerWidth:390,clearTimeout(){},setTimeout(){},
    localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},
    MutationObserver:class{constructor(f){observe=f}observe(){}disconnect(){}}
  };
  vm.runInNewContext(widget,context);
  function run(mode,replay=false){
    const parent={postMessage(data,target){
      assert.equal(target,parentOrigin);assert.equal(data.mode,mode);
      assert.equal(data.phase,replay?'replay':'start');
      events.message({data,source:game.contentWindow,origin});
    }};
    vm.runInNewContext(notify+';notifyBlogRound(mode,replay,false)',{mode,replay,window:{parent,location:{origin}}});
  }
  return {run,events,choice,slot,settings,accept:()=>button.onclick(),deny:()=>choice.lastElementChild.onclick(),loads:()=>loads,context};
}
for(const mode of ['classic','daily','wild']){
  storage.clear();
  const a=fixture();a.run(mode);assert.equal(a.loads(),0);assert(!a.choice.hidden);
  a.accept();assert.equal(a.loads(),1);assert(!a.slot.hidden);a.run(mode,true);assert.equal(a.loads(),1);
  const b=fixture();assert(b.choice.hidden);b.events.message({origin,source:{},data:{type:'bloomies:round',phase:'start'}});assert.equal(b.loads(),0);
  b.context.innerWidth=305;b.run(mode);assert.equal(b.loads(),0);
  b.context.innerWidth=375;b.events.resize();assert.equal(b.loads(),1);
  b.settings.onclick();assert(!b.choice.hidden);b.deny();assert(b.slot.hidden);
  const c=fixture();assert(c.choice.hidden);c.run(mode);assert.equal(c.loads(),0);
  console.log(mode,'start, replay, persistence, withdrawal, source check and resize passed');
}
