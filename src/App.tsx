import { flight, gardenPulse } from './beyond/flight';
import { sites } from './beyond/sites';
import { DAILY_BEDS, countBits, RAIN_COST, balance, collectRain, discover, trailFor, type Discovery } from './beyond/quests';
import { Beyond } from './beyond/Beyond';
import { GardenScene } from './components/GardenScene';
import { notifyBlogRound, notifyBlogMilestone } from './game/blogRound';
import { WildGarden } from './wild/WildGarden';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Calendar,
  CloudRain,
  Coins,
  Palette,
  Pause,
  Play,
  RotateCcw,
  Share2,
  Sparkles,
  Sun,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { RainOffer } from './components/RainOffer';
import { AdBreakOverlay } from './components/AdBreakOverlay';
import { BeeIcon } from './components/BeeIcon';
import { BloomiesCanvas, BloomiesCanvasHandle } from './components/BloomiesCanvas';
import { CollectionBookModal } from './components/CollectionBookModal';
import { EvolutionWheel } from './components/EvolutionWheel';
import { FlowerThumbnail } from './components/FlowerThumbnail';
import { LeaderboardModal } from './components/LeaderboardModal';
import { PotSkinsModal } from './components/PotSkinsModal';
import { ShareCardModal } from './components/ShareCardModal';
import { AdBreakPreviewState, portalAds } from './game/ads';
import { checkIn, isSpecial, reward as loginReward, season } from './game/season';
import { missions, getTodayDateKey } from './game/daily';
import { FLOWER_STAGES, POT_SKINS, POWER_UP_META } from './game/flowers';
import {
  addLocalScore,
  clampScoreRecord,
  isGlobalLeaderboardEnabled,
  sanitizePlayerName,
  submitGlobalScore, mockScores,
} from './game/leaderboard';
import {
  markGameReady,
  setGameLoadingProgress,
  usePlaygamaState,
} from './game/playgama';
import { hasGardenMusic, soundEngine } from './game/sound';
import { loadProgress, saveProgress, STORAGE_KEY } from './game/storage';
import {
  GameMode,
  GameState,
  HudSnapshot,
  LeaderboardMode,
  PlayerProgress,
  PotSkinId,
  PowerUpType,
  ScoreRecord,
} from './game/types';

const INITIAL_HUD: HudSnapshot = {
  score: 0,
  combo: 1,
  maxCombo: 1,
  highestStage: 0,
  nextStage: 0,
  queuedStage: 1,
  dangerSeconds: 0,
  isDanger: false,
  dropCount: 0,
  mergesThisRun: 0,
};

type SubmitStatus = 'local' | 'submitting' | 'posted' | 'error';

interface LastRunState {
  record: ScoreRecord;
  status: SubmitStatus;
  rank?: number;
}

export default function App() {
  const playgama = usePlaygamaState();

  // Required startup order on Playgama: after Bridge initialization and the
  // game's first render, report 100% loading and send `game_ready` once the
  // first playable frame (title menu) is actually on screen.
  useEffect(() => {
    if (!playgama.active) return;
    let cancelled = false;
    const announceReady = () => {
      // Text can render with fallback fonts; do not stall game_ready on web fonts.
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          if (cancelled) return;
          setGameLoadingProgress(100);
          markGameReady();
        });
      });
    };
    void announceReady();
    return () => {
      cancelled = true;
    };
  }, [playgama.active]);

  // Interface click SFX for every garden (Playgama build uses real compressed audio files).
  useEffect(() => {
    if (!playgama.active) return;
    const onClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('button, [role="button"], a')) soundEngine.playUiClick();
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, [playgama.active]);

  const [garden, setGarden] = useState<GameMode>('classic');
  return <>
    {playgama.sessionOnly && <div role="status" className="fixed bottom-1 left-1/2 z-50 -translate-x-1/2 rounded-xl bg-white px-3 py-1 text-center text-xs pointer-events-none">
      Saves unavailable. Progress lasts until you reload.
    </div>}
    <StandardGarden wild={garden==='wild'} onWild={()=>setGarden('wild')} onReturn={()=>setGarden('classic')}/>
  </>;
}

function StandardGarden({ wild,onWild,onReturn }: { wild:boolean;onWild:()=>void;onReturn:()=>void }) {
  const [visitedWild,setVisitedWild]=useState(false);
  const [peek,setPeek]=useState<PowerUpType|null>(null);
  const [supply,setSupply]=useState<PowerUpType>();
  const focusBoard=()=>requestAnimationFrame(()=>document.querySelector<HTMLElement>('.playfield-frame canvas[aria-label]:not([hidden]), .visit-title')?.focus({preventScroll:true}));
  const enterWild=()=>{setVisitedWild(true);onWild()};

  const [visit,setVisit]=useState<import('./beyond/Beyond').Visit|null>(null);
  const warmGarden=()=>{
    const connection = (navigator as Navigator & {connection?:{saveData?:boolean}}).connection;
    if (connection?.saveData) return;
    void import('./beyond/world').catch(()=>{});};
  const openGarden=(fromShop: boolean | object=false)=>{
    if((gameFrozen && fromShop!==true)||!canvasRef.current)return;
    setPeek(null);
    setTrailNotice('');
    const board=canvasRef.current.visit();
    const rect=board.width?board:document.querySelector('.playfield-frame')!.getBoundingClientRect();
    setVisit({rect,unseen:progress.unseen||[],species:[...new Set(progress.unlockedStages.filter(i=>Number.isInteger(i)&&i>=0&&i<11))]});
  };
  const [trailNotice,setTrailNotice]=useState('');
  useEffect(()=>{
    if(!trailNotice)return;
    const timer=setTimeout(()=>setTrailNotice(''),3500);
    return ()=>clearTimeout(timer);
  },[trailNotice]);
  const leavePot = useCallback(() => {
    setVisit(null);
    focusBoard();
  }, []);
  const canvasRef = useRef<BloomiesCanvasHandle | null>(null);
  const playgama = usePlaygamaState();
  const playgamaActive = playgama.active;
  const playgamaTouch =
    playgamaActive && (playgama.deviceType === 'mobile' || playgama.deviceType === 'tablet');
  const platformPaused = playgamaActive && playgama.paused;

  const [progress, setProgress] = useState<PlayerProgress>(() => loadProgress());
  const [gameState, setGameState] = useState<GameState>('TITLE_MENU');
  const [mode, setMode] = useState<LeaderboardMode>('classic');
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [activePowerUp, setActivePowerUp] = useState<PowerUpType | null>(null);
  const [usedSecondChance, setUsedSecondChance] = useState(false);
  const [usedDoubleCoins, setUsedDoubleCoins] = useState(false);

  const [showCollection, setShowCollection] = useState(false);
  const [showPots, setShowPots] = useState(false);
  const [showShare, setShowShare] = useState(false);
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [leaderboardMode, setLeaderboardMode] = useState<LeaderboardMode>('classic');
  const [leaderboardHighlightTs, setLeaderboardHighlightTs] = useState<number | null>(null);
  const [lastRun, setLastRun] = useState<LastRunState | null>(null);
  const [todayKey, setTodayKey] = useState(() => getTodayDateKey());
  const [discoveryBanner, setDiscoveryBanner] = useState<number | null>(null);
  const [rainClaimed, setRainClaimed] = useState(false);
  const [guided, setGuided] = useState(false);
  const seen=useCallback((stages:number[])=>setProgress(p=>p.unseen?.length?{...p,unseen:p.unseen.filter(i=>!stages.includes(i))}:p),[]);
  const [landed,setLanded]=useState(0);
  const dayTrail=trailFor(progress,todayKey);
  const pending=Math.floor(balance(progress)/RAIN_COST);
  const watered = countBits(dayTrail.pollen);
  const freeRain = watered < DAILY_BEDS || pending > 0;
  const gardenGoal = pending ? '+' + pending + ' Rain ready'
    : watered === DAILY_BEDS ? 'Water again tomorrow'
    : watered ? watered + '/3 watered' : 'Water 3 for Rain';
  const newBloom=progress.unseen?.at(-1);
  const landmark=sites.find(s=>progress.unseen?.includes(s.stage));
  const onDiscovery=useCallback((item:Discovery)=>{
    const day=getTodayDateKey();
    setTodayKey(day);
    transactGarden(day,item);
  },[]);
  const [reward, setReward] = useState(0);
  const count = progress.mission?.day === todayKey ? progress.mission.count : 0;
  const nextMission = missions.find(m => m.goal > count);
  const lastCount = useRef(count);
  useEffect(() => {
    const prize = missions.find(m => m.goal > lastCount.current && m.goal <= count);
    lastCount.current = count;
    if (prize) setReward(prize.bonus);
  }, [count]);
  useEffect(() => {
    if (!reward) return;
    const timer = setTimeout(() => setReward(0), 2300);
    return () => clearTimeout(timer);
  }, [reward]);
  const [runCoinsEarned, setRunCoinsEarned] = useState(0);
  const [adPreview, setAdPreview] = useState<AdBreakPreviewState>({
    active: false,
    kind: 'rewarded',
    placementLabel: '',
    secondsLeft: 0,
  });
  // Rewarded-ad buttons only make sense where a real ad SDK exists (portal builds).
  const [adsAvailable, setAdsAvailable] = useState(false);

  const lastHappyComboRef = useRef(0);
  const runDateRef = useRef(todayKey);
  const runIdRef = useRef(0);
  const progressRef = useRef(progress);
  progressRef.current = progress;
  function transactGarden(day:string,item?:Discovery){
    const commit=()=>{
      const latest=loadProgress();
      const current=progressRef.current;
      const base=(latest.rewardRevision??0)>(current.rewardRevision??0)?latest:current;
      const next=item?discover(base,day,item):collectRain(base);
      if(next===base)return;
      next.rewardRevision=(base.rewardRevision??0)+1;
      const extra=next.powerUps.rain-base.powerUps.rain;
      progressRef.current=next;
      saveProgress(next);
      setProgress(p=>({...p,trail:next.trail,pollen:next.pollen,rewardRevision:next.rewardRevision,powerUps:{...p.powerUps,rain:next.powerUps.rain}}));
      if(extra>0){
        setLanded(extra);
        setTrailNotice('+' + extra + ' Rain saved · Use when ready');
        setPeek(null);
      }else soundEngine.playPowerUp('sunshine');
    };
    if(!playgamaActive && navigator.locks)void navigator.locks.request(STORAGE_KEY,commit);
    else commit();
  }
  useEffect(()=>{
    if(playgamaActive)return;
    const sync=(event:StorageEvent)=>{
      if(event.key!==STORAGE_KEY||!event.newValue)return;
      const incoming=loadProgress();
      if((incoming.rewardRevision??0)>(progressRef.current.rewardRevision??0)){
        setProgress(p=>({...p,trail:incoming.trail,pollen:incoming.pollen,rewardRevision:incoming.rewardRevision,powerUps:{...p.powerUps,rain:incoming.powerUps.rain}}));
      }
    };
    window.addEventListener('storage',sync);
    return ()=>window.removeEventListener('storage',sync);
  },[playgamaActive]);
  const eligible=gameState==='PLAYING' && !wild && !visit && !platformPaused && !showPots && !showCollection && !showShare && !showLeaderboard && !adPreview.active;
  useEffect(()=>{
    if(eligible && pending)transactGarden(todayKey);
  },[eligible,pending,todayKey]);
  const lastRain=useRef(progress.powerUps.rain);
  useEffect(()=>{
    const depleted=lastRain.current>0 && !progress.powerUps.rain;
    lastRain.current=progress.powerUps.rain;
    if(!eligible)return;
    if(landed){
      const cancel=flight(null,'.play-hud .enter-pot','.play-dock-btn',false);
      const timer=setTimeout(()=>setLanded(0),1450);
      return ()=>{cancel();clearTimeout(timer);setLanded(0)};
    }
    if(depleted && freeRain && !hud.isDanger)return flight(null,'.play-dock-btn','.play-hud .enter-pot',false);
  },[landed,eligible,progress.powerUps.rain]);


  useEffect(() => {
    setProgress(p => checkIn(p,todayKey));
  }, [todayKey]);

  // Keep the daily key fresh if the page stays open past midnight (tab focus / every minute).
  useEffect(() => {
    const refreshDateKey = () => {
      const next = getTodayDateKey();
      setTodayKey((cur) => (cur === next ? cur : next));
    };
    const interval = window.setInterval(refreshDateKey, 60_000);
    window.addEventListener('focus', refreshDateKey);
    document.addEventListener('visibilitychange', refreshDateKey);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', refreshDateKey);
      document.removeEventListener('visibilitychange', refreshDateKey);
    };
  }, []);

  useEffect(() => {
    if(wild)return;
    portalAds.setPreviewListener(setAdPreview);
    portalAds
      .init()
      .then(() => setAdsAvailable(portalAds.isRewardedAvailable()))
      .catch(() => setAdsAvailable(false));
    return () => portalAds.setPreviewListener(null);
  }, [wild]);

  useEffect(() => {
    soundEngine.setSettings(progress.soundEnabled, progress.hapticsEnabled);
    saveProgress(progress);
  }, [progress]);

  // Playgama platform audio/pause state and real background music (Playgama build only).
  useEffect(() => {
    if (!playgamaActive) return;
    soundEngine.setPlatformAudioEnabled(playgama.audioEnabled);
    soundEngine.setPlatformPaused(playgama.paused);
    soundEngine.startMusic();
  }, [playgamaActive, playgama.audioEnabled, playgama.paused]);

  useEffect(() => {
    if (!playgamaActive) return;
    // Autoplay policies: unlock/resume the BGM on the first user interaction.
    const unlock = () => soundEngine.startMusic();
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock);
    window.addEventListener('touchstart', unlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      window.removeEventListener('touchstart', unlock);
    };
  }, [playgamaActive]);

  // Any modal, ad break, or platform pause freezes the garden so nothing moves behind overlays.
  const gardenOverlayOpen =
    wild || !!visit || showCollection || showPots || showShare || showLeaderboard || adPreview.active;
  const gameFrozen = gardenOverlayOpen || platformPaused;

  // Signal active gameplay to the portal SDK
  useEffect(() => {
    if(wild)return;
    const isActivelyPlaying = gameState === 'PLAYING' &&
      (!gameFrozen || (!!visit && !platformPaused && !adPreview.active));
    if (isActivelyPlaying) {
      portalAds.gameplayStart();
    } else {
      portalAds.gameplayStop();
    }
  }, [gameState, gameFrozen, visit, platformPaused, adPreview.active,wild]);

  // Keyboard pause/resume: P or Escape toggles pause during a run.
  // (Open modals handle their own Escape key and mark the event as handled.)
  // Playgama reserves Escape for the browser, so that build only binds P.
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.repeat || gardenOverlayOpen || platformPaused || portalAds.busy) return;
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) {
        return;
      }
      const key = event.key.toLowerCase();
      if (key === 'p' || (key === 'escape' && !playgamaActive)) {
        if (gameState === 'PLAYING') {
          event.preventDefault();
          portalAds.manualPause();
          setGameState('PAUSED');
        } else if (gameState === 'PAUSED') {
          event.preventDefault();
          setGameState('PLAYING');
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [gameState, gardenOverlayOpen, platformPaused, playgamaActive]);

  // Trigger portal happytime on big combos (x4+)
  useEffect(() => {
    if (hud.combo >= 4 && hud.combo > lastHappyComboRef.current) {
      lastHappyComboRef.current = hud.combo;
      portalAds.happyTime();
    } else if (hud.combo <= 1) {
      lastHappyComboRef.current = 0;
    }
  }, [hud.combo]);

  const activeSkin = useMemo(
    () => POT_SKINS.find((s) => s.id === progress.selectedSkin) || POT_SKINS[0],
    [progress.selectedSkin]
  );

  // Keep one live Matter world per puzzle mode. Only numeric records persist on reload.
  const parked=useRef(new Map<LeaderboardMode,{restore:()=>void;day:string;coins:number;second:boolean;claimed:boolean;teach:boolean}>());
  const playingRef=useRef(false);
  const changeMode=(target:LeaderboardMode)=>{
    if(playingRef.current && mode===target){
      setGameState('PLAYING');focusBoard();return;
    }
    if(playingRef.current && canvasRef.current){
      parked.current.set(mode,{restore:canvasRef.current.park(),day:runDateRef.current,coins:runCoinsEarned,second:usedSecondChance,claimed:rainClaimed,teach:guided});
    }
    const old=parked.current.get(target);
    parked.current.delete(target);
    if(!old){
      void startNewRun(target);
    }else{
      runIdRef.current++;
      runDateRef.current=old.day;
      playingRef.current=true;
      setMode(target);setGameState('PLAYING');setActivePowerUp(null);
      setLastRun(null);setUsedDoubleCoins(false);setUsedSecondChance(old.second);
      setRainClaimed(old.claimed);setGuided(old.teach);setRunCoinsEarned(old.coins);
      setReward(0);setTrailNotice('');setDiscoveryBanner(null);
      playingRef.current=false;
      old.restore();
      playingRef.current=true;
    }
    focusBoard();
  };
  const updateScore=useCallback((next:HudSnapshot)=>{
    setHud(next);
    const day=runDateRef.current;
    if(!playingRef.current || !next.score)return;
    const p=progressRef.current;
    const daily=mode==='daily';
    if(next.score<=p.bestScore && next.maxCombo<=p.bestCombo && (!daily || next.score<=(p.dailyBestByDate[day]||0)))return;
    setProgress(prev=>({...prev,bestScore:Math.max(prev.bestScore,next.score),bestCombo:Math.max(prev.bestCombo,next.maxCombo),
      dailyBestByDate:daily?{...prev.dailyBestByDate,[day]:Math.max(prev.dailyBestByDate[day]||0,next.score)}:prev.dailyBestByDate}));
  },[mode]);
  const startNewRun = useCallback(
    async (targetMode: LeaderboardMode, allowInterstitial = false) => {
      notifyBlogRound(targetMode, allowInterstitial, progress.adsRemoved);
      // Playgama interstitials are requested once at the game-over break
      // (handleGameOver), never a second time on Play Again.
      if (portalAds.getPlatform() !== 'playgama' && adsAvailable && allowInterstitial && !progress.adsRemoved && progress.gameOversSinceAd >= 3) {
        await portalAds.showInterstitialAd();
        setProgress((prev) => ({ ...prev, gameOversSinceAd: 0 }));
      }
      const runDateKey = getTodayDateKey();
      runDateRef.current = runDateKey;
      if (runDateKey !== todayKey) setTodayKey(runDateKey);
      runIdRef.current += 1;
      playingRef.current=true;
      setMode(targetMode);
      setActivePowerUp(null);
      setUsedSecondChance(false);
      setUsedDoubleCoins(false);
      setRunCoinsEarned(0);
      setDiscoveryBanner(null);
      setLastRun(null);
      setLeaderboardHighlightTs(null);
      const teach = targetMode === 'classic' && progressRef.current.totalMerges === 0;
      portalAds.beginRound();
      setRainClaimed(false);
      setReward(0);
      setGuided(teach);
      canvasRef.current?.resetRun(targetMode, teach);
      setGameState('PLAYING');
    },
    [adsAvailable, progress.adsRemoved, progress.gameOversSinceAd, todayKey]
  );

  const origin=useRef(new Map<number,{x:number;y:number}>());
  useEffect(()=>{
    if(!eligible||newBloom===undefined)return;
    const point=origin.current.get(newBloom);
    const board=document.querySelector('.playfield-frame canvas[aria-label]')?.getBoundingClientRect();
    if(!point||!board)return;
    origin.current.clear();
    return flight(newBloom,{x:board.x+board.width*point.x/420,y:board.y+board.height*point.y/600},'.play-hud .enter-pot',hud.isDanger);
  },[newBloom,eligible,mode]);
  const handleFlowerDiscovered = useCallback(
    (stage:number,isNewMerge:boolean,coinsEarned:number,powerUp=false,point?:{x:number;y:number})=>{
      if(point&&!progressRef.current.unlockedStages.includes(stage))origin.current.set(stage,point);
      const matched = isNewMerge && !powerUp;
      const day = getTodayDateKey();
      if (matched || powerUp) setGuided(false);
      setTodayKey(day);
      if (coinsEarned > 0) {
        setRunCoinsEarned((prev) => prev + coinsEarned);
      }

      setProgress((prev) => {
        const count = (prev.mission?.day === day ? prev.mission.count : 0) + Number(matched);
        const prize = matched ? missions.find(m => m.goal === count)?.bonus ?? 0 : 0;
        const alreadyUnlocked = prev.unlockedStages.includes(stage);
        const unlockedStages = alreadyUnlocked ? prev.unlockedStages : [...prev.unlockedStages, stage];
        const firstUnlockBonus = !alreadyUnlocked && isNewMerge ? 15 : 0;

        if (!alreadyUnlocked && isNewMerge) {

          setDiscoveryBanner(stage);
          if (stage >= 9) {
            portalAds.happyTime();
          }
          setTimeout(() => {
            setDiscoveryBanner((cur) => (cur === stage ? null : cur));
          }, 3200);
        }

        const nextMergeCounts = { ...prev.stageMergeCounts };
        if (matched) {
          nextMergeCounts[stage] = (nextMergeCounts[stage] || 0) + 1;
        }

        return {
          ...prev,
          unlockedStages,
          unseen:alreadyUnlocked?prev.unseen:[...(prev.unseen||[]),stage],
          highestStage: Math.max(prev.highestStage, stage),
          totalMerges: prev.totalMerges + (matched ? 1 : 0),
          mission: { day, count },
          coins: prev.coins + coinsEarned + firstUnlockBonus + prize,
          stageMergeCounts: nextMergeCounts,
        };
      });
    },
    []
  );

  const handleGameOver = useCallback(
    (finalHud: HudSnapshot) => {
      setActivePowerUp(null);
      setHud(finalHud);
      playingRef.current=false;
      setGameState('GAME_OVER');

      const scoreCoins = Math.max(5, Math.floor(finalHud.score / 120));
      setRunCoinsEarned((prev) => prev + scoreCoins);

      const runId = runIdRef.current + 1;
      runIdRef.current = runId;

      // Only runs that actually scored points join the leaderboard (and get posted).
      const record =
        finalHud.score > 0
          ? clampScoreRecord({
              mode,
              score: finalHud.score,
              stage: finalHud.highestStage,
              combo: finalHud.maxCombo,
              date: runDateRef.current,
              ts: Date.now(),
            })
          : null;

      if (record) {
        setLastRun({record,status:'local'});
        setLeaderboardHighlightTs(record.ts);
      } else {
        setLastRun(null);
      }

      setProgress((prev) => {
        const nextDailyBest = { ...prev.dailyBestByDate };
        const nextDailyCompleted = [...prev.dailyCompletedDates];

        if (mode === 'daily') {
          const playedOn=runDateRef.current;
          nextDailyBest[playedOn] = Math.max(nextDailyBest[playedOn] || 0, finalHud.score);
          if (!nextDailyCompleted.includes(playedOn)) nextDailyCompleted.push(playedOn);
        }

        return {
          ...prev,
          bestScore: Math.max(prev.bestScore, finalHud.score),
          bestCombo: Math.max(prev.bestCombo, finalHud.maxCombo),
          highestStage: Math.max(prev.highestStage, finalHud.highestStage),
          gamesPlayed: prev.gamesPlayed + 1,
          gameOversSinceAd: prev.gameOversSinceAd + 1,
          coins: prev.coins + scoreCoins,
          dailyBestByDate: nextDailyBest,
          dailyCompletedDates: nextDailyCompleted,
          localScores: record ? addLocalScore(prev.localScores, record) : prev.localScores,
        };
      });

      // Playgama: the overflow game-over screen is a natural interstitial break.
      // Bridge owns frequency/timing — if the call comes too early it reports
      // `failed` (skipped) and the game-over screen is shown without blocking.
      if (portalAds.getPlatform() === 'playgama' && portalAds.isInterstitialAvailable()) {
        void portalAds.showInterstitialAd();
      }
    },
    [mode, todayKey]
  );

  const submitting=useRef<number|null>(null);
  const handleRetrySubmit = useCallback(() => {
    if (!lastRun || !['local','error'].includes(lastRun.status) || !(mockScores||isGlobalLeaderboardEnabled()) || submitting.current===runIdRef.current) return;
    submitting.current=runIdRef.current;
    const record = lastRun.record;
    const runId = runIdRef.current;
    setLastRun({ record, status: 'submitting' });
    const { playerName, playerId } = progressRef.current;
    submitGlobalScore(record, playerName, playerId)
      .then((result) => {
        if (runIdRef.current !== runId) return;
        setLastRun((cur) =>
          cur && cur.record.ts === record.ts ? { ...cur, status: 'posted', rank: result.rank } : cur
        );
      })
      .catch(() => {
        if (runIdRef.current !== runId) return;
        submitting.current=null;
        setLastRun((cur) => (cur && cur.record.ts === record.ts ? { ...cur, status: 'error' } : cur));
      });
  }, [lastRun]);

  const handleRename = useCallback(
    async (rawName: string) => {
      const clean = sanitizePlayerName(rawName);
      if (!clean) return;
      progressRef.current = { ...progressRef.current, playerName: clean };
      setProgress((prev) => ({ ...prev, playerName: clean }));

    },[]
  );

  const handleTriggerPowerUp = (type: PowerUpType) => {
    if (gameState !== 'PLAYING') return;
    if (progress.powerUps[type] <= 0) {
      setSupply(type);
      setShowPots(true);
      return;
    }

    if (type === 'rain') {
      setActivePowerUp(null);
      const applied = canvasRef.current?.applyRain();
      if (!applied){gardenPulse(document.querySelector(".play-dock-btn"));setTrailNotice("Rain needs small blooms · Charge kept");return;}
      if (applied) {
        gardenPulse(document.querySelector('[data-item="rain"]'));
        setGuided(false);
        portalAds.powerBreak(type, progress.adsRemoved);
        setProgress((prev) => ({
          ...prev,
          powerUps: { ...prev.powerUps, rain: Math.max(0, prev.powerUps.rain - 1) },
        }));
      }
      return;
    }

    setActivePowerUp((cur) => (cur === type ? null : type));
  };

  const handleConsumePowerUp = useCallback((type: PowerUpType) => {
    setGuided(false);
    gardenPulse(document.querySelector('[data-item="'+type+'"]'));
    portalAds.powerBreak(type, progressRef.current.adsRemoved);
    setActivePowerUp(null);
    setProgress((prev) => ({
      ...prev,
      powerUps: { ...prev.powerUps, [type]: Math.max(0, prev.powerUps[type] - 1) },
    }));
  }, []);

  const handleSecondChance = async () => {
    if (usedSecondChance) return;
    const rewarded = await portalAds.showRewardedAd('second_chance');
    if (!rewarded) return;
    // The run continues: ignore any still-pending submit result from the first game over.
    runIdRef.current += 1;
    setLastRun(null);
    playingRef.current=true;
    setUsedSecondChance(true);
    canvasRef.current?.grantSecondChance();
    setGameState('PLAYING');
  };

  const handleDoubleCoins = async () => {
    if (usedDoubleCoins || runCoinsEarned <= 0) return;
    const rewarded = await portalAds.showRewardedAd('double_coins');
    if (!rewarded) return;
    setUsedDoubleCoins(true);
    const bonus = runCoinsEarned;
    setProgress((prev) => ({ ...prev, coins: prev.coins + bonus }));
    setRunCoinsEarned((prev) => prev + bonus);
  };

  const handleBuySkin = (skinId: PotSkinId, cost: number) => {
    setProgress((prev) => {
      if (isSpecial(skinId) && season(getTodayDateKey()).pot !== skinId) return prev;
      if (prev.coins < cost || prev.unlockedSkins.includes(skinId)) return prev;
      return {
        ...prev,
        coins: prev.coins - cost,
        unlockedSkins: [...prev.unlockedSkins, skinId],
        selectedSkin: skinId,
      };
    });
  };

  const lastPurchase=useRef(-Infinity);
  const handleBuyPowerUp = (type: PowerUpType, cost: number) => {
    if(performance.now()-lastPurchase.current<450||progressRef.current.coins<cost)return;
    lastPurchase.current=performance.now();
    gardenPulse(document.getElementById('stock-'+type));
    setProgress((prev) => {
      if (prev.coins < cost) return prev;
      return {
        ...prev,
        coins: prev.coins - cost,
        powerUps: {
          ...prev.powerUps,
          [type]: prev.powerUps[type] + 1,
        },
      };
    });
  };

  const handleClaimGardenGift = async () => {
    const rewarded = await portalAds.showRewardedAd('bonus_coins');
    if (!rewarded) return;
    setProgress((prev) => ({ ...prev, coins: prev.coins + 50 }));
  };

  const openLeaderboard = useCallback(
    (targetMode?: LeaderboardMode) => {
      setLeaderboardMode(targetMode ?? mode);
      setShowLeaderboard(true);
    },
    [mode]
  );

  const dailyBest = progress.dailyBestByDate[todayKey] || 0;
  const currentBest = mode === 'daily' ? Math.max(dailyBest, hud.score) : Math.max(progress.bestScore, hud.score);
  const highestFlowerThisRun = FLOWER_STAGES[hud.highestStage] || FLOWER_STAGES[0];
  const nextFlowerDef = FLOWER_STAGES[hud.queuedStage] || FLOWER_STAGES[0];
  const globalLeaderboardOn = isGlobalLeaderboardEnabled();
  const lastRunStatusLabel = !lastRun
    ? ''
    : lastRun.status === 'submitting'
      ? 'Posting score to the global board…'
      : lastRun.status === 'posted'
        ? lastRun.rank
          ? `✓ Rank #${lastRun.rank}`
          : '✓ Submitted'
        : lastRun.status === 'error'
          ? 'Couldn’t reach the global board.'
          : 'Saved to this device’s leaderboard.';
  const reportedMerges = useRef(0);
  useEffect(() => {
    if (gameState !== 'PLAYING' || mode !== 'classic') return;
    for (const goal of [1, 3] as const) {
      if (reportedMerges.current < goal && hud.mergesThisRun >= goal) notifyBlogMilestone(goal);
    }
    reportedMerges.current = hud.mergesThisRun;
  }, [gameState, mode, hud.mergesThisRun]);

  const lesson = guided && (hud.dropCount === 0 || hud.twinAvailable);
  const tip = lesson ? (hud.dropCount === 0 ? '1/2 · Tap or click to drop' : '2/2 · Drop its twin · Tap anywhere')
    : hud.dropCount === 0 ? 'Aim and release to drop · Match twins'
    : guided && hud.dropCount === 2 ? 'Watch the pair grow!'
    : hud.dropCount < 5 && guided ? 'Match two of the same kind to grow'
    : hud.dropCount === 5 ? 'Keep blooms below the dotted line'
    : mode === 'classic' && hud.mergesThisRun < 3
      ? `${hud.mergesThisRun}/3 merges · Match identical blooms`
    : mode === 'classic' && hud.mergesThisRun === 3 ? '3/3 complete! Visit My garden'
    : hud.dropCount < 16 && freeRain && hud.mergesThisRun > 3 ? 'My garden · ' + gardenGoal : '';
  const mergesLeft = nextMission ? nextMission.goal - count : 0;
  const replayGoal = nextMission
    ? mergesLeft + ' more ' + (mergesLeft === 1 ? 'merge' : 'merges') + ' for +' + nextMission.bonus + ' coins'
    : 'Daily goals complete!';
  const goalText = nextMission
    ? count + '/' + nextMission.goal + (nextMission.goal === 1 ? ' merge' : ' merges') + ' · +' + nextMission.bonus + ' coins'
    : 'Daily goals complete!';

  return (
    <>
    <div
      inert={wild || !!visit || adPreview.active || platformPaused}
      className="safe-area-page min-h-screen flex flex-col"
      style={{display:wild?"none":undefined,
        background: `linear-gradient(180deg, ${activeSkin.backdropTop} 0%, ${activeSkin.backdropBottom} 100%)`,
      }}
    >
      <GardenScene skin={activeSkin.id} />
      {/* Top Navigation Bar — 3-Zone Contract */}
      <header className="border-b border-[#4A3550]/10 bg-white/55 backdrop-blur-sm">
        <div className="game-header-inner mx-auto flex max-w-[1160px] items-center justify-between gap-1 sm:gap-8 px-4 py-3 sm:px-6">
          {/* Zone 1: Single Brand Wordmark */}
          <button
            type="button"
            onClick={() => setGameState('TITLE_MENU')}
            className="inline-flex min-h-[40px] items-center font-display text-2xl font-extrabold tracking-tight text-[#4A3550] whitespace-nowrap shrink-0"
          >
            <FlowerThumbnail stage={3} size={32} className="brand-bloom" />Bloomies
          </button>

          {/* Zone 2: Clean single-line navigation links */}
          <nav data-menu={gameState === "TITLE_MENU"} className="hidden lg:flex items-center gap-3 xl:gap-5 text-sm font-semibold text-[#4A3550]/80">
            <button
              type="button"
              onClick={() => {
                if (gameState !== 'PLAYING' || mode !== 'classic') changeMode('classic');
              }}
              className={`transition-colors hover:text-[#4A3550] whitespace-nowrap shrink-0 ${
                mode === 'classic' && gameState === 'PLAYING' ? 'text-[#4A3550] underline decoration-[#FF7EB6] decoration-2 underline-offset-4' : ''
              }`}
            >
              Classic Garden
            </button>
            <button
              type="button"
              onClick={() => { if (gameState !== 'PLAYING' || mode !== 'daily') changeMode('daily'); }}
              className={`transition-colors hover:text-[#4A3550] whitespace-nowrap shrink-0 ${
                mode === 'daily' && gameState === 'PLAYING' ? 'text-[#4A3550] underline decoration-[#FF7EB6] decoration-2 underline-offset-4' : ''
              }`}
            >
              Daily Challenge
            </button>
            <button type="button" onClick={enterWild} className="whitespace-nowrap text-emerald-800">Wild Garden</button>
            <button
              type="button"
              onClick={() => setShowCollection(true)}
              className="transition-colors hover:text-[#4A3550] whitespace-nowrap shrink-0"
            >
              Collection Book
            </button>
            <button
              type="button"
              onClick={() => setShowPots(true)}
              className="transition-colors hover:text-[#4A3550] whitespace-nowrap shrink-0"
            >
              Pots & Shop
            </button>
            <button
              type="button"
              onClick={() => openLeaderboard()}
              className="transition-colors hover:text-[#4A3550] whitespace-nowrap shrink-0"
            >
              Leaderboard
            </button>
          </nav>

          {/* Zone 3: Primary Action + Playgama platform utility controls */}
          <div className="flex shrink-0 items-center gap-2">
            {!playgamaActive && gameState === 'PLAYING' && (
              <button type="button" aria-label="Pause game" onClick={() => { portalAds.manualPause(); setGameState('PAUSED'); }}
                className="flex h-10 w-10 items-center justify-center rounded-xl bg-white">
                <Pause size={17} />
              </button>
            )}
            {!playgamaActive && (hasGardenMusic() || gameState!=='TITLE_MENU') && (
              <button type="button" className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/80"
                aria-label={progress.soundEnabled ? 'Mute sound' : 'Enable sound'}
                onClick={() => setProgress(prev => ({ ...prev, soundEnabled: !prev.soundEnabled }))}>
                {progress.soundEnabled ? <Volume2 size={17} /> : <VolumeX size={17} />}
              </button>
            )}
            {playgamaActive && (
              <>
                {gameState === 'PLAYING' && (
                  <button
                    type="button"
                    onClick={() => { portalAds.manualPause(); setGameState('PAUSED'); }}
                    className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#4A3550]/10 bg-white text-[#4A3550] hover:bg-[#FFF1E6]"
                    aria-label="Pause game"
                  >
                    <Pause className="h-4 w-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    setProgress((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }))
                  }
                  className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#4A3550]/10 bg-white text-[#4A3550] hover:bg-[#FFF1E6]"
                  aria-label={progress.soundEnabled ? 'Mute sound' : 'Enable sound'}
                >
                  {progress.soundEnabled ? (
                    <Volume2 className="h-4 w-4" />
                  ) : (
                    <VolumeX className="h-4 w-4 text-[#4A3550]/45" />
                  )}
                </button>
              </>
            )}
            <button
              type="button"
              hidden={gameState === 'TITLE_MENU'}
              onClick={() => startNewRun(mode, gameState === 'GAME_OVER')}
              className="inline-flex min-h-[40px] items-center justify-center rounded-xl bg-[#FF7EB6] px-4 py-2 text-xs font-bold text-[#4A3550] shadow-xs transition-colors hover:bg-[#ff6aa9] whitespace-nowrap shrink-0 md:min-h-0"
            >
              New Garden
            </button>
          </div>
        </div>
      </header>

      {/* Main Game Workspace */}
      <main data-menu={gameState === "TITLE_MENU"} className="game-main mx-auto flex w-full max-w-[1160px] flex-1 flex-col gap-6 px-4 py-4 sm:px-6 lg:flex-row lg:items-start lg:justify-center lg:py-6">
        {/* Left / Center Focal Anchor: Playfield Column */}
        <section className="play-column flex w-full flex-col items-center">
          {/* Compact Top Play HUD */}
          <div className="play-hud mb-3 flex w-full items-center justify-between gap-3 rounded-2xl border border-[#4A3550]/10 bg-white/80 px-4 py-2.5 shadow-xs">
            <div>
              <div className="text-[11px] font-semibold text-[#4A3550]/60">
                {mode === 'daily' ? 'Daily Score' : 'Score'}
              </div>
              <div className="play-hud-score font-mono text-2xl font-bold leading-tight text-[#4A3550] tabular-nums">
                {hud.score.toLocaleString()}
              </div>
            </div>

            <div className="coin-total" title="Blossom Coins"><Coins size={15} aria-label="Blossom Coins"/>{progress.coins.toLocaleString()}</div>
            {gameState==='PLAYING' && !activePowerUp && (
              <button type="button" className="enter-pot" onPointerEnter={warmGarden} onFocus={warmGarden} aria-label="My garden · Explore Beyond the Pot in 3D"
                onClick={openGarden}>
                <svg width="21" height="21" viewBox="0 0 32 32" aria-hidden="true">
                  <path d="M16 18C-4 15 3-6 16 14C29-6 36 15 16 18" fill="#ff9ac0" stroke="#95466b" strokeWidth="1.4"/>
                  <path d="M16 17C-1 15 10 34 16 20C22 34 33 15 16 17" fill="#ffd467" stroke="#95466b" strokeWidth="1.4"/>
                  <path d="M16 22V13L12 8M16 13L20 8" stroke="#573750" strokeWidth="2" strokeLinecap="round" fill="none"/>
                </svg>My garden
                <small className="species-count">{progress.unlockedStages.length}/11</small>
                {newBloom!==undefined && <i className="bud-alert"><FlowerThumbnail stage={newBloom} size={25}/>{landmark&&<b title={landmark.name}><Sparkles size={13} color="#94570d" fill="#ffda56"/></b>}</i>}
                {progress.powerUps.rain===0 && freeRain && <CloudRain className="rain-hint" size={19}/>}
              </button>
            )}
            <div className="play-hud-best">
              <div className="text-[11px] font-semibold text-[#4A3550]/60">
                {mode === 'daily' ? 'Daily Best' : 'Best'}
              </div>
              <div className="play-hud-best-value font-mono text-lg font-bold leading-tight text-[#4A3550]/85 tabular-nums">
                {currentBest.toLocaleString()}
              </div>
            </div>

            <div className="play-hud-divider h-8 w-px bg-[#4A3550]/10" />

            <div className="flex items-center gap-2">
              <div className="text-right">
                <div className="text-[11px] font-semibold text-[#4A3550]/60">Next</div>
                <div className="text-xs font-bold text-[#4A3550] whitespace-nowrap">
                  {nextFlowerDef.name}
                </div>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FFF1E6]">
                <FlowerThumbnail stage={hud.queuedStage} size={34} />
              </div>
            </div>
          </div>

          {gameState !== 'TITLE_MENU' && (
            <div className="garden-status" role="status">
              {gameState === 'PLAYING' && !gameFrozen && !activePowerUp && !hud.isDanger && (
                peek && progress.powerUps[peek]>0 ? <strong>{POWER_UP_META[peek].shortDesc}</strong> :
                trailNotice ? <strong role="status">{trailNotice}</strong> :
                reward ? <strong>Goal reached! +{reward} coins</strong> :
                discoveryBanner !== null ? <strong>{FLOWER_STAGES[discoveryBanner].name} unlocked · +15 coins</strong> :
                tip ? <strong>{tip}</strong> : <span className="merge-track">Today · {goalText}
                  {nextMission && <progress aria-label="Daily merges" value={count} max={nextMission.goal} />}
                </span>
              )}
            </div>
          )}

          {gameState !== 'TITLE_MENU' && <div className="bloom-strip" aria-label="Evolution chain">
            {FLOWER_STAGES.map(f=><span key={f.id} title={f.name} aria-label={f.name} data-best={hud.highestStage===f.stage}>
              <FlowerThumbnail stage={f.stage} size={40}/>
            </span>)}
          </div>}
          {/* Physics Canvas + State Overlays */}
          <div className="playfield-frame play-fit">
            <BloomiesCanvas
              ref={canvasRef}
              gameState={gameState}
              mode={mode}
              skin={activeSkin}
              paused={gameFrozen}
              activePowerUp={activePowerUp}
              onCancelPowerUp={() => setActivePowerUp(null)}
              onConsumePowerUp={handleConsumePowerUp}
              onHudUpdate={updateScore}
              onFlowerDiscovered={handleFlowerDiscovered}
              onGameOver={handleGameOver}
            />

            {/* Title Menu Overlay — scrolls inside the playfield on very short screens */}
            {gameState === 'TITLE_MENU' && (
              <div className="title-overlay absolute inset-0 flex flex-col overflow-y-auto rounded-3xl bg-[#FFF8F2]/92 p-4 text-center backdrop-blur-xs sm:p-6">
                <div className="m-auto flex w-full flex-col items-center">
                  <div className="animate-gentle-float bouquet" aria-hidden="true">
                    {[1, 3, 10, 6, 2].map(stage =>
                      <FlowerThumbnail stage={stage} key={stage} size={stage === 10 ? 124 : 84} />
                    )}
                  </div>
                  <h1 className="title-heading font-display text-3xl font-extrabold text-[#4A3550]">
                    Make 3 merges
                  </h1>
                  <p className="title-desc mt-2 max-w-[290px] text-sm leading-relaxed text-[#4A3550]/80">
                    Tap to drop. Match two of a kind to grow the Golden Lotus.
                  </p>
                  <p className={`title-kbd-hint mt-1.5 text-[11px] font-semibold text-[#4A3550]/60 ${playgamaTouch ? 'hidden' : 'hidden sm:block'}`}>
                    Today · {goalText}
                  </p>

                  <div className="title-actions mt-6 flex w-full max-w-[260px] flex-col gap-2.5">
                    <button
                      type="button"
                      onClick={() => changeMode('classic')}
                      className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#FF7EB6] px-5 py-3 text-base font-bold text-[#4A3550] shadow-sm transition-transform hover:scale-[1.01] active:scale-[0.99] whitespace-nowrap"
                    >
                      <Play className="h-4 w-4 fill-current" />
                      {parked.current.has("classic") || (playingRef.current && mode==="classic")?"Resume Classic Garden":"Play Classic Garden"}
                    </button>
                    <button type="button" onClick={enterWild} className="wild-feature">
                      <span>✿ Wild Garden</span><small>Pick cards · Grow hybrids</small>
                    </button>
                    <button
                      type="button"
                      onClick={() => changeMode('daily')}
                      className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl bg-[#8EC9FF]/45 px-5 py-3 text-sm font-bold text-[#4A3550] transition-colors hover:bg-[#8EC9FF]/65 whitespace-nowrap"
                    >
                      <Calendar className="h-4 w-4" />
                      {(parked.current.has("daily") || (playingRef.current && mode==="daily"))?"Resume Daily Garden":"Daily Garden ("+todayKey.slice(5)+")"}
                    </button>
                  </div>

                  <button type="button" className="enter-pot visit-title" onPointerEnter={warmGarden} onFocus={warmGarden} onClick={openGarden}><span className="mini-bed">{progress.unlockedStages.slice(-3).map(stage=><FlowerThumbnail key={stage} stage={stage} size={21}/>)}</span>My 3D garden · {gardenGoal}</button>
                  <div className="title-links mt-4 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs font-semibold text-[#4A3550]/70 sm:mt-6">
                    <button
                      type="button"
                      onClick={() => setShowCollection(true)}
                      className="inline-flex min-h-[40px] items-center px-1.5 py-2 underline decoration-[#4A3550]/30 underline-offset-4 hover:text-[#4A3550]"
                    >
                      Collection ({progress.unlockedStages.length}/11)
                    </button>
                    <span aria-hidden="true">·</span>
                    <button
                      type="button"
                      onClick={() => setShowPots(true)}
                      className="inline-flex min-h-[40px] items-center px-1.5 py-2 underline decoration-[#4A3550]/30 underline-offset-4 hover:text-[#4A3550]"
                    >
                      {progress.login ? `Pots · Day ${progress.login.streak} +${loginReward(progress.login.streak)}` : 'Pot Skins'}
                    </button>
                    <span aria-hidden="true" className="hidden sm:inline">
                      ·
                    </span>
                    <button
                      type="button"
                      onClick={() => openLeaderboard('classic')}
                      className="hidden min-h-[40px] items-center gap-1 px-1.5 py-2 underline decoration-[#4A3550]/30 underline-offset-4 hover:text-[#4A3550] sm:inline-flex"
                    >
                      <Trophy className="h-3.5 w-3.5" />
                      Leaderboard
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Pause Overlay */}
            {gameState === 'PAUSED' && (
              <div className="garden-pause absolute inset-0 flex flex-col items-center rounded-3xl bg-[#FFF8F2]/95 text-center backdrop-blur-xs">
                <h2 className="font-display text-3xl font-extrabold text-[#4A3550]">Garden Paused</h2>
                <span className="mt-1 text-xs font-bold text-[#235c48]">{replayGoal}</span>
                {(!playgamaActive || (!playgamaTouch && !platformPaused)) && (
                  <p className="mt-1 text-[11px] font-semibold text-[#4A3550]/55">
                    {playgamaActive ? 'Press P to resume' : 'Press P or Esc to resume'}
                  </p>
                )}
                <div className="mt-3 flex w-full max-w-[230px] flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => setGameState('PLAYING')}
                    className="rounded-2xl bg-[#FF7EB6] px-5 py-3 text-sm font-bold text-[#4A3550] hover:bg-[#ff6aa9]"
                  >
                    Resume Growing
                  </button>
                  {<button type="button" onClick={() => setShowShare(true)}
                    className="rounded-2xl bg-[#aee9d0] py-2.5 text-sm font-bold text-[#4A3550]">Share Bloom</button>}
                  {hud.dropCount > 0 && <RainOffer claimed={rainClaimed} grant={() => {
                    setRainClaimed(true);
                    setProgress(prev => ({ ...prev, powerUps: { ...prev.powerUps, rain: prev.powerUps.rain + 1 } }));
                  }} />}
                  <button
                    type="button"
                    onClick={() => startNewRun(mode)}
                    className="rounded-2xl border border-[#4A3550]/15 bg-white px-5 py-2.5 text-sm font-bold text-[#4A3550] hover:bg-[#FFF1E6]"
                  >
                    Restart Garden
                  </button>
                </div>
              </div>
            )}

            {/* Game Over Modal Overlay — compacts to fit the playfield (see index.css) */}
            {gameState === 'GAME_OVER' && (
              <div className="gameover-overlay absolute inset-0 flex flex-col overflow-y-auto overflow-x-hidden rounded-3xl bg-[#FFF8F2]/95 p-4 text-center backdrop-blur-xs sm:p-6">
                <div className="m-auto flex w-full flex-col items-center">
                  <div className="gameover-flower">
                    <FlowerThumbnail stage={hud.highestStage} size={82} />
                  </div>
                  <h2 className="gameover-title mt-2 font-display text-2xl font-extrabold text-[#4A3550]">
                    Pot Overflowed!
                  </h2>
                  <p className="gameover-sub mt-0.5 text-xs font-semibold text-[#4A3550]/70">
                    Highest Bloom: {highestFlowerThisRun.name} · Max Combo: x{hud.maxCombo}
                  </p>

                  <div className="gameover-score mt-4 grid w-full max-w-[280px] grid-cols-2 gap-3 rounded-2xl border border-[#4A3550]/10 bg-white p-3.5">
                    <div>
                      <div className="text-[11px] font-semibold text-[#4A3550]/60">Final Score</div>
                      <div className="font-mono text-xl font-bold text-[#4A3550] tabular-nums">
                        {hud.score.toLocaleString()}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] font-semibold text-[#4A3550]/60">Coins Earned</div>
                      <div className="font-mono text-xl font-bold text-[#B87400] tabular-nums">
                        +{runCoinsEarned}
                      </div>
                    </div>
                  </div>

                  {lastRun && (
                    <div className="gameover-runinfo mt-3 w-full max-w-[280px] rounded-2xl border border-[#4A3550]/10 bg-white/85 px-3 py-2 text-left">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex min-w-0 items-center gap-1.5 text-[11px] font-bold text-[#4A3550]">
                          <Trophy className="h-3.5 w-3.5 shrink-0 text-[#D99B00]" />
                          <span className="truncate">{lastRunStatusLabel}</span>
                        </span>
                        {['error','local'].includes(lastRun.status) && (globalLeaderboardOn||mockScores) && (
                          <button
                            type="button"
                            onClick={handleRetrySubmit}
                            className="shrink-0 rounded-lg bg-[#FFE9EF] px-2 py-1 text-[10px] font-bold text-[#A8205A] hover:bg-[#FFD6E2]"
                          >
                            {lastRun.status==="error"?"Retry":"Submit Score"}
                          </button>
                        )}
                      </div>
                      <div className="mt-1 flex items-center justify-between gap-2 text-[11px] font-semibold text-[#4A3550]/60">
                        <span className="truncate">Gardener: {progress.playerName}</span>
                        <button
                          type="button"
                          onClick={() => openLeaderboard(mode)}
                          className="shrink-0 font-bold text-[#A8205A] underline underline-offset-2"
                        >
                          {globalLeaderboardOn ? 'View board' : 'Change name'}
                        </button>
                      </div>
                    </div>
                  )}

                  <strong className="mt-2 text-xs text-[#235c48]">{replayGoal}</strong>
                  <div className="gameover-actions mt-4 flex w-full max-w-[280px] flex-col gap-2">
                    {!usedSecondChance && adsAvailable && (
                      <button
                        type="button"
                        onClick={handleSecondChance}
                        className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl border border-[#4A3550]/15 bg-white px-4 py-2.5 text-sm font-bold text-[#4A3550] hover:bg-[#FFF1E6] transition-colors"
                      >
                        <Sparkles className="h-4 w-4" />
                        Watch Ad · Second Chance · Clear top row
                      </button>
                    )}

                    <div className="flex flex-col flex-wrap gap-2 min-[400px]:flex-row">
                      <button
                        type="button"
                        onClick={() => setShowShare(true)}
                        className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#8EC9FF]/45 px-3 py-2.5 text-xs font-bold text-[#4A3550] hover:bg-[#8EC9FF]/65 whitespace-nowrap"
                      >
                        <Share2 className="h-3.5 w-3.5" />
                        Share Bloom
                      </button>
                      <button
                        type="button"
                        onClick={() => openLeaderboard(mode)}
                        className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#4A3550]/15 bg-white px-3 py-2.5 text-xs font-bold text-[#4A3550] hover:bg-[#FFF1E6] whitespace-nowrap"
                      >
                        <Trophy className="h-3.5 w-3.5 text-[#D99B00]" />
                        Leaderboard
                      </button>
                    </div>

                    {adsAvailable && (
                      <button
                        type="button"
                        disabled={usedDoubleCoins || runCoinsEarned <= 0}
                        onClick={handleDoubleCoins}
                        className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-[#4A3550]/15 bg-white px-3 py-2.5 text-xs font-bold text-[#4A3550] hover:bg-[#FFF1E6] disabled:opacity-50 whitespace-nowrap"
                      >
                        <Coins className="h-3.5 w-3.5 text-[#D99B00]" />
                        {usedDoubleCoins ? '2x Coins Claimed' : 'Watch Ad · 2x Coins (+' + runCoinsEarned + ')'}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => startNewRun(mode, true)}
                      className="mt-1 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl bg-[#FF7EB6] px-5 py-3 text-sm font-bold text-[#4A3550] shadow-xs hover:bg-[#ff6aa9]"
                    >
                      <RotateCcw className="h-4 w-4" />
                      Play Again
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Power-Up Dock & Quick Controls */}
          <div className={`play-dock mt-3 grid w-full max-w-[420px] grid-cols-3 gap-2.5${gameState === 'GAME_OVER' ? ' hidden' : ''}`}>
            {(['rain', 'bee', 'sunshine'] as PowerUpType[]).map((key) => {
              const count = progress.powerUps[key];
              const isActive = activePowerUp === key;
              const Icon = key === 'rain' ? CloudRain : key === 'bee' ? BeeIcon : Sun;
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={isActive}
                  data-item={key}
                  aria-description={POWER_UP_META[key].shortDesc}
                  onPointerEnter={e=>{if(e.pointerType==='mouse')setPeek(key)}}
                  onPointerLeave={()=>setPeek(null)}
                  onFocus={()=>setPeek(key)}
                  onBlur={()=>setPeek(null)}
                  onClick={() => {setPeek(null);handleTriggerPowerUp(key)}}
                  disabled={gameState !== 'PLAYING'}
                  className={`play-dock-btn flex min-h-[54px] flex-col items-center justify-center rounded-2xl border px-2 py-2 text-center transition-all sm:flex-row sm:items-center sm:justify-start sm:gap-2 sm:px-3 sm:text-left ${
                    isActive
                      ? 'border-[#FF7EB6] bg-[#FFF0F6] shadow-sm'
                      : 'border-[#4A3550]/10 bg-white/85 hover:bg-white'
                  } disabled:opacity-50`}
                  title={POWER_UP_META[key].instruction}
                >
                  {landed>0 && key==='rain' && <span className="rain-credit" role="status">+{landed}</span>}
                  <div className="play-dock-body flex min-w-0 flex-col items-center gap-1 sm:flex-row sm:gap-2">
                    <div
                      className={`play-dock-icon flex h-7 w-7 shrink-0 items-center justify-center rounded-xl sm:h-8 sm:w-8 ${
                        key === 'rain'
                          ? 'bg-[#8EC9FF]/35 text-[#256D9E]'
                          : key === 'bee'
                            ? 'bg-[#FFD93D]/45 text-[#8B6200]'
                            : 'bg-[#FF7EB6]/30 text-[#A8205A]'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold leading-tight text-[#4A3550]">
                        {POWER_UP_META[key].name}
                        <small className="touch-help">{key==='rain'?'Clear small':key==='bee'?'Swap two':'Grow one'}</small>
                      </div>
                      <div className="font-mono text-[11px] font-semibold text-[#4A3550]/65 tabular-nums">
                        {count > 0 ? `${count} left` : `${POWER_UP_META[key].cost}c`}
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Mobile / tablet Action Bar (shown while the top nav links are hidden) */}
          <div className="play-actionbar mt-3 flex w-full max-w-[420px] items-center justify-between gap-2 lg:hidden">
            <button
              type="button"
              onClick={() => setShowCollection(true)}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-[#4A3550]/10 bg-white/80 px-1.5 py-2.5 text-xs font-bold text-[#4A3550]"
            >
              <BookOpen className="h-3.5 w-3.5 shrink-0" />
              Book
            </button>
            <button
              type="button"
              onClick={() => setShowPots(true)}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-[#4A3550]/10 bg-white/80 px-1.5 py-2.5 text-xs font-bold text-[#4A3550]"
            >
              <Palette className="h-3.5 w-3.5 shrink-0" />
              Pots
            </button>
            <button
              type="button"
              onClick={() => changeMode(mode === 'classic' ? 'daily' : 'classic')}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-[#4A3550]/10 bg-white/80 px-1.5 py-2.5 text-xs font-bold text-[#4A3550]"
            >
              <Calendar className="h-3.5 w-3.5 shrink-0" />
              {mode === 'daily' ? 'Classic' : 'Daily'}
            </button>
            <button
              type="button"
              onClick={() => openLeaderboard()}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-[#4A3550]/10 bg-white/80 px-1.5 py-2.5 text-xs font-bold text-[#4A3550]"
            >
              <Trophy className="h-3.5 w-3.5 shrink-0 text-[#D99B00]" />
              Ranks
            </button>
          </div>
        </section>

        {/* Right Column: Garden Studio Companion Panel */}
        <aside className="mx-auto flex w-full max-w-[420px] flex-col gap-4 lg:mx-0 lg:w-[360px]">
          {/* Mode, Coins & Audio Utility Card */}
          <div className="rounded-3xl border border-[#4A3550]/10 bg-white/75 p-5 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-bold text-[#4A3550]">
                  {mode === 'daily' ? 'Daily Garden' : 'Classic Garden'}
                </h2>
                <p className="text-xs text-[#4A3550]/70">
                  {mode === 'daily'
                    ? `Same daily seed for everyone · ${todayKey}`
                    : `Active pot: ${activeSkin.name}`}
                </p>
              </div>
              <div className="hidden lg:flex items-center gap-1.5">
                {gameState === 'PLAYING' && (
                  <button
                    type="button"
                    onClick={() => { portalAds.manualPause(); setGameState('PAUSED'); }}
                    className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#4A3550]/10 bg-white text-[#4A3550] hover:bg-[#FFF1E6]"
                    aria-label="Pause game"
                  >
                    <Pause className="h-4 w-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    setProgress((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }))
                  }
                  className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#4A3550]/10 bg-white text-[#4A3550] hover:bg-[#FFF1E6]"
                  aria-label={progress.soundEnabled ? 'Mute sound' : 'Enable sound'}
                >
                  {progress.soundEnabled ? (
                    <Volume2 className="h-4 w-4" />
                  ) : (
                    <VolumeX className="h-4 w-4 text-[#4A3550]/45" />
                  )}
                </button>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2 border-t border-[#4A3550]/10 pt-4 text-center">
              <div>
                <div className="text-[11px] font-semibold text-[#4A3550]/60">Coins</div>
                <div className="font-mono text-base font-bold text-[#B87400] tabular-nums">
                  {progress.coins.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-semibold text-[#4A3550]/60">Unlocked</div>
                <div className="font-mono text-base font-bold text-[#4A3550] tabular-nums">
                  {progress.unlockedStages.length}/11
                </div>
              </div>
              <div>
                <div className="text-[11px] font-semibold text-[#4A3550]/60">Best Combo</div>
                <div className="font-mono text-base font-bold text-[#D6286B] tabular-nums">
                  x{Math.max(progress.bestCombo, hud.maxCombo)}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => openLeaderboard()}
              className="mt-4 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl bg-[#FFD93D]/55 px-4 py-2.5 text-sm font-bold text-[#4A3550] transition-colors hover:bg-[#FFD93D]/75"
            >
              <Trophy className="h-4 w-4 text-[#B87400]" />
              Garden Leaderboard
              {globalLeaderboardOn ? (
                <span className="rounded-full bg-white/70 px-2 py-0.5 text-[10px] font-bold text-[#4A3550]/75">
                  Live
                </span>
              ) : (
                <span className="text-[10px] font-semibold text-[#4A3550]/60">
                  {mode === 'daily' ? "Today's" : 'Classic'} scores
                </span>
              )}
            </button>

            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={() => setShowShare(true)}
                className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#8EC9FF]/35 px-3 py-2.5 text-xs font-bold text-[#4A3550] transition-colors hover:bg-[#8EC9FF]/55 whitespace-nowrap"
              >
                <Share2 className="h-3.5 w-3.5" />
                Share Bloom
              </button>
              <button
                type="button"
                onClick={() => setShowPots(true)}
                className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#4A3550]/12 bg-white px-3 py-2.5 text-xs font-bold text-[#4A3550] transition-colors hover:bg-[#FFF1E6] whitespace-nowrap"
              >
                <Palette className="h-3.5 w-3.5" />
                Change Pot
              </button>
            </div>
          </div>

          {/* 11-Stage Evolution Chain */}
          <EvolutionWheel
            unlockedStages={progress.unlockedStages}
            currentHighestStage={hud.highestStage}
          />
        </aside>
      </main>

      {/* Modals */}
      <CollectionBookModal
        open={showCollection}
        progress={progress}
        onClose={() => setShowCollection(false)}
      />

      <PotSkinsModal
        gardenReward={freeRain && progress.powerUps.rain===0 && !activePowerUp ? ()=>{setShowPots(false);setSupply(undefined);openGarden(true)}:undefined}
        supply={supply}
        open={showPots}
        todayKey={todayKey}
        progress={progress}
        onSelectSkin={(skinId) => setProgress((prev) => ({ ...prev, selectedSkin: skinId }))}
        onBuySkin={handleBuySkin}
        onBuyPowerUp={handleBuyPowerUp}
        onClaimGardenGift={handleClaimGardenGift}
        canWatchAds={adsAvailable}
        onClose={() => {setShowPots(false);setSupply(undefined)}}
      />

      <LeaderboardModal
        open={showLeaderboard}
        progress={progress}
        todayKey={todayKey}
        initialMode={leaderboardMode}
        highlightTs={leaderboardHighlightTs}
        onRename={handleRename}
        onClose={() => setShowLeaderboard(false)}
      />

      <ShareCardModal
        open={showShare}
        score={gameState !== 'TITLE_MENU' ? hud.score : progress.bestScore}
        bestStage={gameState !== 'TITLE_MENU' ? hud.highestStage : progress.highestStage}
        maxCombo={gameState !== 'TITLE_MENU' ? hud.maxCombo : progress.bestCombo}
        mode={gameState === 'TITLE_MENU' ? 'records' : mode}
        dateKey={runDateRef.current}
        onClose={() => setShowShare(false)}
      />

    </div>
    {visitedWild && <div hidden={!wild}><WildGarden visible={wild} onExit={()=>{setProgress(p=>({...p,soundEnabled:loadProgress().soundEnabled}));onReturn();focusBoard()}}/></div>}
    {visit && <Beyond onSeen={seen} key={todayKey} trail={trailFor(progress,todayKey)} wallet={balance(progress)} onDiscovery={onDiscovery} visit={visit} skin={activeSkin} paused={platformPaused || adPreview.active} leave={leavePot} />}
    <AdBreakOverlay preview={adPreview} />
    </>
  );
}
