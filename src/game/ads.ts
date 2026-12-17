import { soundEngine } from './sound';

export type PortalPlatform = 'poki' | 'crazygames' | 'standalone';

export type RewardPlacement = 'second_chance' | 'double_coins' | 'bonus_coins';

export interface AdBreakPreviewState {
  active: boolean;
  kind: 'rewarded' | 'interstitial';
  placementLabel: string;
  secondsLeft: number;
  /** True while a real portal ad is being requested or played. */
  portalAd?: boolean;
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
  private adInFlight = false;

  public detectPortal(): PortalPlatform {
    if (typeof window === 'undefined') return 'standalone';
    if (window.PokiSDK) return 'poki';
    if (window.CrazyGames?.SDK) return 'crazygames';
    return 'standalone';
  }

  public getPlatform(): PortalPlatform {
    return this.platform;
  }

  public setPreviewListener(listener: PreviewListener | null) {
    this.previewListener = listener;
  }

  public async init(): Promise<PortalPlatform> {
    if (this.initialized) return this.platform;
    this.platform = this.detectPortal();

    try {
      if (this.platform === 'poki' && window.PokiSDK) {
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
      // Never block game launch if an ad-blocker or portal script rejects init
      this.platform = 'standalone';
    }

    this.initialized = true;
    // Send a gameplayStart that arrived while the SDK was still initializing.
    if (this.isPlayingSignalActive) this.sendGameplayStart();
    return this.platform;
  }

  private sendGameplayStart() {
    try {
      if (this.platform === 'poki') {
        window.PokiSDK?.gameplayStart();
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
      } else if (this.platform === 'crazygames') {
        window.CrazyGames?.SDK.game.gameplayStop();
      }
    } catch {
      // Ignore portal hook errors
    }
  }

  public gameplayStart() {
    if (this.isPlayingSignalActive) return;
    this.isPlayingSignalActive = true;
    if (!this.initialized) return;
    this.sendGameplayStart();
  }

  public gameplayStop() {
    if (!this.isPlayingSignalActive) return;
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

  private runStandalonePreview(
    kind: 'rewarded' | 'interstitial',
    placementLabel: string,
    durationSec: number
  ): Promise<boolean> {
    return new Promise((resolve) => {
      let remaining = durationSec;
      // Standalone demo break: mute the game while our simulated break is on screen.
      soundEngine.setAdMuted(true);
      this.previewListener?.({
        active: true,
        kind,
        placementLabel,
        secondsLeft: remaining,
      });

      const interval = window.setInterval(() => {
        remaining -= 1;
        if (remaining <= 0) {
          window.clearInterval(interval);
          this.previewListener?.({
            active: false,
            kind,
            placementLabel,
            secondsLeft: 0,
          });
          resolve(true);
        } else {
          this.previewListener?.({
            active: true,
            kind,
            placementLabel,
            secondsLeft: remaining,
          });
        }
      }, 1000);
    });
  }

  public async showRewardedAd(placement: RewardPlacement): Promise<boolean> {
    if (this.adInFlight) return false;
    this.adInFlight = true;

    const wasPlaying = this.isPlayingSignalActive;
    if (wasPlaying) this.gameplayStop();

    const labels: Record<RewardPlacement, string> = {
      second_chance: 'Second Chance — Clear Top Row',
      double_coins: 'Double Coins Bonus',
      bonus_coins: '+50 Blossom Coins',
    };

    let rewarded = false;
    let portalAdShown = false;

    try {
      if (this.platform === 'poki' && window.PokiSDK) {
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
      } else {
        rewarded = await this.runStandalonePreview('rewarded', labels[placement], 3);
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

  public async showInterstitialAd(): Promise<void> {
    if (this.adInFlight) return;
    this.adInFlight = true;

    const wasPlaying = this.isPlayingSignalActive;
    if (wasPlaying) this.gameplayStop();

    let portalAdShown = false;

    try {
      if (this.platform === 'poki' && window.PokiSDK) {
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
      } else {
        await this.runStandalonePreview('interstitial', 'Between-Round Garden Break', 2);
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
