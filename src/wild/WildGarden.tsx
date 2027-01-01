import { meta } from './vinesAndHybrids';
import { dot, gameOver, useScene } from '../game/insights';
import { ShareCardModal } from '../components/ShareCardModal';
import { GardenScene } from '../components/GardenScene';
import { notifyBlogRound } from '../game/blogRound';
import { useEffect, useRef, useState } from 'react';
import { Coins, Flower2, Pause, ChevronLeft, CloudRain, Sun } from 'lucide-react';
import { BeeIcon } from '../components/BeeIcon';
import { RainOffer } from '../components/RainOffer';
import { AdBreakOverlay } from '../components/AdBreakOverlay';
import { portalAds, type AdBreakPreviewState } from '../game/ads';
import { getPlaygamaState, isPlaygamaMode, usePlaygamaState } from '../game/playgama';
import { VolumeControl } from "../components/VolumeControl";
import { soundEngine } from '../game/sound';
import { loadProgress } from '../game/storage';
import { FlowerThumbnail } from '../components/FlowerThumbnail';
import { WildRun, owned, type Snapshot } from './run';
import { recipes } from './vinesAndHybrids';
import { FLOWER_STAGES } from '../game/flowers';
import { render } from './render';
import { W, type Point } from './wildConfig';
import { DraftModal } from './DraftModal';
import { WildHudBadges } from './WildHudBadges';
import './wild.css';

export function attach(canvas:HTMLCanvasElement,run:WildRun,visible=()=>true){
  const c=canvas.getContext('2d')!;
  const ratio=Math.min(2,window.devicePixelRatio||1);
  canvas.width=420*ratio;canvas.height=600*ratio;c.scale(ratio,ratio);
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const events=new AbortController(),options={signal:events.signal};
  let gesture:{id:number;point:Point;phase:string}|undefined;
  function pointer(e:PointerEvent){
    if(e.isPrimary===false || (e.type==='pointerdown' && e.button>0))return;
    if(portalAds.busy||getPlaygamaState().paused||run.paused||(!run.canPlay&&!run.fever))return;
    const rect=canvas.getBoundingClientRect();
    const p={x:(e.clientX-rect.left)*420/rect.width,y:(e.clientY-rect.top)*600/rect.height};
    const a=run.field,world={x:a.mid+(p.x-210)*a.zoom,y:590+(p.y-590)*a.zoom};
    const start=e.type==='pointerdown';
    if(start){
      if(gesture||e.button!==0)return;
      canvas.setPointerCapture(e.pointerId);canvas.focus({preventScroll:true});
      gesture={id:e.pointerId,phase:run.phase,point:p};
    }
    if(gesture&&gesture.id!==e.pointerId)return;
    if(!gesture&&e.type!=='pointermove')return;
    if(gesture&&gesture.phase!==run.phase){gesture=undefined;return}
    if(run.fever&&gesture)run.fever.slice(gesture.point,p,start);
    else if(run.canPlay)run.aim=a.aim(world.x,run.radius(run.current));
    if(gesture)gesture.point=p;
    if(e.type==='pointerup'){
      gesture=undefined;
      if(run.canPlay){if(run.power)run.target(world);else run.drop()}
    }
  }
  for(const event of ['pointerdown','pointermove','pointerup'] as const)canvas.addEventListener(event,pointer,options);
  function cancel(e:PointerEvent){
    if(gesture?.id===e.pointerId)gesture=undefined;
  }
  canvas.addEventListener('pointercancel',cancel,options);
  canvas.addEventListener('lostpointercapture',cancel,options);
  window.addEventListener('blur',()=>{gesture=undefined},options);
  window.addEventListener('keydown',e=>{
    if(!visible())return;
    const key=e.key.toLowerCase();
    if(document.getElementById('share-bloomies')||portalAds.busy||getPlaygamaState().paused||e.ctrlKey||e.altKey||e.metaKey)return;
    if(import.meta.env.DEV){
      if(e.shiftKey&&['d','v','f','p'].includes(key)){if(!e.repeat)WildRun.debug(run,key);return}
    }
    if(run.phase==='draft'){if(!e.repeat)run.choose(Number(key)-1);return}
    if(key==='p'||(key==='escape'&&!isPlaygamaMode())){if(!e.repeat){if(!run.paused)portalAds.manualPause();run.pause()}gesture=undefined;return}
    if(!run.canPlay)return;
    if(key==='arrowleft'||key==='arrowright'){
      run.aim=run.field.aim(run.aim+(key==='arrowleft'?-14:14),run.radius(run.current));
      canvas.focus({preventScroll:true});e.preventDefault();
    }
    if((key===' '||key==='enter')&&!(e.target instanceof HTMLButtonElement)){
      e.preventDefault();if(!e.repeat)run.drop();
    }
  },options);
  document.addEventListener('visibilitychange',()=>{
    gesture=undefined;if(document.hidden&&!run.paused)run.pause();
  },options);
  let last=performance.now(),frame=0;
  function loop(now:number){
    if(!visible()){gesture=undefined;last=now;frame=requestAnimationFrame(loop);return}
    const phase=run.phase;
    if(portalAds.busy||getPlaygamaState().paused)gesture=undefined;
    else run.tick(now-last);
    last=now;
    if(run.paused||phase!==run.phase)gesture=undefined;
    if(!run.paused&&run.phase!=='draft')render(c,run,reduced);
    if(run.phase==='gameover'){events.abort();return}
    frame=requestAnimationFrame(loop);
  }
  frame=requestAnimationFrame(loop);
  return ()=>{cancelAnimationFrame(frame);events.abort();run.destroy()};
}

export function WildGarden({onExit,visible=true}:{onExit:()=>void;visible?:boolean}){
  const shown=useRef(visible);
  shown.current=visible;
  const [sharing,setSharing]=useState(false);
  const [progress]=useState(loadProgress);
  const [iteration,replay]=useState(0);
  const canvas=useRef<HTMLCanvasElement>(null);
  const game=useRef<WildRun|null>(null);
  const [s,update]=useState<Snapshot>();
  const playgama=usePlaygamaState();
  const [ad,setAd]=useState<AdBreakPreviewState>();
  const lastAdRun=useRef<WildRun|null>(null);
  const lastStart = useRef(-1);
  const lastOver = useRef<WildRun | null>(null);
  useScene('wild', () => {
    const run = game.current;
    if (!run) return;
    const { mid, zoom } = run.field;
    const dots = [];
    for (const body of run.bodies.values()) {
      dots.push(dot((body.position.x-mid)/zoom+210, (body.position.y-590)/zoom+590,
        (body.circleRadius || 20)/zoom, meta(body).stage));
      if (dots.length >= 80) break;
    }
    return { view: 'wild', phase: run.paused ? 'PAUSED' : run.phase, dots };
  }, visible);
  const bonusRun=useRef(-1);
  async function bonusReplay(){
    const current=game.current;
    if(!current||current.phase!=='gameover'||!await portalAds.showRewardedAd('bonus_coins'))return;
    if(game.current!==current)return;
    bonusRun.current=iteration+1;
    replay(iteration+1);
  }
  useEffect(()=>{
    if(!visible)return;
    portalAds.setPreviewListener(setAd);
    return ()=>portalAds.setPreviewListener(null);
  },[visible]);
  const playgamaActive=playgama.active;
  const playgamaTouch=playgamaActive&&(playgama.deviceType==='mobile'||playgama.deviceType==='tablet');
  useEffect(()=>{
    if (lastStart.current !== iteration) {
      lastStart.current = iteration;
      notifyBlogRound('wild', game.current?.phase === 'gameover', progress.adsRemoved);
    }
    portalAds.beginRound();
    const run=new WildRun(owned(progress.selectedSkin,progress.unlockedSkins),update,
      type=>{if(type==='rain')portalAds.powerBreak(type,progress.adsRemoved)});
    if(iteration===bonusRun.current)run.coins=50;
    game.current=run;update(run.snapshot());
    return attach(canvas.current!,run,()=>shown.current);
  },[iteration,progress]);
  useEffect(()=>{
    if(!playgamaActive)return;
    soundEngine.setPlatformAudioEnabled(playgama.audioEnabled);
    soundEngine.setPlatformPaused(playgama.paused);
    soundEngine.startMusic();
  },[playgamaActive,playgama.audioEnabled,playgama.paused]);
  // Platform pauses freeze the frame loop separately from the player's pause.
  const blocked=playgama.paused||!!ad?.active;
  useEffect(()=>{
    soundEngine.setPause('wild',visible&&!!s?.paused);
    return ()=>soundEngine.setPause('wild',false);
  },[visible,s?.paused]);
  useEffect(()=>{
    if(!visible)return;
    const frame=requestAnimationFrame(()=>soundEngine.startRound('wild'));
    return ()=>cancelAnimationFrame(frame);
  },[visible,iteration]);
  const active=!blocked&&!!s&&!s.paused&&s.phase!=='gameover'&&s.phase!=='draft';
  useEffect(()=>{
    if(!visible)return;
    if(active)portalAds.gameplayStart();else portalAds.gameplayStop();
    return ()=>portalAds.gameplayStop();
  },[active,visible]);
  const over=s?.phase==='gameover';
  useEffect(()=>{
    const current=game.current;
    if (over && current?.phase === 'gameover' && lastOver.current !== current) {
      lastOver.current = current;
      gameOver('wild');
    }
    // On replay the previous snapshot can outlive its run by one React commit.
    if(!over||!playgamaActive||!current||current.phase!=='gameover'||lastAdRun.current===current||!portalAds.isInterstitialAvailable())return;
    lastAdRun.current=current;
    void portalAds.showInterstitialAd();
  },[over,playgamaActive,iteration]);
  return <><main className="safe-area-page wild-page">
    <GardenScene skin={owned(progress.selectedSkin,progress.unlockedSkins)} />
    {ad&&<AdBreakOverlay preview={ad}/>}
    <section className="wild-layout" inert={blocked}>
      <header>
        <div className="wild-row wild-nav">
          <button aria-label="Back to gardens" onClick={onExit}><ChevronLeft size={19}/>Gardens</button>
          <h1>Wild Garden</h1>
          <VolumeControl />
          <button disabled={!active} aria-label="Pause" onClick={()=>{portalAds.manualPause();game.current?.pause()}}><Pause size={17}/></button>
        </div>
        {s&&<>
          <div className="wild-row wild-score">
            <span>Score <strong>{s.score}</strong>{s.chain>1?' ×'+s.chain:''}</span>
            <span style={{color:'#694098'}}><Coins size={17} color="#8853b3" aria-label="Wild coins"/> {s.coins} Wild</span>
            <span>Next {s.nextCurse?<Flower2 size={25} color="#52264a" aria-label="Black Rose"/>:<FlowerThumbnail stage={s.next} size={32}/>}</span>
          </div>
          <WildHudBadges key={iteration} state={s}/>
        </>}
      </header>
      <section className="wild-frame">
        <canvas ref={canvas} tabIndex={0} aria-label={playgamaTouch?'Wild Garden. Drag to aim and release to drop. Use the Pause button to pause.':'Wild Garden. Aim with arrows and drop with Space. Pause with P.'}/>
        {s?.phase==='draft'&&<DraftModal hand={s.hand} choose={i=>game.current?.choose(i)}/>}
        {s&&(over||s.paused)&&<div className="wild-dialog wild-break" role="dialog" aria-label={over?'Game over':'Paused'}>
          <small>WILD GARDEN · LOCAL RECORDS</small>
          <h2>{over?'Garden full!':'Paused'}</h2>
          <strong>{s.score} points · Best {Math.max(s.score,s.record.best)}</strong>
          <p>Best arena {s.record.arena}/4 · Hybrids {s.record.discoveries.length}/3</p>
          {s.record.discoveries.length>0&&<p>{s.record.discoveries.join(' · ')}</p>}
          {!over&&<p>{s.phase==='supernova_fever'?'Swipe or tap gold orbs to raise your multiplier. Stop pests before they reach the Lotus.':
            'Match twins to grow. Nearby twins sprout vines. Hit a Daisy with a fast Marigold to make a Snapdragon. Match two Golden Lotuses to start Fever.'}</p>}
          {!over&&!playgamaTouch&&<p style={{opacity:.7,fontSize:12}}>{playgamaActive?'Press P to resume':'Press P or Esc to resume'}</p>}
          {!over&&<button onClick={()=>game.current?.pause()}>Resume</button>}
          {!over&&s.drops>0&&<RainOffer claimed={s.rainClaimed} grant={()=>game.current?.grantRain()}/>}
          {<button onClick={()=>setSharing(true)}>Share Bloom</button>}
          <button onClick={()=>replay(n=>n+1)}>{over?'Play again':'Restart'}</button>
          {over&&playgamaActive&&portalAds.isRewardedAvailable()&&
            <button disabled={blocked} onClick={bonusReplay}>Watch ad · Replay with 50 Wild coins</button>}
          <button onClick={onExit}>All gardens</button>
        </div>}
      </section>
      <footer>
        {s&&(['rain','bee','sunshine'] as const).map((key,i)=>{
          const Icon=[CloudRain,BeeIcon,Sun][i];
          const offer=!s.stock[key]&&portalAds.websiteAds&&!progress.adsRemoved;
          return <button key={key} aria-pressed={s.power===key}
            disabled={!active||s.phase!=='playing'||(!offer&&!s.stock[key]&&s.coins<W.refill)}
            onClick={()=>{
              const run=game.current;
              if(!run||portalAds.busy||!run.canPlay)return;
              if(offer&&run.power!==key){
                portalAds.offerRefill(key,()=>run.refillEmpty(key),
                  run.coins>=W.refill?()=>run.activate(key):undefined,'Use '+W.refill+' coins');
                return;
              }
              run.activate(key);
              if(key!=='rain'&&run.power===key)portalAds.powerBreak(key,progress.adsRemoved);
            }}>
            <Icon size={16}/>{['Rain','Bee','Sunshine'][i]} {s.stock[key]||(offer?'Refill':<><Coins size={13}/>{W.refill}</>)}
          </button>
        })}
      </footer>
    </section>
    <aside className="hybrid-guide">
      <h2>Wild hybrids</h2>
      <p>Drop one bloom onto its partner at speed. Allow six seconds between hybrids.</p>
      {recipes.map(([a,b,name]) => <div className="recipe" key={name}>
        <div aria-hidden="true"><FlowerThumbnail stage={a} size={48}/>+<FlowerThumbnail stage={b} size={48}/></div>
        <div><strong>{name}</strong><small>{FLOWER_STAGES[a].name} + {FLOWER_STAGES[b].name}</small></div>
        <p>{name === 'Snapdragon' ? 'Eats nearby Seeds and Sprouts.' : name === 'Thorn Bomb' ?
          'Clears up to four nearby blooms on impact once armed.' : 'Pulls small blooms toward their twins.'}</p>
      </div>)}
    </aside>
  </main>
    {s&&<ShareCardModal open={sharing} score={s.score} mode="wild" bestStage={game.current?.highest??0}
      maxCombo={1} arena={s.level} onClose={()=>setSharing(false)}/>}
  </>;
}
