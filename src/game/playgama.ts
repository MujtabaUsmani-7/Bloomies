import { useSyncExternalStore } from 'react';

/**
 * Playgama Bridge integration layer.
 *
 * This module is only active when the Playgama build (the only build that loads
 * ./playgama-bridge.js) is running. Every other portal build has no window.bridge
 * and keeps its existing localStorage / portal behavior untouched.
 */

export type PlaygamaDeviceType = 'mobile' | 'tablet' | 'desktop' | 'tv' | 'unknown';
export type PlaygamaAdState = 'loading' | 'opened' | 'closed' | 'failed' | 'rewarded';

export interface PlaygamaPlatformModule {
  id?: string;
  language?: string;
  isAudioEnabled?: boolean;
  isPaused?: boolean;
  isExternalLinksAllowed?: boolean;
  isExternalCallsSupported?: boolean;
  sendMessage: (message: string, data?: Record<string, unknown>) => Promise<void> | void;
  on: (event: string, handler: (...args: unknown[]) => void) => void;
  off?: (event: string, handler: (...args: unknown[]) => void) => void;
}

export interface PlaygamaAdvertisementModule {
  isInterstitialSupported?: boolean;
  isRewardedSupported?: boolean;
  interstitialState?: PlaygamaAdState;
  rewardedState?: PlaygamaAdState;
  on: (event: string, handler: (...args: unknown[]) => void) => void;
  off?: (event: string, handler: (...args: unknown[]) => void) => void;
  showInterstitial: (placement?: string) => void;
  showRewarded: (placement?: string) => void;
  preloadInterstitial?: (placement?: string) => void;
  preloadRewarded?: (placement?: string) => void;
}

export interface PlaygamaStorageModule {
  get: (keys: string | string[]) => Promise<unknown>;
  set: (keys: string | string[], values: unknown[] | unknown) => Promise<void>;
}

export interface PlaygamaBridge {
  initialize: () => Promise<void>;
  isInitialized?: boolean;
  version?: string;
  platform: PlaygamaPlatformModule;
  advertisement: PlaygamaAdvertisementModule;
  device?: { type?: string };
  storage: PlaygamaStorageModule;
  EVENT_NAME?: Record<string, string>;
  setGameLoadingProgress: (progress: number) => void;
}

declare global {
  interface Window {
    bridge?: PlaygamaBridge;
    playgamaBridge?: PlaygamaBridge;
  }
}

export interface PlaygamaState {
  /** True in the Playgama build after boot starts. */
  active: boolean;
  /** True after bridge.initialize() resolved. */
  ready: boolean;
  sessionOnly?: boolean;
  audioEnabled: boolean;
  paused: boolean;
  deviceType: PlaygamaDeviceType;
  language: string;
  locale: 'en';
}

const DEFAULT_STATE: PlaygamaState = Object.freeze({
  active: false,
  ready: false,
  audioEnabled: true,
  paused: false,
  deviceType: 'desktop',
  language: 'en',
  locale: 'en',
});

/** Keys loaded in one storage.get([...]) call before the game renders. */
export const BRIDGE_STORAGE_KEYS = [
  'bloomies_garden_progress_v1',
  'bloomies_wild_records_v1',
] as const;

const SAVE_DEBOUNCE_MS = 500;
const SAVE_RETRY_MS = 2500;

let state: PlaygamaState = DEFAULT_STATE;
let initialized = false;
let storageLoaded = false;

// A missing SDK callback must never trap the player on a blank screen.
async function bounded<T>(request: Promise<T>, ms: number): Promise<T> {
  let timer = 0;
  try {
    return await Promise.race([request, new Promise<never>((_, reject) => {
      timer = window.setTimeout(() => reject(new Error('Bridge timeout')), ms);
    })]);
  } finally {
    window.clearTimeout(timer);
  }
}
let gameReadySent = false;
let globalSaveListenersAttached = false;
let saveTimer: number | null = null;
const listeners = new Set<() => void>();
const bridgeValues = new Map<string, string | null>();
const pendingSaves = new Map<string, string>();

function emitStateChange(): void {
  listeners.forEach((listener) => {
    try {
      listener();
    } catch {
      // A UI listener must never break platform events.
    }
  });
}

function updateState(patch: Partial<PlaygamaState>): void {
  state = { ...state, ...patch };
  emitStateChange();
}

/** True only in the Playgama build (where the Bridge script is present). */
export function isPlaygamaBuild(): boolean {
  return (
    typeof window !== 'undefined' &&
    (typeof window.bridge?.initialize === 'function' ||
      (typeof document !== 'undefined' && document.documentElement?.dataset?.portal === 'playgama'))
  );
}

/** True for code paths that need to avoid non-Bridge persistence/external calls. */
export function isPlaygamaMode(): boolean {
  return isPlaygamaBuild();
}

export function getPlaygamaBridge(): PlaygamaBridge | null {
  if (typeof window === 'undefined') return null;
  const bridge = window.bridge;
  if (!bridge || !initialized || bridge.isInitialized === false) return null;
  return bridge;
}

export function eventName(
  bridge: PlaygamaBridge,
  key:
    | 'AUDIO_STATE_CHANGED'
    | 'PAUSE_STATE_CHANGED'
    | 'INTERSTITIAL_STATE_CHANGED'
    | 'REWARDED_STATE_CHANGED'
    | 'BANNER_STATE_CHANGED',
  fallback: string
): string {
  return bridge.EVENT_NAME?.[key] || fallback;
}

export function subscribePlaygamaState(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getPlaygamaState(): PlaygamaState {
  return state;
}

/** React binding for the Playgama platform state (SSR-safe snapshot fallback). */
export function usePlaygamaState(): PlaygamaState {
  return useSyncExternalStore(subscribePlaygamaState, getPlaygamaState, getPlaygamaState);
}

function normalizeDeviceType(raw: unknown): PlaygamaDeviceType {
  return raw === 'mobile' || raw === 'tablet' || raw === 'desktop' || raw === 'tv'
    ? raw
    : 'unknown';
}

/**
 * Read platform.language once after initialization and pick the supported UI
 * language. English is the only declared language and also the fallback.
 */
function resolveLocale(platformLanguage: unknown): { language: string; locale: 'en' } {
  const language =
    typeof platformLanguage === 'string' && platformLanguage.trim()
      ? platformLanguage.trim().toLowerCase()
      : 'en';
  return { language, locale: 'en' };
}

function normalizeStoredValue(value: unknown): string | null {
  if (typeof value === 'string') return value;
  if (value == null) return null;
  if (typeof value === 'object') {
    try {
      return JSON.stringify(value);
    } catch {
      return null;
    }
  }
  return String(value);
}

function storeResult(keys: readonly string[], result: unknown): void {
  if (Array.isArray(result)) {
    keys.forEach((key, index) => bridgeValues.set(key, normalizeStoredValue(result[index])));
    return;
  }
  if (result && typeof result === 'object') {
    const record = result as Record<string, unknown>;
    keys.forEach((key) => bridgeValues.set(key, normalizeStoredValue(record[key])));
    return;
  }
  keys.forEach((key) => {
    if (!bridgeValues.has(key)) bridgeValues.set(key, null);
  });
}

/** Load all important values in one Bridge call before the game is shown. */
async function loadBridgeValues(keys: readonly string[]): Promise<void> {
  const bridge = getPlaygamaBridge();
  if (!bridge) return;
  try {
    const result = await bounded(bridge.storage.get([...keys]), 5000);
    if (!result || typeof result !== 'object') throw new Error('Missing save response');
    storeResult(keys, result);
    storageLoaded = true;
  } catch {
    keys.forEach((key) => bridgeValues.set(key, normalizeStoredValue(null)));
  }
}

export function getBridgeValue(key: string): string | null {
  return bridgeValues.get(key) ?? null;
}

function scheduleSaveFlush(delay = SAVE_DEBOUNCE_MS): void {
  if (typeof window === 'undefined') return;
  if (saveTimer !== null) window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    saveTimer = null;
    void flushBridgeSaves();
  }, delay);
}

/**
 * Queue a value for Bridge Storage. The in-memory cache updates immediately so
 * a reload/rotation/ad always reads the latest value; writes are debounced and
 * batched into one storage.set([...keys], [...values]) call.
 */
export function setBridgeValue(key: string, value: string): void {
  if (bridgeValues.get(key) === value) return;
  bridgeValues.set(key, value);
  // An unread cloud save may contain progress. Keep this session in memory only.
  if (!storageLoaded) return;
  pendingSaves.set(key, value);
  if (!initialized) return;
  scheduleSaveFlush();
}

export async function flushBridgeSaves(): Promise<void> {
  if (typeof window === 'undefined') return;
  if (saveTimer !== null) {
    window.clearTimeout(saveTimer);
    saveTimer = null;
  }
  if (pendingSaves.size === 0) return;
  const bridge = getPlaygamaBridge();
  if (!bridge) return;

  const batch = new Map(pendingSaves);
  pendingSaves.clear();
  const keys = [...batch.keys()];
  const values = keys.map((key) => batch.get(key) as string);
  try {
    await bridge.storage.set(keys, values);
  } catch {
    // Keep the values for a later retry; the game keeps running in memory.
    batch.forEach((value, key) => {
      if (!pendingSaves.has(key)) pendingSaves.set(key, value);
    });
    scheduleSaveFlush(SAVE_RETRY_MS);
  }
}

function attachSaveFlushListeners(): void {
  if (globalSaveListenersAttached || typeof window === 'undefined') return;
  globalSaveListenersAttached = true;
  window.addEventListener('pagehide', () => {
    void flushBridgeSaves();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void flushBridgeSaves();
  });
}

/**
 * Must run before the React app is imported/rendered. Resolves true only in the
 * Playgama build. Initializes Bridge, reads platform.language, loads saved
 * progress through Bridge Storage, and subscribes to audio/pause events.
 */
export async function initPlaygamaRuntime(onInitialized: () => void): Promise<boolean> {
  if (!isPlaygamaBuild()) return false;
  const bridge = window.bridge as PlaygamaBridge;
  if (typeof document !== 'undefined') {
    document.documentElement.classList.add('playgama-mode');
  }
  updateState({ active: true });

  try {
    await bounded(bridge.initialize(), 8000);
    initialized = true;
    onInitialized();

    if (typeof document !== 'undefined') {
      document.documentElement.lang = 'en';
      document.documentElement.classList.add('playgama-mode');
    }

    const { language, locale } = resolveLocale(bridge.platform.language);
    let audioEnabled = bridge.platform.isAudioEnabled !== false;
    let paused = bridge.platform.isPaused === true;
    const ads = bridge.advertisement;
    if (ads?.interstitialState === 'opened' || ads?.rewardedState === 'opened') {
      paused = true;
    }

    const audioEvent = eventName(bridge, 'AUDIO_STATE_CHANGED', 'audio_state_changed');
    const pauseEvent = eventName(bridge, 'PAUSE_STATE_CHANGED', 'pause_state_changed');
    bridge.platform.on(audioEvent, (enabled: unknown) => {
      audioEnabled = Boolean(enabled);
      updateState({ audioEnabled });
    });
    bridge.platform.on(pauseEvent, (isPaused: unknown) => {
      paused = Boolean(isPaused);
      updateState({ paused });
    });

    attachSaveFlushListeners();
    updateState({
      active: true,
      ready: true,
      audioEnabled,
      paused,
      deviceType: normalizeDeviceType(bridge.device?.type),
      language,
      locale,
    });

    // Required: read every key we need in one storage.get call before showing gameplay.
    await loadBridgeValues(BRIDGE_STORAGE_KEYS);
    updateState({ sessionOnly: !storageLoaded });
    return true;
  } catch {
    // Bridge should always work on Playgama; if it cannot initialize, keep the
    // game playable without localStorage or external calls.
    updateState({
      active: true,
      ready: false,
      sessionOnly: true,
      deviceType: 'desktop',
      language: 'en',
      locale: 'en',
    });
    return true;
  }
}

export function setGameLoadingProgress(percent: number): void {
  const bridge = getPlaygamaBridge();
  if (!bridge) return;
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  try {
    bridge.setGameLoadingProgress(clamped);
  } catch {
    // Loading progress is best-effort after Bridge initialization.
  }
}

export function markGameReady(): void {
  if (gameReadySent) return;
  const bridge = getPlaygamaBridge();
  if (!bridge) return;
  gameReadySent = true;
  // A synchronous throw or explicit rejection can occur during the host handshake.
  // Never retry a pending or successful send.
  const deliver = async () => {
    for (const delay of [0, 300, 1200]) {
      if (delay) await new Promise(resolve => window.setTimeout(resolve, delay));
      try {
        await bridge.platform.sendMessage('game_ready');
        return;
      } catch { /* bounded retry */ }
    }
    console.warn('Playgama ready message failed');
  };
  void deliver();
}
