import {
  clampScoreRecord,
  generateGuestName,
  sanitizePlayerId,
  sanitizePlayerName,
} from './leaderboard';
import { getBridgeValue, isPlaygamaMode, setBridgeValue } from './playgama';
import { PlayerProgress, ScoreRecord } from './types';

export const STORAGE_KEY = 'bloomies_garden_progress_v1';

export const DEFAULT_PROGRESS: PlayerProgress = {
  bestScore: 0,
  bestCombo: 1,
  highestStage: 0,
  totalMerges: 0,
  gamesPlayed: 0,
  coins: 100,
  powerUps: {
    rain: 2,
    bee: 2,
    sunshine: 2,
  },
  unlockedStages: [0, 1, 2],
  stageMergeCounts: {},
  unlockedSkins: ['terracotta'],
  selectedSkin: 'terracotta',
  dailyBestByDate: {},
  dailyCompletedDates: [],
  soundEnabled: true,
  soundVolume: 80,
  hapticsEnabled: true,
  adsRemoved: false,
  gameOversSinceAd: 0,
  playerName: '',
  playerId: '',
  localScores: [],
};

function sanitizeLocalScores(raw: unknown): ScoreRecord[] {
  if (!Array.isArray(raw)) return [];
  const cleaned: ScoreRecord[] = [];
  raw.forEach((item) => {
    if (!item || typeof item !== 'object') return;
    const rec = item as Partial<ScoreRecord>;
    if (rec.mode !== 'classic' && rec.mode !== 'daily') return;
    const score = Math.floor(Number(rec.score));
    if (!Number.isFinite(score) || score < 0) return;
    cleaned.push(
      clampScoreRecord({
        mode: rec.mode,
        score,
        stage: Number(rec.stage) || 0,
        combo: Number(rec.combo) || 1,
        date: typeof rec.date === 'string' ? rec.date : '1970-01-01',
        ts: Number(rec.ts) || 0,
      })
    );
  });
  return cleaned.slice(-120);
}

export function loadProgress(): PlayerProgress {
  if (typeof window === 'undefined') return DEFAULT_PROGRESS;
  try {
    // Playgama requires all persistence through Bridge Storage (preloaded before render).
    const raw = isPlaygamaMode() ? getBridgeValue(STORAGE_KEY) : window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        ...DEFAULT_PROGRESS,
        playerId: makeFreshPlayerId(),
        playerName: generateGuestName(),
        localScores: [],
      };
    }
    const parsed = JSON.parse(raw) as Partial<PlayerProgress>;
    const playerName = sanitizePlayerName(parsed.playerName) || generateGuestName();
    return {
      ...DEFAULT_PROGRESS,
      ...parsed,
      soundVolume: typeof parsed.soundVolume === 'number' && parsed.soundVolume >= 1 && parsed.soundVolume <= 100 ? Math.round(parsed.soundVolume) : 80,
      powerUps: {
        ...DEFAULT_PROGRESS.powerUps,
        ...(parsed.powerUps || {}),
      },
      unlockedStages: Array.isArray(parsed.unlockedStages)
        ? Array.from(new Set([...DEFAULT_PROGRESS.unlockedStages, ...parsed.unlockedStages]))
        : DEFAULT_PROGRESS.unlockedStages,
      unlockedSkins: Array.isArray(parsed.unlockedSkins) && parsed.unlockedSkins.length > 0
        ? parsed.unlockedSkins
        : DEFAULT_PROGRESS.unlockedSkins,
      stageMergeCounts: parsed.stageMergeCounts || {},
      dailyBestByDate: parsed.dailyBestByDate || {},
      dailyCompletedDates: parsed.dailyCompletedDates || [],
      playerName,
      playerId: sanitizePlayerId(parsed.playerId),
      localScores: sanitizeLocalScores(parsed.localScores),
    };
  } catch {
    return {
      ...DEFAULT_PROGRESS,
      playerId: makeFreshPlayerId(),
      playerName: generateGuestName(),
      localScores: [],
    };
  }
}

function makeFreshPlayerId(): string {
  return sanitizePlayerId('');
}

// Only merge fields owned by the garden. A second tab may have an active pot.
export function withGardenRewards(p: PlayerProgress, fresh: PlayerProgress): PlayerProgress {
  return {
    ...p, pollen: fresh.pollen, rewardRevision: fresh.rewardRevision,
    fourWonOn: fresh.fourWonOn,
    powerUps: { ...p.powerUps, rain: fresh.powerUps.rain, bee: fresh.powerUps.bee },
  };
}

export function saveProgress(progress: PlayerProgress): void {
  if (typeof window === 'undefined') return;
  try {
    // Do not overwrite a newer garden transaction from another tab.
    if(!isPlaygamaMode()){
      const raw=localStorage.getItem(STORAGE_KEY);
      if(raw){
        const saved=JSON.parse(raw) as PlayerProgress;
        if((saved.rewardRevision??0)>(progress.rewardRevision??0)){
          progress=withGardenRewards(progress, saved);
        }
      }
    }
    const serialized = JSON.stringify(progress);
    if (isPlaygamaMode()) {
      setBridgeValue(STORAGE_KEY, serialized);
    } else {
      window.localStorage.setItem(STORAGE_KEY, serialized);
    }
  } catch {
    // Ignore storage quota errors cleanly
  }
}
