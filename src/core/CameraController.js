import * as THREE from 'three';
import { CAMERA_PRESETS, GAME_STATES, PITCH } from './constants.js';

const _targetPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();

/**
 * Smooth exponential-damped PerspectiveCamera controller supporting:
 *   - Scenic menu showcase orbit
 *   - Batting presets (Broadcast, Helmet Cam, Pavilion)
 *   - Dynamic ball follow with power FOV punch
 *   - Low-angle wicket celebration zoom
 *   - Deterministic slow-motion replay framing
 *   - Subtle capped impact shake
 */
export class CameraController {
  constructor(initialAspect = 16 / 9, initialPreset = 'broadcast') {
    this.camera = new THREE.PerspectiveCamera(46, initialAspect, 0.1, 450);
    this.presetId = CAMERA_PRESETS[initialPreset] ? initialPreset : 'broadcast';
    this.currentLook = new THREE.Vector3(0, 1.05, -2.5);
    this.mode = 'menu'; // 'menu' | 'batting' | 'follow' | 'wicket' | 'replay'
    this.shakeTime = 0;
    this.shakeIntensity = 0;
    this.punchTime = 0;
    this.punchAmount = 0;
    this.isPortrait = initialAspect < 0.85;
    this._followBallPos = new THREE.Vector3();

    this.camera.position.set(18, 12, 24);
    this.camera.lookAt(this.currentLook);
  }

  setPreset(presetId) {
    if (!CAMERA_PRESETS[presetId]) return this.presetId;
    this.presetId = presetId;
    return this.presetId;
  }

  cyclePreset() {
    const keys = Object.keys(CAMERA_PRESETS);
    const nextIdx = (keys.indexOf(this.presetId) + 1) % keys.length;
    this.presetId = keys[nextIdx];
    return CAMERA_PRESETS[this.presetId];
  }

  getPreset() {
    return CAMERA_PRESETS[this.presetId];
  }

  setMode(mode) {
    this.mode = mode;
  }

  setAspect(width, height) {
    const aspect = Math.max(0.25, width / Math.max(1, height));
    this.aspect = aspect;
    this.isPortrait = aspect < 0.9;
    this.isNarrowPortrait = aspect < 0.68;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  _getAdaptiveFraming() {
    const aspect = this.aspect || this.camera.aspect || 16 / 9;
    // Continuous FOV boost as screen narrows from 16:10 (1.6) down to tall phone portrait (0.45)
    const narrowFactor = THREE.MathUtils.clamp((1.15 - aspect) / 0.68, 0, 1);
    const wideFactor = THREE.MathUtils.clamp((aspect - 1.9) / 0.6, 0, 1);
    const fovBoost = narrowFactor * 16 - wideFactor * 3;
    const zPull = narrowFactor * 2.6;
    const yLift = narrowFactor * 0.72;
    return { narrowFactor, fovBoost, zPull, yLift };
  }

  triggerShake(intensity = 0.22, duration = 0.26) {
    // Cap shake gently so powerful shots feel weighty without motion fatigue on mobile
    const capped = Math.min(0.38, intensity);
    this.shakeIntensity = Math.max(this.shakeIntensity, capped);
    this.shakeTime = Math.max(this.shakeTime, duration);
  }

  triggerPunch(amount = 3.2, duration = 0.34) {
    this.punchAmount = Math.max(this.punchAmount, Math.min(5.5, amount));
    this.punchTime = Math.max(this.punchTime, duration);
  }

  setFollowTarget(vec3) {
    this._followBallPos.copy(vec3);
  }

  /**
   * Applies an exact deterministic camera frame recorded by ReplaySystem.
   */
  applyReplayFrame(pos, look, fov) {
    this.mode = 'replay';
    const { fovBoost } = this._getAdaptiveFraming();
    this.camera.position.copy(pos);
    this.currentLook.copy(look);
    const targetFov = THREE.MathUtils.clamp(fov + fovBoost * 0.55, 36, 70);
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = targetFov;
      this.camera.updateProjectionMatrix();
    }
    this.camera.lookAt(this.currentLook);
  }

  update(dt, elapsed, gameState, ballPos) {
    // Deterministic replay drives the camera directly — skip damping overwrite
    if (this.mode === 'replay') return;

    const preset = CAMERA_PRESETS[this.presetId] || CAMERA_PRESETS.broadcast;
    const { narrowFactor, fovBoost, zPull, yLift } = this._getAdaptiveFraming();
    let desiredFov = preset.fov + fovBoost;

    if (gameState === GAME_STATES.MENU || gameState === GAME_STATES.LOADING) {
      const angle = elapsed * 0.14;
      const orbitScale = 1 + narrowFactor * 0.14;
      _targetPos.set(
        Math.sin(angle) * 20 * orbitScale,
        8.2 + narrowFactor * 2.8,
        Math.cos(angle) * 22 * orbitScale + 2
      );
      _targetLook.set(0, 1.4, 0.5);
      desiredFov = 48 + fovBoost * 0.72;
    } else if (this.mode === 'wicket') {
      // Dramatic tight low-angle focus on shattered striker stumps
      _targetPos.set(2.4 + narrowFactor * 0.45, 1.45 + narrowFactor * 0.25, PITCH.STRIKER_Z + 3.4 + narrowFactor * 0.75);
      _targetLook.set(0, 0.58, PITCH.STRIKER_Z);
      desiredFov = 42 + fovBoost * 0.65;
    } else if (this.mode === 'follow' && ballPos) {
      // Dynamic broadcast tracking camera chasing a hit ball across the stadium
      const dist = Math.hypot(ballPos.x, ballPos.z);
      const pull = Math.min(1, dist / 65);
      _targetPos.set(
        THREE.MathUtils.clamp(ballPos.x * 0.42 + 6, -24, 24),
        Math.max(4.5, 4.2 + ballPos.y * 0.35 + pull * 5.2 + narrowFactor * 0.8),
        THREE.MathUtils.clamp(ballPos.z * 0.32 + 16 + narrowFactor * 2.2, -12, 28)
      );
      _targetLook.set(ballPos.x * 0.85, Math.max(0.6, ballPos.y * 0.65), ballPos.z * 0.85);
      desiredFov = 47 + fovBoost * 0.62 + pull * 6;
    } else {
      _targetPos.set(
        preset.position.x,
        preset.position.y + yLift,
        preset.position.z + zPull
      );
      _targetLook.set(preset.target.x, preset.target.y, preset.target.z);

      // Gentle breathing framing anticipation during bowler delivery
      if (gameState === GAME_STATES.BOWLING || gameState === GAME_STATES.BALL_IN_FLIGHT) {
        _targetPos.y -= 0.08;
      }
    }

    const lambda = this.mode === 'follow' ? 4.4 : this.mode === 'wicket' ? 4.8 : 3.6;
    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _targetPos.x, lambda, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _targetPos.y, lambda, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _targetPos.z, lambda, dt);

    this.currentLook.x = THREE.MathUtils.damp(this.currentLook.x, _targetLook.x, 5.4, dt);
    this.currentLook.y = THREE.MathUtils.damp(this.currentLook.y, _targetLook.y, 5.4, dt);
    this.currentLook.z = THREE.MathUtils.damp(this.currentLook.z, _targetLook.z, 5.4, dt);

    // Subtle impact FOV punch on powerful shots
    let punchOffset = 0;
    if (this.punchTime > 0) {
      this.punchTime = Math.max(0, this.punchTime - dt);
      const t = this.punchTime / 0.34;
      punchOffset = -this.punchAmount * t * t;
      if (this.punchTime === 0) this.punchAmount = 0;
    }

    const finalFov = desiredFov + punchOffset;
    if (Math.abs(this.camera.fov - finalFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, finalFov, 5.5, dt);
      this.camera.updateProjectionMatrix();
    }

    let ox = 0;
    let oy = 0;
    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      const decay = Math.min(1, this.shakeTime * 3.8);
      ox = (Math.random() - 0.5) * this.shakeIntensity * decay;
      oy = (Math.random() - 0.5) * this.shakeIntensity * decay;
      if (this.shakeTime === 0) this.shakeIntensity = 0;
    }

    this.camera.position.x += ox;
    this.camera.position.y += oy;
    this.camera.lookAt(this.currentLook);
  }
}
