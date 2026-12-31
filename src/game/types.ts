export type GameState = 'TITLE_MENU' | 'PLAYING' | 'PAUSED' | 'GAME_OVER';

export type GameMode = 'classic' | 'daily' | 'wild';

export type PowerUpType = 'rain' | 'bee' | 'sunshine';

export type PotSkinId = 'terracotta' | 'glass' | 'golden' | 'rooftop' | 'orchid' | 'lagoon';

export interface FlowerStageDef {
  stage: number;
  id: string;
  name: string;
  subtitle: string;
  radius: number;
  points: number;
  primaryColor: string;
  secondaryColor: string;
  centerColor: string;
  cheekColor: string;
  funFact: string;
  originNote: string;
}

export interface PotSkinDef {
  id: PotSkinId;
  name: string;
  description: string;
  cost: number;
  potColor: string;
  potRimColor: string;
  potShadowColor: string;
  interiorBg: string;
  backdropTop: string;
  backdropBottom: string;
  isGlass?: boolean;
}

export interface PowerUpCounts {
  rain: number;
  bee: number;
  sunshine: number;
}

export type LeaderboardMode = 'classic' | 'daily';

export interface ScoreRecord {
  mode: LeaderboardMode;
  score: number;
  stage: number;
  combo: number;
  /** YYYY-MM-DD — daily seed date for daily runs, run date for classic runs. */
  date: string;
  ts: number;
}

export interface LeaderboardEntry extends ScoreRecord {
  id: string;
  name: string;
  rank: number;
  isPlayer?: boolean;
}

export interface PlayerProgress {
  pollen?:number;
  rewardRevision?:number;
  unseen?:number[];
  trail?: import('../beyond/quests').Trail;
  login?: {date:string; streak:number};
  mission?: { day: string; count: number };
  bestScore: number;
  bestCombo: number;
  highestStage: number;
  totalMerges: number;
  gamesPlayed: number;
  coins: number;
  powerUps: PowerUpCounts;
  unlockedStages: number[];
  stageMergeCounts: Record<number, number>;
  unlockedSkins: PotSkinId[];
  selectedSkin: PotSkinId;
  dailyBestByDate: Record<string, number>;
  dailyCompletedDates: string[];
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  adsRemoved: boolean;
  gameOversSinceAd: number;
  playerName: string;
  playerId: string;
  localScores: ScoreRecord[];
}

export interface HudSnapshot {
  score: number;
  combo: number;
  maxCombo: number;
  highestStage: number;
  nextStage: number;
  queuedStage: number;
  dangerSeconds: number;
  isDanger: boolean;
  dropCount: number;
  twinAvailable?:boolean;
  mergesThisRun: number;
}
