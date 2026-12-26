import { SHOT_DIRECTIONS } from '../core/constants.js';

/**
 * Unified InputManager abstracting keyboard, mouse, touch swipe/tap gestures,
 * and virtual touch buttons into a single stream of semantic EventBus actions.
 * Gameplay never branches on desktop vs. mobile — zero duplicated core logic.
 */
export class InputManager {
  constructor(eventBus, { isGameplayActive, isModalOrResultActive } = {}) {
    this.eventBus = eventBus;
    this.isGameplayActive = isGameplayActive || (() => false);
    this.isModalOrResultActive = isModalOrResultActive || (() => false);
    this.canvasEl = null;

    this._swipeActive = false;
    this._startX = 0;
    this._startY = 0;
    this._lastDir = null;
    this._loftedGesture = false;
    this._loftIsOn = false;
    this._activePointerId = null;

    this._onKeyDown = this._handleKeyDown.bind(this);
    this._onPointerDown = this._handlePointerDown.bind(this);
    this._onPointerMove = this._handlePointerMove.bind(this);
    this._onPointerUp = this._handlePointerUp.bind(this);
    this._onPointerCancel = this._handlePointerCancel.bind(this);
    this._onContextMenu = (e) => e.preventDefault();
    this._onTouchMoveGuard = this._handleTouchMoveGuard.bind(this);
  }

  init() {
    window.addEventListener('keydown', this._onKeyDown);
    document.addEventListener('touchmove', this._onTouchMoveGuard, { passive: false });
  }

  setLoftState(enabled) {
    this._loftIsOn = Boolean(enabled);
  }

  attachCanvas(canvasEl) {
    this.detachCanvas();
    if (!canvasEl) return;
    this.canvasEl = canvasEl;
    this.canvasEl.style.touchAction = 'none';
    this.canvasEl.addEventListener('pointerdown', this._onPointerDown);
    this.canvasEl.addEventListener('pointermove', this._onPointerMove);
    this.canvasEl.addEventListener('pointerup', this._onPointerUp);
    this.canvasEl.addEventListener('pointercancel', this._onPointerCancel);
    this.canvasEl.addEventListener('contextmenu', this._onContextMenu);
  }

  detachCanvas() {
    if (!this.canvasEl) return;
    this.canvasEl.removeEventListener('pointerdown', this._onPointerDown);
    this.canvasEl.removeEventListener('pointermove', this._onPointerMove);
    this.canvasEl.removeEventListener('pointerup', this._onPointerUp);
    this.canvasEl.removeEventListener('pointercancel', this._onPointerCancel);
    this.canvasEl.removeEventListener('contextmenu', this._onContextMenu);
    this.canvasEl = null;
  }

  dispose() {
    window.removeEventListener('keydown', this._onKeyDown);
    document.removeEventListener('touchmove', this._onTouchMoveGuard);
    this.detachCanvas();
  }

  /**
   * Blocks unwanted browser scrolling / pull-to-refresh / pinch-pan during gameplay,
   * while allowing scrolling inside summary modal commentary lists.
   */
  _handleTouchMoveGuard(event) {
    if (!event.target || typeof event.target.closest !== 'function') return;
    if (event.target.closest('.summary-comm-list, .modal-summary, .allow-scroll')) {
      return;
    }
    if (event.cancelable) {
      event.preventDefault();
    }
  }

  _handleKeyDown(event) {
    const code = event.code;
    const isNavKey = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', ' '].includes(event.key);
    if (isNavKey) {
      const tag = document.activeElement ? document.activeElement.tagName : '';
      if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
        event.preventDefault();
      }
    }

    if (
      event.repeat &&
      code !== 'KeyA' &&
      code !== 'KeyD' &&
      code !== 'ArrowLeft' &&
      code !== 'ArrowRight'
    ) {
      return;
    }

    if (code === 'Space' || code === 'Enter') {
      this.eventBus.emit('input:swing', { powerCharge: 0, source: 'keyboard' });
    } else if (code === 'ArrowLeft' || code === 'KeyA') {
      this.eventBus.emit('input:aim', { direction: SHOT_DIRECTIONS.LEFT, source: 'keyboard' });
    } else if (code === 'ArrowRight' || code === 'KeyD') {
      this.eventBus.emit('input:aim', { direction: SHOT_DIRECTIONS.RIGHT, source: 'keyboard' });
    } else if (code === 'ArrowUp' || code === 'KeyW') {
      this.eventBus.emit('input:aim', { direction: SHOT_DIRECTIONS.STRAIGHT, source: 'keyboard' });
    } else if (code === 'KeyL' || code === 'ShiftLeft' || code === 'ShiftRight') {
      this.eventBus.emit('input:loft-toggle', { source: 'keyboard' });
    } else if (code === 'KeyC') {
      this.eventBus.emit('input:camera-cycle', { source: 'keyboard' });
    } else if (code === 'KeyM') {
      this.eventBus.emit('input:mute-toggle', { source: 'keyboard' });
    } else if (code === 'KeyF') {
      this.eventBus.emit('input:perf-toggle', { source: 'keyboard' });
    } else if (code === 'Escape' || code === 'KeyP') {
      this.eventBus.emit('input:pause-toggle', { source: 'keyboard' });
    } else if (code === 'KeyN') {
      this.eventBus.emit('input:next-ball', { source: 'keyboard' });
    }
  }

  _handlePointerDown(e) {
    if (!this.isGameplayActive() && !this.isModalOrResultActive()) return;

    // Desktop mouse left-click swings immediately on pointerdown for zero latency
    if (e.pointerType === 'mouse') {
      if (e.button === 0) {
        this.eventBus.emit('input:swing', { powerCharge: 0, source: 'mouse' });
      }
      return;
    }

    // Track single primary touch/pen gesture for swipe direction + loft + swing
    if (this._swipeActive) return;
    this._swipeActive = true;
    this._activePointerId = e.pointerId;
    this._startX = e.clientX;
    this._startY = e.clientY;
    this._lastDir = null;
    this._loftedGesture = false;
  }

  _handlePointerMove(e) {
    if (!this._swipeActive || e.pointerType === 'mouse' || e.pointerId !== this._activePointerId) {
      return;
    }
    if (!this.isGameplayActive()) return;

    const dx = e.clientX - this._startX;
    const dy = e.clientY - this._startY;

    // Responsive 20px deadzone for real-time Leg / Off shot direction switching
    if (Math.abs(dx) > 20) {
      const nextDir = dx < 0 ? SHOT_DIRECTIONS.LEFT : SHOT_DIRECTIONS.RIGHT;
      if (nextDir !== this._lastDir) {
        this._lastDir = nextDir;
        this.eventBus.emit('input:aim', { direction: nextDir, source: 'swipe' });
      }
    }

    // Swipe up enables loft intent for six-hitting shots
    if (dy < -36 && !this._loftedGesture) {
      this._loftedGesture = true;
      if (!this._loftIsOn) {
        this.eventBus.emit('input:loft-toggle', { source: 'swipe' });
      }
    }
  }

  _handlePointerUp(e) {
    if (!this._swipeActive || e.pointerType === 'mouse' || e.pointerId !== this._activePointerId) {
      return;
    }
    this._swipeActive = false;
    this._activePointerId = null;

    if (!this.isGameplayActive() && !this.isModalOrResultActive()) return;

    const dx = e.clientX - this._startX;
    if (Math.abs(dx) > 20) {
      const nextDir = dx < 0 ? SHOT_DIRECTIONS.LEFT : SHOT_DIRECTIONS.RIGHT;
      if (nextDir !== this._lastDir) {
        this.eventBus.emit('input:aim', { direction: nextDir, source: 'swipe' });
      }
    }

    this.eventBus.emit('input:swing', { powerCharge: 0, source: 'touch' });
  }

  _handlePointerCancel(e) {
    if (e.pointerId === this._activePointerId) {
      this._swipeActive = false;
      this._activePointerId = null;
    }
  }
}
