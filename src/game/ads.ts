import {
  eventName,
  getPlaygamaBridge,
  type PlaygamaAdState,
} from './playgama';
import type { PowerUpType } from './types';
import { soundEngine } from './sound';

export type PortalPlatform = 'poki' | 'crazygames' | 'playgama' | 'standalone';

export type RewardPlacement = 'second_chance' | 'double_coins' | 'bonus_coins' | 'rain_refill';

export interface AdBreakPreviewState {
  active: boolean;
  kind: 'rewarded' | 'interstitial';
  placementLabel: string;
  secondsLeft: number;
  /** True while a real portal ad is being requested or played. */
  portalAd?: boolean;
  promo?: { power: PowerUpType; close: () => void };

}

declare global {
  interface Window {
    bloomiesPowerAd?: (placement: {
      type: 'pause'; name: string; beforeAd(): void; afterAd(): void; adBreakDone(): void;
    }) => void;
  }
}

interface PokiSDKGlobal {
  init: () => Promise<void>;
  gameLoadingFinished: () => void;
  gameplayStart: () => void;
  gameplayStop: () => void;
  happytime: (intensity?: number) => void;
  commercialBreak: (cb?: () => void) => Promise<void>;
  rewardedBreak: (cb?: () => void) => Promise<boolean>;
}

interface CrazyGamesSDKGlobal {
  SDK: {
    init: () => Promise<void>;
    /** 'disabled' on domains that are not CrazyGames (after init settles). */
    environment: 'uninitialized' | 'local' | 'crazygames' | 'disabled';
    game: {
      loadingStart: () => void;
      loadingStop: () => void;
      gameplayStart: () => void;
      gameplayStop: () => void;
      happytime: () => void;
    };
    ad: {
      requestAd: (
        type: 'midgame' | 'rewarded',
        callbacks: {
          adStarted?: () => void;
          adFinished?: () => void;
          adError?: (error: unknown) => void;
        }
      ) => void;
    };
  };
}

declare global {
  interface Window {
    PokiSDK?: PokiSDKGlobal;
    CrazyGames?: CrazyGamesSDKGlobal;
  }
}

export type PreviewListener = (state: AdBreakPreviewState) => void;

class PortalAdService {
  private platform: PortalPlatform = 'standalone';
  private initialized = false;
  private isPlayingSignalActive = false;
  private previewListener: PreviewListener | null = null;
  private activeSince = 0;
  private playMs = 0;
  private pauseBreakUsed = false;
  private nextBreakAt = 0;

  public beginRound() {
    this.activeSince = performance.now();
    this.playMs = 0;
    this.pauseBreakUsed = false;
  }

  // Only a deliberate player pause qualifies. Backgrounding, SDK pauses,
  // menus and time watching ads never advance the gameplay clock.
  public manualPause() {
    if (this.platform !== 'playgama' || !this.isPlayingSignalActive) return;
    this.gameplayStop();
    if (this.pauseBreakUsed || this.playMs < 150_000 || !this.isInterstitialAvailable()) return;
    if (this.adInFlight || performance.now() < this.nextBreakAt) return;
    this.pauseBreakUsed = true;
    void this.showInterstitialAd('manual_pause');
  }

  private adInFlight = false;
  private playgamaListenersAttached = false;
  private playgamaInterstitialWaiters: Array<(state: PlaygamaAdState) => void> = [];
  private playgamaRewardedWaiters: Array<(state: PlaygamaAdState) => void> = [];

  public detectPortal(): PortalPlatform {
    if (typeof window === 'undefined') return 'standalone';
    // The Playgama build is the only build that loads playgama-bridge.js.
    if (window.bridge && typeof window.bridge.initialize === 'function') return 'playgama';
    if (window.PokiSDK) return 'poki';
    if (window.CrazyGames?.SDK) return 'crazygames';
    return 'standalone';
  }

  public getPlatform(): PortalPlatform {
    return this.platform;
  }

  get busy() { return this.adInFlight; }

  // Only the website bundle supplies this hook. Other portal builds keep their own breaks.
  public powerBreak(power: PowerUpType, removed: boolean) {
    const request = window.bloomiesPowerAd;
    if (!request || removed || this.adInFlight || this.platform !== 'standalone' ||
        window.location.origin !== 'https://bloomies.mustacreations.workers.dev') return;

    this.adInFlight = true;
    soundEngine.setAdMuted(true);
    const base = { kind: 'interstitial' as const, placementLabel: power, secondsLeft: 0 };
    const show = (state: Partial<AdBreakPreviewState>) =>
      this.previewListener?.({ ...base, active: true, ...state });
    let phase: 'waiting' | 'paid' | 'promo' | 'done' = 'waiting';
    let timer = 0;
    const finish = () => {
      if (phase === 'done') return;
      phase = 'done';
      clearTimeout(timer);
      this.adInFlight = false;
      soundEngine.setAdMuted(false);
      this.previewListener?.({ ...base, active: false });
    };
    const fallback = () => {
      if (phase !== 'waiting') return;
      phase = 'promo';
      clearTimeout(timer);
      timer = window.setTimeout(finish, 3000);
      show({ promo: { power, close: finish } });
    };
    show({ portalAd: true });
    timer = window.setTimeout(fallback, 1800);
    try {
      request({
        type: 'pause', name: 'power-' + power,
        beforeAd: () => {
          if (phase === 'done' || phase === 'paid') return;
          clearTimeout(timer);
          phase = 'paid';
          show({ portalAd: true });
          timer = window.setTimeout(finish, 120000);
        },
        afterAd: finish,
        adBreakDone: () => phase === 'paid' ? finish() : fallback(),
      });
    } catch { fallback(); }
  }

  public isRewardedAvailable(): boolean {
    if (this.platform === 'playgama') {
      const bridge = getPlaygamaBridge();
      return bridge?.advertisement?.isRewardedSupported === true;
    }
    return this.platform !== 'standalone';
  }

  /** True when interstitial ads are actually available on the current platform. */
  public isInterstitialAvailable(): boolean {
    if (this.platform === 'playgama') {
      const bridge = getPlaygamaBridge();
      return bridge?.advertisement?.isInterstitialSupported === true;
    }
    return this.platform !== 'standalone';
  }

  public setPreviewListener(listener: PreviewListener | null) {
    this.previewListener = listener;
  }

  public async init(): Promise<PortalPlatform> {
    if (this.initialized) return this.platform;
    this.platform = this.detectPortal();

    try {
      if (this.platform === 'playgama') {
        // Bridge.initialize() already ran in the boot sequence before the game loaded.
        this.attachPlaygamaAdListeners();
      } else if (this.platform === 'poki' && window.PokiSDK) {
        await window.PokiSDK.init();
        window.PokiSDK.gameLoadingFinished();
      } else if (this.platform === 'crazygames' && window.CrazyGames?.SDK) {
        const sdk = window.CrazyGames.SDK;
        await sdk.init();
        // SDK v3 resolves with environment "disabled" on domains that are not CrazyGames.
        if (sdk.environment === 'disabled') {
          this.platform = 'standalone';
        } else {
          sdk.game.loadingStop();
        }
      }
    } catch {
      // Never block game launch if an ad-blocker or portal script rejects init.
      // On Playgama, stay in playgama mode so no non-Bridge ads/requests run.
      if (this.platform !== 'playgama') this.platform = 'standalone';
    }

    this.initialized = true;
    // Send a gameplayStart that arrived while the SDK was still initializing.
    if (this.isPlayingSignalActive) this.sendGameplayStart();
    return this.platform;
  }

  private attachPlaygamaAdListeners(): void {
    if (this.playgamaListenersAttached) return;
    const bridge = getPlaygamaBridge();
    const ads = bridge?.advertisement;
    if (!bridge || !ads || typeof ads.on !== 'function') return;
    this.playgamaListenersAttached = true;

    ads.on(eventName(bridge, 'INTERSTITIAL_STATE_CHANGED', 'interstitial_state_changed'), (raw: unknown) => {
      const state = String(raw) as PlaygamaAdState;
      this.playgamaInterstitialWaiters.slice().forEach((fn) => fn(state));
    });
    ads.on(eventName(bridge, 'REWARDED_STATE_CHANGED', 'rewarded_state_changed'), (raw: unknown) => {
      const state = String(raw) as PlaygamaAdState;
      this.playgamaRewardedWaiters.slice().forEach((fn) => fn(state));
    });
  }

  // Separate deadlines for a missing response and an ad that opened but never
  // closes. Only a rewarded event can grant anything, including on timeout.
  private requestPlaygamaAd(kind: 'interstitial' | 'rewarded', placement: string): Promise<boolean> {
    const ads = getPlaygamaBridge()?.advertisement;
    if (!ads || [ads.interstitialState, ads.rewardedState].some(s => s === 'opened' || s === 'loading')) {
      return Promise.resolve(false);
    }
    const waiters = kind === 'rewarded' ? this.playgamaRewardedWaiters : this.playgamaInterstitialWaiters;
    return new Promise(resolve => {
      let earned = false;
      let opened = false;
      let timer = 0;
      const finish = () => {
        const i = waiters.indexOf(onState);
        if (i < 0) return;
        waiters.splice(i, 1);
        window.clearTimeout(timer);
        if (opened || earned) this.nextBreakAt = performance.now() + 120_000;
        resolve(earned);
      };
      const arm = (ms: number) => {
        window.clearTimeout(timer);
        timer = window.setTimeout(finish, ms);
      };
      const onState = (state: PlaygamaAdState) => {
        if (state === 'failed') earned = false;
        if (state === 'closed' || state === 'failed') finish();
        else if (state === 'opened' && !opened && !earned) {
          opened = true;
          arm(120_000);
        } else if (state === 'rewarded' && kind === 'rewarded' && !earned) {
          earned = true;
          // A rewarded event can precede dismissal by an entire end card.
          arm(120_000);
        }
      };
      waiters.push(onState);
      arm(12_000);
      try {
        const request = kind === 'rewarded' ? ads.showRewarded(placement) : ads.showInterstitial(placement);
        void Promise.resolve(request).catch(finish);
        // Bridge can suppress a duplicate failure event during its cooldown.
        const state = kind === 'rewarded' ? ads.rewardedState : ads.interstitialState;
        if (state === 'failed' && !opened) finish();
      } catch {
        finish();
      }
    });
  }

  private signalPlaygama(message: 'gameplay_started' | 'gameplay_stopped') {
    const platform = getPlaygamaBridge()?.platform;
    if (platform) void Promise.resolve(platform.sendMessage(message)).catch(() => {});
  }

  private sendGameplayStart() {
    try {
      if (this.platform === 'poki') {
        window.PokiSDK?.gameplayStart();
      } else if (this.platform === 'playgama') {
        this.signalPlaygama('gameplay_started');
      } else if (this.platform === 'crazygames') {
        window.CrazyGames?.SDK.game.gameplayStart();
      }
    } catch {
      // Ignore portal hook errors
    }
  }

  private sendGameplayStop() {
    try {
      if (this.platform === 'poki') {
        window.PokiSDK?.gameplayStop();
      } else if (this.platform === 'playgama') {
        this.signalPlaygama('gameplay_stopped');
      } else if (this.platform === 'crazygames') {
        window.CrazyGames?.SDK.game.gameplayStop();
      }
    } catch {
      // Ignore portal hook errors
    }
  }

  public gameplayStart() {
    if (this.isPlayingSignalActive) return;
    this.activeSince = performance.now();
    this.isPlayingSignalActive = true;
    if (!this.initialized) return;
    this.sendGameplayStart();
  }

  public gameplayStop() {
    if (!this.isPlayingSignalActive) return;
    this.playMs += performance.now() - this.activeSince;
    this.isPlayingSignalActive = false;
    if (!this.initialized) return;
    this.sendGameplayStop();
  }

  public happyTime() {
    if (!this.initialized) return;
    try {
      if (this.platform === 'poki') {
        window.PokiSDK?.happytime(1);
      } else if (this.platform === 'crazygames') {
        window.CrazyGames?.SDK.game.happytime();
      }
    } catch {
      // Ignore portal hook errors
    }
  }

  /** Blocking overlay state: shown while a portal ad is requested/played. */
  private setPortalAdOverlay(
    active: boolean,
    kind: 'rewarded' | 'interstitial',
    placementLabel: string
  ) {
    this.previewListener?.({
      active,
      kind,
      placementLabel,
      secondsLeft: 0,
      portalAd: active,
    });
  }

  public async showRewardedAd(placement: RewardPlacement): Promise<boolean> {
    if (this.adInFlight) return false;
    if (this.platform === 'playgama' && !this.isRewardedAvailable()) return false;
    this.adInFlight = true;

    const wasPlaying = this.isPlayingSignalActive;
    if (wasPlaying) this.gameplayStop();

    const labels: Record<RewardPlacement, string> = {
      second_chance: 'Second Chance — Clear Top Row',
      double_coins: 'Double Coins Bonus',
      rain_refill: '+1 Rain',
      bonus_coins: '+50 Blossom Coins',
    };

    let rewarded = false;
    let portalAdShown = false;

    try {
      if (this.platform === 'playgama') {
        // Keep the game paused, blocked and muted while the ad is requested/played.
        this.setPortalAdOverlay(true, 'rewarded', labels[placement]);
        portalAdShown = true;
        soundEngine.setAdMuted(true);
        rewarded = await this.requestPlaygamaAd('rewarded', placement);
      } else if (this.platform === 'poki' && window.PokiSDK) {
        rewarded = await window.PokiSDK.rewardedBreak(() => {
          soundEngine.setAdMuted(true);
        });
      } else if (this.platform === 'crazygames' && window.CrazyGames?.SDK) {
        // Block the UI while the ad is requested/played; mute only once the ad starts.
        this.setPortalAdOverlay(true, 'rewarded', labels[placement]);
        portalAdShown = true;
        rewarded = await new Promise<boolean>((resolve) => {
          window.CrazyGames!.SDK.ad.requestAd('rewarded', {
            adStarted: () => soundEngine.setAdMuted(true),
            adFinished: () => resolve(true),
            adError: () => resolve(false),
          });
        });
      }
    } catch {
      rewarded = false;
    } finally {
      soundEngine.setAdMuted(false);
      if (portalAdShown) this.setPortalAdOverlay(false, 'rewarded', '');
      this.adInFlight = false;
    }

    return rewarded;
  }

  public async showInterstitialAd(placement: 'game_over' | 'manual_pause' = 'game_over'): Promise<void> {
    if (this.platform === 'playgama' && performance.now() < this.nextBreakAt) return;
    if (this.adInFlight) return;
    if (this.platform === 'playgama' && !this.isInterstitialAvailable()) return;
    this.adInFlight = true;

    const wasPlaying = this.isPlayingSignalActive;
    if (wasPlaying) this.gameplayStop();

    let portalAdShown = false;

    try {
      if (this.platform === 'playgama') {
        this.setPortalAdOverlay(true, 'interstitial', '');
        portalAdShown = true;
        soundEngine.setAdMuted(true);
        await this.requestPlaygamaAd('interstitial', placement);
      } else if (this.platform === 'poki' && window.PokiSDK) {
        await window.PokiSDK.commercialBreak(() => {
          soundEngine.setAdMuted(true);
        });
      } else if (this.platform === 'crazygames' && window.CrazyGames?.SDK) {
        this.setPortalAdOverlay(true, 'interstitial', '');
        portalAdShown = true;
        await new Promise<void>((resolve) => {
          window.CrazyGames!.SDK.ad.requestAd('midgame', {
            adStarted: () => soundEngine.setAdMuted(true),
            adFinished: () => resolve(),
            adError: () => resolve(),
          });
        });
      }
    } catch {
      // Never block restart if an ad fails to fill
    } finally {
      soundEngine.setAdMuted(false);
      if (portalAdShown) this.setPortalAdOverlay(false, 'interstitial', '');
      this.adInFlight = false;
    }
  }
}

export const portalAds = new PortalAdService();
