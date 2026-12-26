import * as THREE from 'three';
import { GAME_STATES, QUALITY_PRESETS } from './constants.js';
import { EventBus } from './EventBus.js';
import { GameStateManager } from './GameStateManager.js';
import { ErrorHandler } from './ErrorHandler.js';
import { createRenderer } from './RendererSetup.js';
import { TextureFactory } from './TextureFactory.js';
import { SceneManager } from './SceneManager.js';
import { CameraController } from './CameraController.js';
import { PerformanceMonitor } from './PerformanceMonitor.js';
import { Batsman } from '../players/Batsman.js';
import { Bowler } from '../players/Bowler.js';
import { FielderManager } from '../players/FielderManager.js';
import { WicketSystem } from '../players/WicketSystem.js';
import { Ball } from '../gameplay/Ball.js';
import { Bowling } from '../gameplay/Bowling.js';
import { BattingSystem } from '../gameplay/BattingSystem.js';
import { ScoringSystem } from '../gameplay/ScoringSystem.js';
import { ParticleFX } from '../gameplay/ParticleFX.js';
import { GameplayController } from '../gameplay/GameplayController.js';
import { AudioEngine } from '../audio/AudioEngine.js';
import { PlatformAdapter } from '../platform/PlatformAdapter.js';
import { InputManager } from '../platform/InputManager.js';
import { StorageService } from '../platform/StorageService.js';
import { CrazyGamesAdapter } from '../platform/CrazyGamesAdapter.js';

/**
 * Main Three.js engine coordinating renderer, scene, camera, players, gameplay,
 * audio, performance monitoring, adaptive quality, and animation loop.
 */
export class CricketEngine {
  constructor(canvasMount, { onProgress } = {}) {
    this.canvasMount = canvasMount;
    this.onProgress = onProgress || (() => {});

    this.eventBus = new EventBus();
    this.stateManager = new GameStateManager(this.eventBus);
    this.errorHandler = new ErrorHandler(this.eventBus);
    this.storage = new StorageService();
    this.prefs = this.storage.getPrefs();

    this.platform = new PlatformAdapter(canvasMount, this.eventBus);
    this.crazyGames = new CrazyGamesAdapter();
    this._userMuted = Boolean(this.prefs.muted);
    this._platformMuted = false;
    this._adMuted = false;
    this._lastStateBeforeAd = null;
    this.input = new InputManager(this.eventBus, {
      isGameplayActive: () => this.stateManager.isPlaying(),
      isModalOrResultActive: () => this.stateManager.is(GAME_STATES.SHOT_RESULT),
    });
    this.audio = new AudioEngine(this._userMuted);

    this.rendererHandle = null;
    this.textureFactory = null;
    this.sceneManager = null;
    this.cameraController = null;
    this.perfMonitor = null;
    this.gameplay = null;

    this.batsman = null;
    this.bowler = null;
    this.fielders = null;
    this.wickets = null;
    this.ball = null;
    this.bowlingAI = null;
    this.battingSystem = null;
    this.scoring = null;
    this.particles = null;

    this._clock = new THREE.Clock();
    this._frameId = 0;
    this._isSoftwareTimer = false;
    this._running = false;
    this._elapsed = 0;
    this._currentQuality = QUALITY_PRESETS[this.prefs.quality] ? this.prefs.quality : 'auto';
    this._resolvedQuality = 'medium';
  }

  async init() {
    this.errorHandler.install();
    this.platform.init();
    this.input.init();
    this.onProgress(10, 'Connecting platform...');

    await this.crazyGames.init({
      onMuteChange: (muted) => {
        this._platformMuted = Boolean(muted);
        this._syncEffectiveMute();
      },
    });
    this.crazyGames.loadingStart();
    this.onProgress(20, 'Initializing WebGL renderer...');

    await this._yield();

    try {
      this.rendererHandle = createRenderer(this.canvasMount, {
        onContextLost: () => {
          this.stopLoop();
          this.crazyGames.gameplayStop();
          this.eventBus.emit('app:error', {
            message: 'WebGL graphics context was lost. Tap Reload Stadium to continue.',
          });
        },
        onContextRestored: () => {
          this.startLoop();
        },
      });
    } catch (err) {
      this.errorHandler.report(err, 'WebGLInit');
      this.crazyGames.loadingStop();
      this.stateManager.transition(GAME_STATES.ERROR);
      throw err;
    }

    const { renderer, isSoftwareGl, canvas } = this.rendererHandle;
    this.input.attachCanvas(canvas);
    const pInfo = this.platform.getInfo();

    this.perfMonitor = new PerformanceMonitor(this.eventBus, { isSoftwareGl });
    this.perfMonitor.setVisible(this.prefs.showPerf);

    this.onProgress(35, 'Generating stadium textures...');
    await this._yield();

    this.textureFactory = new TextureFactory(renderer, { isMobile: pInfo.isMobile });
    const contactShadowTex = this.textureFactory.createContactShadowTexture();

    this.onProgress(48, 'Building 3D stadium and sky...');
    await this._yield();

    this.sceneManager = new SceneManager(renderer, this.textureFactory, isSoftwareGl);
    const scene = this.sceneManager.init();

    this.cameraController = new CameraController(
      pInfo.width / Math.max(1, pInfo.height),
      this.prefs.camera
    );
    this.cameraController.setAspect(pInfo.width, pInfo.height);

    this.onProgress(68, 'Preparing players and pitch...');
    await this._yield();

    // Players & wickets
    this.wickets = new WicketSystem(contactShadowTex);
    scene.add(this.wickets.build());

    this.batsman = new Batsman(this.textureFactory, contactShadowTex);
    scene.add(this.batsman.build());

    this.bowler = new Bowler(contactShadowTex, this.textureFactory);
    scene.add(this.bowler.build());

    this.fielders = new FielderManager(contactShadowTex);
    scene.add(this.fielders.build());

    this.onProgress(84, 'Configuring ball physics and controls...');
    await this._yield();

    // Gameplay systems
    this.ball = new Ball(this.textureFactory, contactShadowTex);
    scene.add(this.ball.build());

    this.bowlingAI = new Bowling();
    scene.add(this.bowlingAI.build());

    this.particles = new ParticleFX(160);
    this.particles.setMobileScale(pInfo.isMobile);
    scene.add(this.particles.build());

    this.battingSystem = new BattingSystem();
    this.scoring = new ScoringSystem();

    this.gameplay = new GameplayController({
      eventBus: this.eventBus,
      stateManager: this.stateManager,
      cameraController: this.cameraController,
      stadium: this.sceneManager.stadium,
      batsman: this.batsman,
      bowler: this.bowler,
      fielders: this.fielders,
      wickets: this.wickets,
      ball: this.ball,
      bowlingAI: this.bowlingAI,
      battingSystem: this.battingSystem,
      scoring: this.scoring,
      particles: this.particles,
      audio: this.audio,
      storage: this.storage,
    });

    this.setQuality(this._currentQuality);
    this._bindEvents();

    // Pre-warm shaders on real GPUs to prevent first-swing stutter
    if (!isSoftwareGl) {
      renderer.compile(scene, this.cameraController.camera);
    }

    this.onProgress(100, 'Stadium ready');
    this.crazyGames.loadingStop();
    this.stateManager.transition(GAME_STATES.MENU);
    this.startLoop();
  }

  _bindEvents() {
    this.eventBus.on('state:change', ({ state }) => {
      const active =
        state === GAME_STATES.READY ||
        state === GAME_STATES.BOWLING ||
        state === GAME_STATES.BALL_IN_FLIGHT ||
        state === GAME_STATES.SHOT_RESULT;
      if (active && !this.crazyGames.isAdPlaying) {
        this.crazyGames.gameplayStart();
      } else {
        this.crazyGames.gameplayStop();
      }
    });

    this.eventBus.on('platform:resize', (info) => {
      if (!this.rendererHandle || !this.cameraController) return;
      this.rendererHandle.resize(info.width, info.height);
      this.cameraController.setAspect(info.width, info.height);
    });

    this.eventBus.on('platform:hidden', () => {
      this.audio.setPaused(true);
      this.crazyGames.gameplayStop();
      if (this.stateManager.isPlaying()) {
        this.stateManager.pause();
      }
    });

    this.eventBus.on('platform:visible', () => {
      if (!this.crazyGames.isAdPlaying && !this.stateManager.is(GAME_STATES.PAUSED)) {
        this.audio.setPaused(false);
        if (this.stateManager.isPlaying()) {
          this.crazyGames.gameplayStart();
        }
      }
    });

    this.eventBus.on('input:swing', (payload) => {
      this.audio.unlock();
      if (this.stateManager.isPlaying()) {
        const charge = payload && typeof payload.powerCharge === 'number' ? payload.powerCharge : 0;
        this.gameplay.triggerSwing(charge);
      }
    });

    this.eventBus.on('input:aim', ({ direction }) => {
      if (this.stateManager.isPlaying()) {
        this.gameplay.setAim(direction);
      }
    });

    this.eventBus.on('input:loft-toggle', () => {
      if (this.stateManager.isPlaying()) {
        this.gameplay.toggleLoft();
      }
    });

    this.eventBus.on('input:camera-cycle', () => {
      this.cycleCamera();
    });

    this.eventBus.on('input:mute-toggle', () => {
      this.toggleMute();
    });

    this.eventBus.on('input:perf-toggle', () => {
      this.togglePerf();
    });

    this.eventBus.on('input:pause-toggle', () => {
      this.togglePause();
    });

    this.eventBus.on('input:next-ball', () => {
      if (this.stateManager.is(GAME_STATES.SHOT_RESULT)) {
        this.gameplay.skipResultDelay();
      }
    });

    this.eventBus.on('control:loft', ({ loft }) => {
      if (this.input) this.input.setLoftState(loft);
    });

    this.eventBus.on('perf:suggest-lower-quality', () => {
      if (this._currentQuality !== 'auto' || !this.rendererHandle) return;
      if (this._resolvedQuality === 'high') {
        this._applyResolvedQuality('medium');
      } else if (this._resolvedQuality === 'medium') {
        this._applyResolvedQuality('low');
      }
    });
  }

  startMatch(modeId) {
    this.audio.unlock();
    this.audio.playClick();
    this.gameplay.startMatch(modeId);
  }

  returnToMenu() {
    this.audio.playClick();
    if (this.gameplay) this.gameplay.cancelReplay();
    this.ball.reset();
    this.bowlingAI.hideMarker();
    this.batsman.reset();
    this.bowler.reset();
    this.fielders.reset();
    this.wickets.reset();
    this.cameraController.setMode('menu');
    this.stateManager.transition(GAME_STATES.MENU);
  }

  togglePause() {
    if (this.stateManager.is(GAME_STATES.PAUSED)) {
      this.audio.playClick();
      this.audio.setPaused(false);
      this.stateManager.resume();
    } else if (this.stateManager.isPlaying()) {
      this.audio.playClick();
      this.audio.setPaused(true);
      this.stateManager.pause();
    }
  }

  cycleCamera() {
    this.audio.playClick();
    const preset = this.cameraController.cyclePreset();
    this.storage.savePrefs({ camera: preset.id });
    this.eventBus.emit('camera:change', preset);
    return preset;
  }

  _syncEffectiveMute() {
    const effective = this._userMuted || this._platformMuted || this._adMuted;
    this.audio.setMuted(effective);
    this.eventBus.emit('audio:mute', {
      muted: effective,
      locked: this._platformMuted || this._adMuted,
    });
    return effective;
  }

  /**
   * Requests an official CrazyGames midgame ad at natural post-match breaks.
   * Outside CrazyGames or during cooldown, invokes onComplete immediately with zero fake UI.
   */
  runWithMidgameAd(onComplete) {
    this.crazyGames.requestMidgameAd({
      onStart: () => {
        this._adMuted = true;
        this._lastStateBeforeAd = this.stateManager.getState();
        this._syncEffectiveMute();
        this.stopLoop();
      },
      onComplete: () => {
        this._adMuted = false;
        this._lastStateBeforeAd = null;
        this._syncEffectiveMute();
        this.startLoop();
        if (typeof onComplete === 'function') onComplete();
      },
    });
  }

  toggleMute() {
    if (this._platformMuted || this._adMuted) {
      // Platform mute setting takes priority per CrazyGames SDK v3 requirements
      return this._syncEffectiveMute();
    }
    this._userMuted = !this._userMuted;
    this.storage.savePrefs({ muted: this._userMuted });
    return this._syncEffectiveMute();
  }

  togglePerf() {
    const next = !this.perfMonitor.enabled;
    this.perfMonitor.setVisible(next);
    this.storage.savePrefs({ showPerf: next });
    return next;
  }

  _applyResolvedQuality(tierId) {
    const valid = ['low', 'medium', 'high'].includes(tierId) ? tierId : 'medium';
    this._resolvedQuality = valid;
    const preset = this.rendererHandle
      ? this.rendererHandle.applyQuality(valid, this.sceneManager ? this.sceneManager.sunLight : null)
      : QUALITY_PRESETS[valid];
    if (this.sceneManager) {
      this.sceneManager.applyGraphicsQuality(preset);
    }
    if (this.particles && typeof preset.particleScale === 'number') {
      this.particles.setQualityScale(preset.particleScale);
    }
    this.eventBus.emit('quality:change', {
      selected: this._currentQuality,
      resolved: this._resolvedQuality,
    });
    return preset;
  }

  getQualityState() {
    return {
      selected: this._currentQuality,
      resolved: this._resolvedQuality,
    };
  }

  setQuality(qualityId) {
    const q = QUALITY_PRESETS[qualityId] ? qualityId : 'auto';
    this._currentQuality = q;
    this.storage.savePrefs({ quality: q });
    if (this.perfMonitor) this.perfMonitor.resetStreak();
    if (this.rendererHandle && this.sceneManager) {
      const target =
        q === 'auto'
          ? this.platform.recommendQuality(this.rendererHandle.gpuName)
          : q;
      this._applyResolvedQuality(target);
    }
  }

  startLoop() {
    if (this._running) return;
    this._running = true;
    this._clock.start();
    this._tick();
  }

  stopLoop() {
    this._running = false;
    if (this._isSoftwareTimer) {
      window.clearTimeout(this._frameId);
    } else {
      window.cancelAnimationFrame(this._frameId);
    }
    this._frameId = 0;
  }

  _tick() {
    if (!this._running) return;

    const rawDt = this._clock.getDelta();
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
    this._elapsed += dt;

    try {
      const state = this.stateManager.getState();
      this.sceneManager.update(dt, this._elapsed);
      if (state !== GAME_STATES.PAUSED && this.gameplay) {
        this.gameplay.update(dt, this._elapsed);
      }
      this.cameraController.update(
        dt,
        this._elapsed,
        state,
        this.ball && this.ball.isHit ? this.ball.position : null
      );

      this.rendererHandle.renderer.render(this.sceneManager.scene, this.cameraController.camera);
      this.perfMonitor.sample(rawDt, this.rendererHandle.renderer.info);
    } catch (err) {
      this.errorHandler.report(err, 'RenderLoop');
      this.stopLoop();
      this.stateManager.transition(GAME_STATES.ERROR);
      return;
    }

    if (this.rendererHandle.isSoftwareGl) {
      this._isSoftwareTimer = true;
      this.rendererHandle.scheduleSoftwareFrame(
        () => this._tick(),
        (id) => {
          this._frameId = id;
        }
      );
    } else {
      this._isSoftwareTimer = false;
      this._frameId = window.requestAnimationFrame(() => this._tick());
    }
  }

  _yield() {
    return new Promise((resolve) => window.setTimeout(resolve, 16));
  }

  dispose() {
    this.stopLoop();
    this.crazyGames.dispose();
    this.errorHandler.uninstall();
    this.input.dispose();
    this.platform.dispose();
    if (this.batsman) this.batsman.dispose();
    if (this.bowler) this.bowler.dispose();
    if (this.fielders) this.fielders.dispose();
    if (this.wickets) this.wickets.dispose();
    if (this.ball) this.ball.dispose();
    if (this.bowlingAI) this.bowlingAI.dispose();
    if (this.particles) this.particles.dispose();
    if (this.sceneManager) this.sceneManager.dispose();
    if (this.textureFactory) this.textureFactory.dispose();
    if (this.rendererHandle) this.rendererHandle.dispose();
    if (this.audio) this.audio.dispose();
    this.eventBus.clear();
  }
}
