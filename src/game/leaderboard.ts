import { isPlaygamaMode } from './playgama';
import {
  LeaderboardEntry,
  LeaderboardMode,
  PlayerProgress,
  ScoreRecord,
} from './types';

declare global {
  interface Window {
    BLOOMIES_CONFIG?: {
      /** Google Apps Script (or compatible) leaderboard endpoint URL. */
      leaderboardUrl?: string;
    };
  }
}

export const MAX_PLAYER_NAME_LENGTH = 14;
export const MAX_LEADERBOARD_ENTRIES = 25;

const CACHE_STORAGE_KEY = 'bloomies_leaderboard_cache_v1';
const CACHE_MAX_AGE_MS = 24 * 60 * 60 * 1000;
const FETCH_TIMEOUT_MS = 9000;

export interface LeaderboardBoard {
  mode: LeaderboardMode;
  date: string;
  entries: LeaderboardEntry[];
  playerRank?: number;
  playerBest?: number;
  total?: number;
  source: 'global' | 'local' | 'cache';
  updatedAt: number;
  offline?: boolean;
}

export interface SubmitOutcome {
  ok: boolean;
  source: 'global' | 'local';
  rank?: number;
  improved?: boolean;
  error?: string;
}

export interface GlobalSubmitResponse {
  rank?: number;
  improved?: boolean;
  entries?: LeaderboardEntry[];
}

interface RawEntry {
  name?: unknown;
  score?: unknown;
  stage?: unknown;
  combo?: unknown;
  mode?: unknown;
  date?: unknown;
  ts?: unknown;
  isPlayer?: unknown;
}

export function normalizeEndpoint(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const url = new URL(trimmed);
    const isLocalHttp =
      url.protocol === 'http:' && (url.hostname === 'localhost' || url.hostname === '127.0.0.1');
    if (url.protocol !== 'https:' && !isLocalHttp) return '';
    url.hash = '';
    return url.toString();
  } catch {
    return '';
  }
}

// Only deployment-controlled configuration may select a JSONP script source.
const privateBuild = import.meta.env.DEV || import.meta.env?.MODE==='playtest' ||
  (typeof location!=='undefined' && ['localhost','127.0.0.1','[::1]'].includes(location.hostname));
export const mockScores=privateBuild && typeof location!=='undefined' &&
  location.hostname==='127.0.0.1' && new URLSearchParams(location.search).get('qa')==='mock';
export function getLeaderboardEndpoint(): string {
  if (typeof window === 'undefined'||privateBuild) return '';
  // Playgama builds must not call external services; scores stay on-device via Bridge Storage.
  if (isPlaygamaMode()) return '';
  return normalizeEndpoint(window.BLOOMIES_CONFIG?.leaderboardUrl);
}

export function isGlobalLeaderboardEnabled(): boolean {
  return getLeaderboardEndpoint().length > 0;
}

export function sanitizePlayerName(raw: unknown): string {
  let name = String(raw ?? '')
    .normalize('NFKC')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/^[=+\-@]+/, '')
    .replace(/[<>"'`\\]/g, '')
    .trim();
  name = Array.from(name).slice(0, MAX_PLAYER_NAME_LENGTH).join('').trim();
  return name;
}

export function generateGuestName(): string {
  const n = 100 + Math.floor(Math.random() * 900);
  return `Bloom${n}`;
}

export function makePlayerId(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
  } catch {
    // Fall through to Math.random fallback
  }
  return `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
}

export function sanitizePlayerId(raw: unknown): string {
  const id = String(raw ?? '').trim();
  return /^[A-Za-z0-9_-]{8,64}$/.test(id) ? id : makePlayerId();
}

export function clampScoreRecord(input: {
  mode: LeaderboardMode;
  score: number;
  stage: number;
  combo: number;
  date: string;
  ts?: number;
}): ScoreRecord {
  const score = Math.max(0, Math.min(9_999_999, Math.floor(Number(input.score) || 0)));
  const stage = Math.max(0, Math.min(10, Math.floor(Number(input.stage) || 0)));
  const combo = Math.max(1, Math.min(99, Math.floor(Number(input.combo) || 1)));
  const date = /^\d{4}-\d{2}-\d{2}$/.test(input.date) ? input.date : '1970-01-01';
  const ts = Number.isFinite(input.ts) ? Number(input.ts) : Date.now();
  return { mode: input.mode === 'daily' ? 'daily' : 'classic', score, stage, combo, date, ts };
}

function byScoreDesc(a: ScoreRecord, b: ScoreRecord): number {
  return b.score - a.score || a.ts - b.ts;
}

/** Keeps local history compact: top 25 classic runs and top 10 runs for each of the last 7 daily dates. */
export function addLocalScore(existing: ScoreRecord[], incoming: ScoreRecord): ScoreRecord[] {
  const all = [...existing, incoming];
  const classic = all
    .filter((r) => r.mode === 'classic')
    .sort(byScoreDesc)
    .slice(0, 25);
  const dailyDates = Array.from(
    new Set(all.filter((r) => r.mode === 'daily').map((r) => r.date))
  )
    .sort()
    .slice(-7);
  const daily = dailyDates.flatMap((date) =>
    all
      .filter((r) => r.mode === 'daily' && r.date === date)
      .sort(byScoreDesc)
      .slice(0, 10)
  );
  return [...classic, ...daily];
}

/** 1-based rank of `ts` within the player's own runs for a mode (and date for daily). */
export function getLocalRank(
  localScores: ScoreRecord[],
  mode: LeaderboardMode,
  date: string,
  ts: number
): number {
  const list = localScores
    .filter((r) => r.mode === mode && (mode === 'classic' || r.date === date))
    .sort(byScoreDesc);
  const idx = list.findIndex((r) => r.ts === ts);
  return idx >= 0 ? idx + 1 : 1;
}

export function buildLocalBoard(progress: PlayerProgress, mode: LeaderboardMode, date: string): LeaderboardBoard {
  const list = progress.localScores
    .filter((r) => r.mode === mode && (mode === 'classic' || r.date === date))
    .sort(byScoreDesc)
    .slice(0, MAX_LEADERBOARD_ENTRIES);
  const playerName = progress.playerName || 'You';
  const entries: LeaderboardEntry[] = list.map((rec, idx) => ({
    ...rec,
    id: `${progress.playerId}_${rec.ts}`,
    name: playerName,
    rank: idx + 1,
    isPlayer: true,
  }));
  return {
    mode,
    date,
    entries,
    playerRank: entries.length > 0 ? 1 : undefined,
    playerBest: entries[0]?.score,
    total: entries.length,
    source: 'local',
    updatedAt: Date.now(),
  };
}

function boardCacheKey(mode: LeaderboardMode, date: string): string {
  return mode === 'daily' ? `daily:${date}` : 'classic';
}

type CacheStore = Record<string, { updatedAt: number; entries: LeaderboardEntry[]; playerRank?: number; playerBest?: number; total?: number }>;

// In the Playgama build the local leaderboard is derived from Bridge-backed
// progress, so the optional board cache lives only in memory (no localStorage).
let playgamaCacheRaw: string | null = null;

function readCacheStore(): CacheStore {
  if (typeof window === 'undefined') return {};
  try {
    const raw = isPlaygamaMode() ? playgamaCacheRaw : window.localStorage.getItem(CACHE_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as CacheStore) : {};
  } catch {
    return {};
  }
}

function writeCacheStore(store: CacheStore): void {
  if (typeof window === 'undefined') return;
  try {
    const serialized = JSON.stringify(store);
    if (isPlaygamaMode()) {
      playgamaCacheRaw = serialized;
    } else {
      window.localStorage.setItem(CACHE_STORAGE_KEY, serialized);
    }
  } catch {
    // Storage may be blocked (sandboxed iframe or private mode) — cache is optional
  }
}

export function getCachedBoard(mode: LeaderboardMode, date: string): LeaderboardBoard | null {
  const cached = readCacheStore()[boardCacheKey(mode, date)];
  if (!cached || !Array.isArray(cached.entries)) return null;
  if (Date.now() - cached.updatedAt > CACHE_MAX_AGE_MS) return null;
  return {
    mode,
    date,
    entries: cached.entries.map((entry, idx) => ({ ...entry, rank: idx + 1 })),
    playerRank: cached.playerRank,
    playerBest: cached.playerBest,
    total: cached.total,
    source: 'cache',
    updatedAt: cached.updatedAt,
  };
}

function storeBoardInCache(board: LeaderboardBoard): void {
  const store = readCacheStore();
  store[boardCacheKey(board.mode, board.date)] = {
    updatedAt: board.updatedAt,
    entries: board.entries,
    playerRank: board.playerRank,
    playerBest: board.playerBest,
    total: board.total,
  };
  // Keep the cache small: drop the oldest entries if it grows past 12 boards.
  const keys = Object.keys(store);
  if (keys.length > 12) {
    keys
      .sort((a, b) => (store[a]?.updatedAt || 0) - (store[b]?.updatedAt || 0))
      .slice(0, keys.length - 12)
      .forEach((k) => delete store[k]);
  }
  writeCacheStore(store);
}

function parseEntries(raw: unknown): LeaderboardEntry[] {
  if (!Array.isArray(raw)) return [];
  const entries: LeaderboardEntry[] = [];
  raw.forEach((item: RawEntry) => {
    if (!item || typeof item !== 'object') return;
    const score = Math.floor(Number(item.score));
    if (!Number.isFinite(score) || score < 0) return;
    const stage = Math.max(0, Math.min(10, Math.floor(Number(item.stage) || 0)));
    const combo = Math.max(1, Math.min(99, Math.floor(Number(item.combo) || 1)));
    const name = sanitizePlayerName(item.name) || 'Gardener';
    const mode: LeaderboardMode = item.mode === 'daily' ? 'daily' : 'classic';
    const date = typeof item.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.date) ? item.date : '1970-01-01';
    const ts = Number.isFinite(Number(item.ts)) ? Number(item.ts) : 0;
    entries.push({
      id: `g_${entries.length}_${ts}`,
      name,
      score,
      stage,
      combo,
      mode,
      date,
      ts,
      rank: entries.length + 1,
      isPlayer: Boolean(item.isPlayer),
    });
  });
  return entries;
}

function buildEndpointUrl(endpoint: string, params: Record<string, string | number>): string {
  const url = new URL(endpoint);
  Object.entries(params).forEach(([key, value]) => url.searchParams.set(key, String(value)));
  return url.toString();
}

class LeaderboardServerError extends Error {}

function parsePayload(data: unknown): Record<string, unknown> {
  if (!data || typeof data !== 'object') throw new Error('Leaderboard server returned no data');
  const payload = data as Record<string, unknown>;
  if (payload.ok !== true) {
    throw new LeaderboardServerError(
      typeof payload.error === 'string' ? payload.error : 'Leaderboard request failed'
    );
  }
  return payload;
}

async function fetchJsonViaFetch(url: string): Promise<Record<string, unknown>> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      method: 'GET',
      mode: 'cors',
      cache: 'no-store',
      redirect: 'follow',
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const text = await response.text();
    let data: unknown;
    try {
      data = JSON.parse(text);
    } catch {
      throw new Error('Leaderboard server returned an unexpected response');
    }
    return parsePayload(data);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * JSONP fallback for GET requests. Google Apps Script web apps answer cross-origin
 * redirects inconsistently in some browsers/iframes; loading the same JSON through a
 * temporary <script> tag sidesteps CORS entirely.
 */
function fetchJsonViaScript(url: string): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    if (typeof document === 'undefined') {
      reject(new Error('Leaderboard request failed'));
      return;
    }
    const callbackName = `__bloomiesLb_${Date.now().toString(36)}_${Math.floor(
      Math.random() * 1e9
    ).toString(36)}`;
    const globalScope = window as unknown as Record<string, unknown>;
    const script = document.createElement('script');
    let settled = false;

    const cleanup = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      script.remove();
      try {
        delete globalScope[callbackName];
      } catch {
        globalScope[callbackName] = undefined;
      }
    };

    const timer = window.setTimeout(() => {
      cleanup();
      reject(new Error('Leaderboard request timed out'));
    }, FETCH_TIMEOUT_MS);

    globalScope[callbackName] = (data: unknown) => {
      cleanup();
      try {
        resolve(parsePayload(data));
      } catch (error) {
        reject(error);
      }
    };
    script.onerror = () => {
      cleanup();
      reject(new Error('Leaderboard request failed'));
    };
    script.async = true;
    script.src = buildEndpointUrl(url, { callback: callbackName });
    document.head.appendChild(script);
  });
}

async function fetchJson(url: string): Promise<Record<string, unknown>> {
  try {
    return await fetchJsonViaFetch(url);
  } catch (fetchError) {
    // A structured error from the server (e.g. validation) won't get better via JSONP;
    // only retry when the request itself failed (network, CORS, timeout, bad payload).
    if (fetchError instanceof LeaderboardServerError) throw fetchError;
    try {
      return await fetchJsonViaScript(url);
    } catch (scriptError) {
      throw scriptError instanceof LeaderboardServerError || !(fetchError instanceof Error)
        ? scriptError
        : fetchError;
    }
  }
}

export async function fetchGlobalBoard(
  mode: LeaderboardMode,
  date: string,
  playerId: string
): Promise<LeaderboardBoard> {
  const endpoint = getLeaderboardEndpoint();
  if (!endpoint) throw new Error('Leaderboard is not configured');
  const url = buildEndpointUrl(endpoint, {
    action: 'list',
    mode,
    date,
    pid: playerId,
    limit: MAX_LEADERBOARD_ENTRIES,
  });
  const payload = await fetchJson(url);
  const entries = parseEntries(payload.entries);
  const board: LeaderboardBoard = {
    mode,
    date,
    entries,
    playerRank: Number.isFinite(Number(payload.playerRank)) ? Number(payload.playerRank) : undefined,
    playerBest: Number.isFinite(Number(payload.playerBest)) ? Number(payload.playerBest) : undefined,
    total: Number.isFinite(Number(payload.total)) ? Number(payload.total) : undefined,
    source: 'global',
    updatedAt: Date.now(),
  };
  storeBoardInCache(board);
  return board;
}

export async function submitGlobalScore(
  record: ScoreRecord,
  playerName: string,
  playerId: string
): Promise<GlobalSubmitResponse> {
  if(mockScores){
    const response=await fetch('/__mock_score',{method:'POST',body:String(record.ts),redirect:'error'});
    if(!response.ok)throw new Error('Mock submission rejected');
    return await response.json() as GlobalSubmitResponse;
  }
  const endpoint = getLeaderboardEndpoint();
  if (!endpoint) throw new Error('Leaderboard is not configured');
  const safeName = sanitizePlayerName(playerName) || 'Gardener';
  const url = buildEndpointUrl(endpoint, {
    action: 'submit',
    mode: record.mode,
    name: safeName,
    score: record.score,
    stage: record.stage,
    combo: record.combo,
    date: record.date,
    pid: sanitizePlayerId(playerId),
  });
  // Never fall back to a second write via JSONP after an ambiguous network failure.
  const payload = await fetchJsonViaFetch(url);
  const result: GlobalSubmitResponse = {
    rank: Number.isFinite(Number(payload.rank)) ? Number(payload.rank) : undefined,
    improved: Boolean(payload.improved),
    entries: Array.isArray(payload.entries) ? parseEntries(payload.entries) : undefined,
  };
  // Merge the freshly returned board into the cache when available.
  const cached = readCacheStore()[boardCacheKey(record.mode, record.date)];
  if (result.entries) {
    storeBoardInCache({
      mode: record.mode,
      date: record.date,
      entries: result.entries,
      playerRank: result.rank,
      playerBest: payload.best !== undefined && Number.isFinite(Number(payload.best)) ? Number(payload.best) : cached?.playerBest,
      total: payload.total !== undefined && Number.isFinite(Number(payload.total)) ? Number(payload.total) : cached?.total,
      source: 'global',
      updatedAt: Date.now(),
    });
  }
  return result;
}


// A player can place once per Daily Garden date. The top 25 from each day
// suffice for the top 25 performances across the whole competition.
export function weeklyBoard(days:string[], boards:LeaderboardBoard[]):LeaderboardBoard {
  const entries=boards.flatMap((board,i)=>
    (board.source==='local' ? board.entries.slice(0,1) : board.entries)
      .map(entry=>({...entry, date:days[i], id:days[i]+'_'+entry.id})))
    .sort(byScoreDesc).slice(0,MAX_LEADERBOARD_ENTRIES)
    .map((entry,i)=>({...entry,rank:i+1}));
  return {
    mode:'daily',date:days[0],entries,
    playerRank:entries.find(e=>e.isPlayer)?.rank,
    playerBest:Math.max(0,...boards.map(b=>b.playerBest||b.entries.find(e=>e.isPlayer)?.score||0)),
    source:boards.some(b=>b.source==='local')?'local':boards.some(b=>b.source==='cache')?'cache':'global',
    updatedAt:Math.min(...boards.map(b=>b.updatedAt))
  };
}
