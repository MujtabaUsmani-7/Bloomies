import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const src=fs.readFileSync(new URL('../blog/analytics.html',import.meta.url),'utf8').trim().slice(8,-9).replace(/<\/script>\s*<script>/g,'\n');
const loader = '<script defer src="https://bloomies.mustacreations.workers.dev/bloomies-insights.js"></script>';
const footer = fs.readFileSync(new URL('../blog/social-bar.html',import.meta.url),'utf8');
assert.equal(footer.split(loader).length, 2);
const game={contentWindow:{}};
const store=new Map();
function run(search=''){
const scripts=[],actions={},cookies=[];
let reload=false;
const el=()=>({style:{setProperty(){}},dataset:{},append(){},setAttribute(){},
  querySelector(id){return actions[id]??={}}});
const document={createElement:el,getElementById:()=>null,hidden:true,querySelector:()=>null,documentElement:el(),
 body:el(),head:{appendChild(n){scripts.push(n.src)}},get cookie(){return '_ga=1; _clck=abc; game=123'},set cookie(v){cookies.push(v)}};
const handlers=[];
const ctx={setInterval(){},setTimeout(){},clearInterval(){},
 __tcfapi(_,v,fn){fn({gdprApplies:false},true)},message(e){handlers.forEach(fn=>fn(e))},addEventListener(name,fn){if(name==='message')handlers.push(fn)},URL,URLSearchParams,document,location:{search,hostname:'www.bloomiesgarden.com',origin:'https://www.bloomiesgarden.com',pathname:'/',reload(){reload=true}},localStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)}};
ctx.window=ctx;vm.runInNewContext(src,ctx);
ctx.document.querySelector=()=>game;
vm.runInNewContext(fs.readFileSync(new URL('../public/bloomies-insights.js',import.meta.url),'utf8'),ctx);return {actions,scripts,cookies,ctx,reloaded:()=>reload};
}
let a=run();assert.equal(a.scripts.length,0);
a.actions['#bc-reject'].onclick();a=run();assert.equal(a.scripts.length,0);
a.ctx.bloomiesCookieSettings();a.actions['#bc-accept'].onclick();
const tags=['https://www.googletagmanager.com/gtag/js?id=G-K3Z3GJ061L','https://www.clarity.ms/tag/101axtbh728'];
assert.deepEqual(a.scripts,tags);a=run();assert.deepEqual(a.scripts,tags);
assert.equal(a.ctx.clarity.q[0][1].ad_Storage,'denied');
a.ctx.bloomiesCookieSettings();a.actions['#bc-reject'].onclick();assert(a.reloaded());
assert(a.cookies.length && !a.cookies.some(v=>v.startsWith('game=')));assert.equal(run().scripts.length,0);
console.log('Passed: default, decline, opt-in, reload, withdrawal');

function allow(){store.set('bloomies.cookies.v2',JSON.stringify({stats:true,until:Date.now()+10000}))}
allow();
for(const network of ['instagram','tiktok','youtube']){
 const result=run('?src='+network+'&private=123');
 assert.equal(result.ctx.dataLayer[2][2].page_location,'https://www.bloomiesgarden.com/?utm_source='+network+'&utm_medium=social&utm_campaign=bloomies_garden');
 assert.equal(result.ctx.clarity.q[1][2],network);
}
assert.equal(run('?utm_source=musta_qa&utm_medium=test&secret=abc').ctx.dataLayer[2][2].page_location,'https://www.bloomiesgarden.com/?utm_source=musta_qa&utm_medium=test');
console.log('Passed: platform attribution, Clarity labels and query filtering');

const bio=run('?src=instagram&utm_source=ig&utm_medium=social&utm_content=link_in_bio&fbclid=private');
assert.equal(bio.ctx.dataLayer[2][2].page_location,'https://www.bloomiesgarden.com/?utm_source=instagram&utm_medium=social&utm_campaign=bloomies_garden&utm_content=link_in_bio');
console.log('Passed: Instagram bio redirect and click ID removal');

bio.ctx.document.querySelector=()=>game;
const round={origin:'https://bloomies.mustacreations.workers.dev',source:game.contentWindow,data:{type:'bloomies:round',phase:'start'}};
const events=[];
bio.ctx.clarity=(kind,name)=>events.push([kind,name]);
bio.ctx.message({...round,source:{}});
bio.ctx.message({...round,origin:'https://example.org'});
bio.ctx.message(round);
round.data.phase='replay';
bio.ctx.message(round);
store.clear();bio.ctx.bloomiesAnalytics=false;
bio.ctx.message(round);
assert.deepEqual(events,[['event','game_start'],['event','game_replay']]);
allow();
const testRun=run('?src=tiktok');
testRun.ctx.document.querySelector=()=>game;
const startAt=testRun.ctx.dataLayer.length;
const tracking=msg=>testRun.ctx.message({...round,data:msg});
tracking({type:'bloomies:round',mode:'classic',phase:'start'});
tracking({type:'bloomies:milestone',merges:1});
tracking({type:'bloomies:milestone',merges:2});
tracking({type:'bloomies:milestone',merges:3});
store.clear();testRun.ctx.bloomiesAnalytics=false;
tracking({type:'bloomies:milestone',merges:1});
assert.deepEqual(Array.from(testRun.ctx.dataLayer.slice(startAt),a=>a[1]),['game_start','first_merge','three_merges']);

const activity={type:'bloomies:activity',mode:'classic',name:'minigame_enter',minigame:'four'};
const before=testRun.ctx.dataLayer.length;
tracking(activity); // consent withdrawn
testRun.ctx.bloomiesAnalytics=true;
testRun.ctx.message({...round,data:activity,source:{}});
testRun.ctx.message({...round,data:activity,origin:'https://example.org'});
tracking({...activity,minigame:'bad'});
tracking({...activity,name:'minigame_complete',outcome:'unknown'});
tracking({...activity,name:'custom'});
assert.equal(testRun.ctx.dataLayer.length,before);
tracking(activity);
tracking({...activity,name:'minigame_complete',outcome:'draw'});
tracking({...activity,name:'minigame_error'});
tracking({...activity,name:'minigame_skip'});
assert.deepEqual(Array.from(testRun.ctx.dataLayer.slice(before),e=>e[2].outcome),[undefined,'draw','error','skip']);
assert(testRun.ctx.clarity.q.some(e=>e[1]==='four_draw'));
testRun.ctx.clarity=undefined; // Google-only consent
tracking({type:'bloomies:activity',name:'game_over',mode:'wild'});
assert.equal(testRun.ctx.dataLayer.at(-1)[1],'game_over');
console.log('Passed: verified iframe, lifecycle, Google-only and revoked consent');
