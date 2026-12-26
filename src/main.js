import './styles/main.css';
import { GAME_STATES } from './core/constants.js';
import { LoadingScreen } from './ui/LoadingScreen.js';
import { MenuOverlay } from './ui/MenuOverlay.js';
import { HUD } from './ui/HUD.js';
import { TouchControls } from './ui/TouchControls.js';
import { MatchSummary } from './ui/MatchSummary.js';
import { PauseOverlay } from './ui/PauseOverlay.js';
import { ErrorOverlay } from './ui/ErrorOverlay.js';

/**
 * Cricket Blitz 3D — Application entry point (Vanilla JavaScript ES Modules).
 * Paints the loading screen immediately, then lazily imports the Three.js engine chunk
 * so initial download size stays lean and loading progress updates smoothly.
 */
async function bootstrap() {
  const canvasMount = document.getElementById('canvas-mount');
  const uiRoot = document.getElementById('ui-root');

  if (!canvasMount || !uiRoot) {
    throw new Error('Missing root mount containers in index.html');
  }

  const loadingScreen = new LoadingScreen(uiRoot);
  const errorOverlay = new ErrorOverlay(uiRoot, {
    onRetry: () => window.location.reload(),
  });

  loadingScreen.setProgress(6, 'Loading 3D engine...');

  let engine;
  try {
    const { CricketEngine } = await import('./core/CricketEngine.js');
    engine = new CricketEngine(canvasMount, {
      onProgress: (pct, label) => loadingScreen.setProgress(pct, label),
    });
  } catch (err) {
    loadingScreen.hide();
    errorOverlay.show(
      err && err.message ? err.message : 'Failed to load 3D game engine.'
    );
    return;
  }

  const prefs = engine.storage.getPrefs();
  let currentMode = 'super';

  const menuOverlay = new MenuOverlay(uiRoot, {
    stats: engine.storage.getStats(),
    onModeSelect: (modeId) => {
      currentMode = modeId;
      engine.audio.playClick();
    },
    onStart: (modeId) => {
      currentMode = modeId;
      engine.startMatch(modeId);
    },
  });

  const hud = new HUD(uiRoot, {
    onCameraCycle: () => engine.cycleCamera(),
    onMuteToggle: () => engine.toggleMute(),
    onPauseToggle: () => engine.togglePause(),
    onPerfToggle: () => engine.togglePerf(),
    onRestart: () => engine.startMatch(currentMode),
  });

  const summaryModal = new MatchSummary(uiRoot, {
    onPlayAgain: () => {
      summaryModal.hide();
      engine.runWithMidgameAd(() => engine.startMatch(currentMode));
    },
    onMenu: () => {
      summaryModal.hide();
      engine.runWithMidgameAd(() => {
        menuOverlay.updateStats(engine.storage.getStats());
        engine.returnToMenu();
      });
    },
  });

  const pauseOverlay = new PauseOverlay(uiRoot, {
    onResume: () => engine.togglePause(),
    onRestart: () => {
      pauseOverlay.hide();
      engine.startMatch(currentMode);
    },
    onMenu: () => {
      pauseOverlay.hide();
      menuOverlay.updateStats(engine.storage.getStats());
      engine.returnToMenu();
    },
    onQualityChange: (q) => engine.setQuality(q),
  });
  pauseOverlay.setQuality(prefs.quality || 'auto');

  // Wire UI state transitions
  const { eventBus } = engine;
  eventBus.on('app:error', ({ message }) => {
    loadingScreen.hide();
    errorOverlay.show(message);
  });

  let touchControls = null;

  eventBus.on('state:change', ({ state }) => {
    if (state === GAME_STATES.MENU) {
      menuOverlay.updateStats(engine.storage.getStats());
      menuOverlay.show();
      hud.hide();
      if (touchControls) touchControls.hide();
      summaryModal.hide();
      pauseOverlay.hide();
    } else if (state === GAME_STATES.PAUSED) {
      pauseOverlay.show();
    } else if (state === GAME_STATES.INNINGS_OVER) {
      hud.hide();
      if (touchControls) touchControls.hide();
      pauseOverlay.hide();
    } else if (
      state === GAME_STATES.READY ||
      state === GAME_STATES.BOWLING ||
      state === GAME_STATES.BALL_IN_FLIGHT ||
      state === GAME_STATES.SHOT_RESULT
    ) {
      menuOverlay.hide();
      summaryModal.hide();
      pauseOverlay.hide();
      hud.show();
      if (touchControls) touchControls.show();
    }
  });

  eventBus.on('score:update', (snapshot) => hud.updateScore(snapshot));
  eventBus.on('commentary:update', (entry) => hud.updateCommentary(entry));
  eventBus.on('delivery:preview', (preview) => hud.showDeliveryPreview(preview));
  eventBus.on('timing:update', (timing) => hud.updateTiming(timing));
  eventBus.on('shot:feedback', (fb) => hud.showShotFeedback(fb));
  eventBus.on('outcome:banner', (banner) => hud.showOutcomeBanner(banner));
  eventBus.on('score:popup', (popup) => hud.showScorePopup(popup));
  eventBus.on('replay:state', ({ active }) => hud.setReplayActive(active));
  eventBus.on('camera:change', (preset) => hud.setCameraLabel(preset.label));
  eventBus.on('audio:mute', ({ muted, locked }) => hud.setMuted(muted, locked));
  eventBus.on('perf:visibility', ({ visible }) => hud.setPerfVisible(visible));
  eventBus.on('perf:update', (snap) => hud.updatePerf(snap));
  eventBus.on('control:aim', ({ direction }) => {
    if (touchControls) touchControls.setAim(direction);
  });
  eventBus.on('control:loft', ({ loft }) => {
    if (touchControls) touchControls.setLoft(loft);
  });
  eventBus.on('quality:change', ({ selected, resolved }) => {
    pauseOverlay.setQuality(selected, resolved);
  });
  eventBus.on('match:over', (payload) => {
    summaryModal.show(payload);
  });

  try {
    await engine.init();

    // Attach virtual touch controls (canvas gestures/mouse/keyboard live in InputManager)
    touchControls = new TouchControls(uiRoot, {
      onAim: (dir) => engine.gameplay.setAim(dir),
      onLoftToggle: () => engine.gameplay.toggleLoft(),
      onSwing: (powerCharge = 0) => {
        engine.audio.unlock();
        engine.gameplay.triggerSwing(powerCharge);
      },
    });

    const qState = engine.getQualityState();
    pauseOverlay.setQuality(qState.selected, qState.resolved);
    hud.setCameraLabel(engine.cameraController.getPreset().label);
    hud.setMuted(engine.audio.muted, engine.crazyGames.platformMuted);
    hud.setPerfVisible(engine.perfMonitor.enabled);

    // Smooth fade out of loading screen onto live night stadium
    window.setTimeout(() => {
      loadingScreen.hide();
      menuOverlay.show();
    }, 240);
  } catch (err) {
    loadingScreen.hide();
    errorOverlay.show(
      err && err.message ? err.message : 'Could not start WebGL 3D engine on this browser.'
    );
  }

  window.addEventListener('beforeunload', () => {
    hud.dispose();
    engine.dispose();
  }, { once: true });
}

bootstrap();
