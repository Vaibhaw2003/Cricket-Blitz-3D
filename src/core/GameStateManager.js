import { GAME_STATES } from './constants.js';

const ALLOWED_TRANSITIONS = Object.freeze({
  [GAME_STATES.LOADING]: new Set([GAME_STATES.MENU, GAME_STATES.ERROR]),
  [GAME_STATES.MENU]: new Set([GAME_STATES.READY, GAME_STATES.ERROR]),
  [GAME_STATES.READY]: new Set([
    GAME_STATES.BOWLING,
    GAME_STATES.PAUSED,
    GAME_STATES.MENU,
    GAME_STATES.INNINGS_OVER,
    GAME_STATES.ERROR,
  ]),
  [GAME_STATES.BOWLING]: new Set([
    GAME_STATES.BALL_IN_FLIGHT,
    GAME_STATES.SHOT_RESULT,
    GAME_STATES.PAUSED,
    GAME_STATES.MENU,
    GAME_STATES.ERROR,
  ]),
  [GAME_STATES.BALL_IN_FLIGHT]: new Set([
    GAME_STATES.SHOT_RESULT,
    GAME_STATES.PAUSED,
    GAME_STATES.MENU,
    GAME_STATES.ERROR,
  ]),
  [GAME_STATES.SHOT_RESULT]: new Set([
    GAME_STATES.READY,
    GAME_STATES.INNINGS_OVER,
    GAME_STATES.PAUSED,
    GAME_STATES.MENU,
    GAME_STATES.ERROR,
  ]),
  [GAME_STATES.INNINGS_OVER]: new Set([
    GAME_STATES.READY,
    GAME_STATES.MENU,
    GAME_STATES.ERROR,
  ]),
  [GAME_STATES.PAUSED]: new Set([
    GAME_STATES.READY,
    GAME_STATES.BOWLING,
    GAME_STATES.BALL_IN_FLIGHT,
    GAME_STATES.SHOT_RESULT,
    GAME_STATES.MENU,
    GAME_STATES.ERROR,
  ]),
  [GAME_STATES.ERROR]: new Set([GAME_STATES.LOADING, GAME_STATES.MENU]),
});

/**
 * Finite state machine managing Cricket Blitz 3D match and screen lifecycle.
 */
export class GameStateManager {
  constructor(eventBus) {
    this.eventBus = eventBus;
    this.state = GAME_STATES.LOADING;
    this.previousState = null;
    this.stateBeforePause = GAME_STATES.READY;
  }

  getState() {
    return this.state;
  }

  is(target) {
    return this.state === target;
  }

  isPlaying() {
    return (
      this.state === GAME_STATES.READY ||
      this.state === GAME_STATES.BOWLING ||
      this.state === GAME_STATES.BALL_IN_FLIGHT ||
      this.state === GAME_STATES.SHOT_RESULT
    );
  }

  transition(nextState, meta = {}) {
    if (this.state === nextState) return true;

    const allowed = ALLOWED_TRANSITIONS[this.state];
    if (allowed && !allowed.has(nextState)) {
      console.warn(`[GameStateManager] Invalid transition ${this.state} -> ${nextState}`);
      return false;
    }

    if (nextState === GAME_STATES.PAUSED && this.isPlaying()) {
      this.stateBeforePause = this.state;
    }

    this.previousState = this.state;
    this.state = nextState;

    this.eventBus.emit('state:change', {
      state: this.state,
      previous: this.previousState,
      meta,
    });
    return true;
  }

  pause() {
    if (!this.isPlaying()) return false;
    return this.transition(GAME_STATES.PAUSED);
  }

  resume() {
    if (this.state !== GAME_STATES.PAUSED) return false;
    return this.transition(this.stateBeforePause || GAME_STATES.READY);
  }
}
