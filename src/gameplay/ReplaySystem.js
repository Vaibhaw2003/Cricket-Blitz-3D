import * as THREE from 'three';

/**
 * Deterministic Slow-Motion Replay System for Cricket Blitz 3D.
 * Records exact ball & camera state snapshots during a struck shot using
 * pre-allocated frame slots (zero GC allocations during gameplay).
 * Replays interpolate strictly across recorded states so the six replay is
 * 100% deterministic across desktop monitors, mobile phones, and variable FPS.
 */
export class ReplaySystem {
  constructor(maxFrames = 260) {
    this.maxFrames = maxFrames;
    this.frames = [];
    for (let i = 0; i < maxFrames; i++) {
      this.frames.push({
        time: 0,
        ballPos: new THREE.Vector3(),
        ballRot: new THREE.Euler(0, 0, 0, 'YXZ'),
        camPos: new THREE.Vector3(),
        camLook: new THREE.Vector3(),
        camFov: 48,
      });
    }

    this.count = 0;
    this.recording = false;
    this.playing = false;
    this.recordTime = 0;
    this.playTime = 0;
    this.playbackRate = 0.42; // Crisp broadcast slow-motion speed
    this.maxReplayDuration = 2.6; // Cap wall-clock seconds so pacing stays snappy

    this._interpBallPos = new THREE.Vector3();
    this._interpBallRot = new THREE.Euler(0, 0, 0, 'YXZ');
    this._interpCamPos = new THREE.Vector3();
    this._interpCamLook = new THREE.Vector3();
    this._onComplete = null;
  }

  startRecording() {
    this.count = 0;
    this.recordTime = 0;
    this.recording = true;
    this.playing = false;
  }

  stopRecording() {
    this.recording = false;
  }

  recordFrame(dt, ball, cameraController) {
    if (!this.recording || this.count >= this.maxFrames) return;
    if (!ball || !cameraController || !cameraController.camera) return;

    const slot = this.frames[this.count];
    this.recordTime += dt;
    slot.time = this.recordTime;

    const bp = ball.renderPosition || ball.position;
    slot.ballPos.copy(bp);
    if (ball.visualGroup) {
      slot.ballRot.copy(ball.visualGroup.rotation);
    }

    slot.camPos.copy(cameraController.camera.position);
    slot.camLook.copy(cameraController.currentLook);
    slot.camFov = cameraController.camera.fov;

    this.count += 1;
  }

  canPlay() {
    return this.count >= 8;
  }

  startReplay(onComplete = null) {
    if (!this.canPlay()) {
      if (onComplete) onComplete();
      return false;
    }
    this.recording = false;
    this.playing = true;
    this.playTime = 0;
    this._onComplete = onComplete;
    return true;
  }

  stopReplay(triggerCallback = false) {
    if (!this.playing) return;
    this.playing = false;
    this.playTime = 0;
    const cb = this._onComplete;
    this._onComplete = null;
    if (triggerCallback && cb) cb();
  }

  isPlaying() {
    return this.playing;
  }

  /**
   * Advances deterministic slow-motion playback and writes exact interpolated
   * ball & camera states without running physics.
   */
  update(dt, ball, cameraController) {
    if (!this.playing || this.count < 2) return false;

    const totalRecorded = this.frames[this.count - 1].time;
    const scaledRate = Math.max(
      this.playbackRate,
      totalRecorded / Math.max(0.8, this.maxReplayDuration)
    );
    this.playTime += dt * scaledRate;

    if (this.playTime >= totalRecorded) {
      this.stopReplay(true);
      return false;
    }

    // Locate bracketing recorded frames deterministically
    let idx = 0;
    while (idx < this.count - 2 && this.frames[idx + 1].time < this.playTime) {
      idx += 1;
    }

    const a = this.frames[idx];
    const b = this.frames[Math.min(this.count - 1, idx + 1)];
    const span = Math.max(1e-5, b.time - a.time);
    const t = THREE.MathUtils.clamp((this.playTime - a.time) / span, 0, 1);

    this._interpBallPos.lerpVectors(a.ballPos, b.ballPos, t);
    this._interpBallRot.set(
      THREE.MathUtils.lerp(a.ballRot.x, b.ballRot.x, t),
      THREE.MathUtils.lerp(a.ballRot.y, b.ballRot.y, t),
      THREE.MathUtils.lerp(a.ballRot.z, b.ballRot.z, t),
      'YXZ'
    );
    this._interpCamPos.lerpVectors(a.camPos, b.camPos, t);
    this._interpCamLook.lerpVectors(a.camLook, b.camLook, t);
    const fov = THREE.MathUtils.lerp(a.camFov, b.camFov, t);

    // Apply exact recorded state to ball visual + contact shadow
    if (ball && ball.visualGroup) {
      ball.visualGroup.visible = true;
      ball.visualGroup.position.copy(this._interpBallPos);
      ball.visualGroup.rotation.copy(this._interpBallRot);
      if (ball.shadow) {
        const h = Math.max(0, this._interpBallPos.y);
        const s = THREE.MathUtils.clamp(1.0 + h * 0.085, 0.72, 2.25);
        ball.shadow.visible = true;
        ball.shadow.position.set(this._interpBallPos.x, 0.03, this._interpBallPos.z);
        ball.shadow.scale.set(s, 1, s);
        ball.shadow.material.opacity = THREE.MathUtils.clamp(0.56 - h * 0.045, 0.08, 0.56);
      }
      if (ball.trailLine) {
        ball.trailLine.material.color.setHex(0xfbbf24);
        ball.trailLine.material.opacity = 0.72;
      }
    }

    // Apply exact recorded broadcast camera pose with gentle slow-mo framing zoom
    if (cameraController) {
      cameraController.applyReplayFrame(
        this._interpCamPos,
        this._interpCamLook,
        Math.max(36, fov - 4)
      );
    }

    return true;
  }

  reset() {
    this.count = 0;
    this.recording = false;
    this.playing = false;
    this.recordTime = 0;
    this.playTime = 0;
    this._onComplete = null;
  }
}
