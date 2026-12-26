/**
 * Official CrazyGames SDK v3 Platform Adapter for Cricket Blitz 3D.
 *
 * Follows current CrazyGames HTML5 SDK v3 docs:
 *  - Script: https://sdk.crazygames.com/crazygames-sdk-v3.js
 *  - Async init(): await window.CrazyGames.SDK.init()
 *  - Environment check: 'crazygames' | 'local' | 'disabled'
 *  - Loading events: game.loadingStart() / game.loadingStop()
 *  - Gameplay events: game.gameplayStart() / game.gameplayStop()
 *  - Audio settings: game.settings.muteAudio + game.addSettingsChangeListener()
 *  - Ads: ad.requestAd('midgame' | 'rewarded', { adStarted, adFinished, adError })
 *
 * Safe outside CrazyGames: never throws, never fakes SDK behavior, and keeps
 * the game 100% playable standalone or when ad blockers prevent SDK loading.
 */
export class CrazyGamesAdapter {
  constructor() {
    this.sdk = null;
    this.available = false;
    this.environment = 'standalone'; // 'crazygames' | 'local' | 'disabled' | 'standalone'
    this.platformMuted = false;
    this.isGameplayActive = false;
    this.isLoadingActive = false;
    this.isAdPlaying = false;

    this._settingsListener = null;
    this._onMuteChange = null;
    this._lastMidgameAdAt = 0;
    this._midgameCooldownMs = 90000; // Conservative cooldown between midgame breaks
  }

  /**
   * Waits briefly for the async SDK script tag to attach window.CrazyGames.SDK,
   * then calls SDK.init() with a hard timeout so boot never hangs outside CrazyGames.
   */
  async init({ onMuteChange } = {}) {
    this._onMuteChange = typeof onMuteChange === 'function' ? onMuteChange : null;

    const sdk = await this._waitForSdk(1800);
    if (!sdk || typeof sdk.init !== 'function') {
      this.available = false;
      this.environment = 'standalone';
      return { available: false, environment: this.environment };
    }

    try {
      await Promise.race([
        sdk.init(),
        new Promise((_, reject) =>
          window.setTimeout(() => reject(new Error('CrazyGames SDK init timeout')), 4500)
        ),
      ]);

      const env = sdk.environment || 'disabled';
      this.environment = env;

      if (env === 'disabled') {
        this.available = false;
        return { available: false, environment: env };
      }

      this.sdk = sdk;
      this.available = true;
      this._bindSettingsListener();

      return { available: true, environment: env };
    } catch {
      this.sdk = null;
      this.available = false;
      this.environment = 'standalone';
      return { available: false, environment: this.environment };
    }
  }

  _waitForSdk(timeoutMs) {
    if (typeof window === 'undefined') return Promise.resolve(null);
    if (window.CrazyGames && window.CrazyGames.SDK) {
      return Promise.resolve(window.CrazyGames.SDK);
    }

    return new Promise((resolve) => {
      const start = performance.now();
      const poll = () => {
        if (window.CrazyGames && window.CrazyGames.SDK) {
          resolve(window.CrazyGames.SDK);
          return;
        }
        if (performance.now() - start >= timeoutMs) {
          resolve(null);
          return;
        }
        window.setTimeout(poll, 80);
      };
      window.setTimeout(poll, 60);
    });
  }

  _bindSettingsListener() {
    if (!this.sdk || !this.sdk.game) return;

    try {
      const settings = this.sdk.game.settings;
      if (settings && typeof settings.muteAudio === 'boolean') {
        this.platformMuted = settings.muteAudio;
        if (this._onMuteChange) {
          this._onMuteChange(this.platformMuted);
        }
      }

      if (typeof this.sdk.game.addSettingsChangeListener === 'function') {
        this._settingsListener = (newSettings) => {
          if (newSettings && typeof newSettings.muteAudio === 'boolean') {
            this.platformMuted = newSettings.muteAudio;
            if (this._onMuteChange) {
              this._onMuteChange(this.platformMuted);
            }
          }
        };
        this.sdk.game.addSettingsChangeListener(this._settingsListener);
      }
    } catch {
      // Ignore settings read failures on unsupported SDK environments
    }
  }

  loadingStart() {
    if (!this.available || this.isLoadingActive || !this.sdk || !this.sdk.game) return;
    if (typeof this.sdk.game.loadingStart !== 'function') return;
    try {
      this.isLoadingActive = true;
      this.sdk.game.loadingStart();
    } catch {
      // Safe no-op
    }
  }

  loadingStop() {
    if (!this.available || !this.isLoadingActive || !this.sdk || !this.sdk.game) return;
    if (typeof this.sdk.game.loadingStop !== 'function') return;
    try {
      this.isLoadingActive = false;
      this.sdk.game.loadingStop();
    } catch {
      // Safe no-op
    }
  }

  gameplayStart() {
    if (!this.available || this.isGameplayActive || this.isAdPlaying) return;
    if (!this.sdk || !this.sdk.game || typeof this.sdk.game.gameplayStart !== 'function') return;
    try {
      this.isGameplayActive = true;
      this.sdk.game.gameplayStart();
    } catch {
      // Safe no-op
    }
  }

  gameplayStop() {
    if (!this.available || !this.isGameplayActive) return;
    if (!this.sdk || !this.sdk.game || typeof this.sdk.game.gameplayStop !== 'function') return;
    try {
      this.isGameplayActive = false;
      this.sdk.game.gameplayStop();
    } catch {
      // Safe no-op
    }
  }

  /**
   * Requests an official CrazyGames midgame ad at appropriate natural breaks
   * (e.g., after a match completes, before starting the next match).
   * Respects cooldown and executes callbacks safely if unavailable or errored.
   */
  requestMidgameAd({ onStart, onComplete } = {}) {
    const finish = () => {
      this.isAdPlaying = false;
      if (typeof onComplete === 'function') onComplete();
    };

    if (!this.available || !this.sdk || !this.sdk.ad || typeof this.sdk.ad.requestAd !== 'function') {
      finish();
      return false;
    }

    if (this.isAdPlaying) {
      return false;
    }

    const now = performance.now();
    if (this._lastMidgameAdAt > 0 && now - this._lastMidgameAdAt < this._midgameCooldownMs) {
      finish();
      return false;
    }

    this._lastMidgameAdAt = now;
    this.isAdPlaying = true;
    this.gameplayStop();

    try {
      this.sdk.ad.requestAd('midgame', {
        adStarted: () => {
          if (typeof onStart === 'function') onStart();
        },
        adFinished: () => {
          finish();
        },
        adError: () => {
          finish();
        },
      });
      return true;
    } catch {
      finish();
      return false;
    }
  }

  /**
   * Official rewarded video ad hook prepared for future optional rewards.
   * Never fakes a reward when outside CrazyGames.
   */
  requestRewardedAd({ onStart, onReward, onComplete } = {}) {
    const finish = () => {
      this.isAdPlaying = false;
      if (typeof onComplete === 'function') onComplete();
    };

    if (!this.available || !this.sdk || !this.sdk.ad || typeof this.sdk.ad.requestAd !== 'function') {
      finish();
      return false;
    }

    if (this.isAdPlaying) {
      return false;
    }

    this.isAdPlaying = true;
    this.gameplayStop();

    try {
      this.sdk.ad.requestAd('rewarded', {
        adStarted: () => {
          if (typeof onStart === 'function') onStart();
        },
        adFinished: () => {
          if (typeof onReward === 'function') onReward();
          finish();
        },
        adError: () => {
          finish();
        },
      });
      return true;
    } catch {
      finish();
      return false;
    }
  }

  dispose() {
    this.gameplayStop();
    this.loadingStop();
    if (
      this.sdk &&
      this.sdk.game &&
      this._settingsListener &&
      typeof this.sdk.game.removeSettingsChangeListener === 'function'
    ) {
      try {
        this.sdk.game.removeSettingsChangeListener(this._settingsListener);
      } catch {
        // Ignore cleanup errors
      }
    }
    this._settingsListener = null;
    this._onMuteChange = null;
  }
}
