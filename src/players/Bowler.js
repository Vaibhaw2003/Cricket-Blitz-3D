import * as THREE from 'three';
import { PITCH } from '../core/constants.js';
import { buildPlayerRig } from './PlayerRigBuilder.js';
import { CharacterAssetLoader } from './CharacterAssetLoader.js';
import { blendRigPose, snapRigPose } from './PoseBlender.js';

const BOWLER_IDLE_POSE = Object.freeze({
  hipsY: 0.92,
  hipsRot: [0, 0, 0],
  torso: [0.06, 0, 0],
  head: [0, 0, 0],
  lLeg: [0, 0, 0],
  lKnee: 0,
  rLeg: [0, 0, 0],
  rKnee: 0,
  lShoulder: [-0.2, 0, -0.15],
  lElbow: [-0.15, 0, 0],
  rShoulder: [-0.22, 0, 0.16],
  rElbow: [-0.25, 0, 0],
});

const BOWLER_GLTF_ALIASES = {
  idle: ['idle', 'stand', 'ready'],
  runup: ['runup', 'run_up', 'run', 'sprint'],
  bowlingArm: ['bowl', 'delivery', 'action', 'windup', 'arm'],
  release: ['release', 'throw', 'bowl'],
  return: ['return', 'walk', 'jog', 'back'],
};

/**
 * Animated articulated Bowler with optional GLTFLoader + AnimationMixer support
 * and smooth blended states: idle -> runup -> bowlingArm -> release -> followThrough -> return.
 * Holds a visible crimson leather cricket ball in hand until the exact release frame.
 */
export class Bowler {
  constructor(shadowTexture, textureFactory = null) {
    this.shadowTexture = shadowTexture;
    this.textureFactory = textureFactory;
    this.root = new THREE.Group();
    this.root.name = 'Bowler';
    this.rig = null;
    this.gltfChar = null;
    this.handBall = null;
    this._loader = new CharacterAssetLoader();
    this._disposables = [];

    this.animState = 'idle'; // 'idle' | 'runup' | 'bowlingArm' | 'release' | 'followThrough' | 'return'
    this.runTime = 0;
    this.runDuration = 1.24;
    this.released = false;
    this.onRelease = null;

    this._startZ = PITCH.BOWLER_Z - 7.8;
    this._releaseZ = PITCH.BOWLER_CREASE_Z + 0.18;
    this._followZ = this._releaseZ + 2.55;
    this._releasePos = new THREE.Vector3();
    this._stridePhase = 0;
  }

  build() {
    this.rig = buildPlayerRig({
      jerseyColor: 0xc2410c,
      trimColor: 0xf8fafc,
      trouserColor: 0x1e293b,
      skinColor: 0xb9825c,
      capColor: 0x9a3412,
      shadowTexture: this.shadowTexture,
    });

    this.root.position.set(0.62, PITCH.SURFACE_Y, this._startZ);
    // Face striker end (+Z)
    this.root.rotation.y = Math.PI;
    this.root.add(this.rig.root);

    // Visible crimson stitched-leather cricket ball held in bowler's right hand until release
    const ballGeo = this._track(new THREE.SphereGeometry(0.072, 16, 12));
    const ballMatOpts = this.textureFactory
      ? {
          map: this.textureFactory.createCricketBallTexture(),
          roughnessMap: this.textureFactory.createCricketBallRoughnessTexture(),
          roughness: 1.0,
          metalness: 0.04,
          clearcoat: 0.8,
          clearcoatRoughness: 0.18,
        }
      : { color: 0xa61924, roughness: 0.28, metalness: 0.05 };
    const ballMat = this._track(
      this.textureFactory
        ? new THREE.MeshPhysicalMaterial(ballMatOpts)
        : new THREE.MeshStandardMaterial(ballMatOpts)
    );
    this.handBall = new THREE.Mesh(ballGeo, ballMat);
    this.handBall.position.set(0, -0.02, -0.03);
    this.rig.rightArm.hand.add(this.handBall);

    snapRigPose(this.rig, BOWLER_IDLE_POSE);

    // Attempt optional GLTF/GLB load only if explicitly configured
    const modelUrl = CharacterAssetLoader.getConfiguredUrl('bowler');
    if (modelUrl) {
      this.loadModel(modelUrl);
    }

    return this.root;
  }

  async loadModel(url) {
    const loaded = await this._loader.loadCharacter(url, {
      targetHeight: 1.88,
      aliasMap: BOWLER_GLTF_ALIASES,
    });
    if (!loaded) return false;
    if (this.gltfChar) this.gltfChar.dispose();
    this.gltfChar = loaded;
    if (this.rig) this.rig.root.visible = false;
    this.root.add(loaded.model);
    loaded.play(this.animState, { fade: 0.15, loop: true });
    return true;
  }

  _track(x) {
    this._disposables.push(x);
    return x;
  }

  _setState(nextState) {
    if (this.animState === nextState) return;
    this.animState = nextState;
    if (this.gltfChar) {
      const looping = nextState === 'idle' || nextState === 'runup' || nextState === 'return';
      this.gltfChar.play(nextState, { fade: 0.18, loop: looping, clamp: !looping });
    }
  }

  startDelivery(onRelease, options = {}) {
    this.runTime = 0;
    this.runDuration =
      typeof options.runDuration === 'number'
        ? THREE.MathUtils.clamp(options.runDuration, 0.95, 1.65)
        : 1.24;
    this.released = false;
    this.onRelease = onRelease || null;
    this.root.position.set(0.62, PITCH.SURFACE_Y, this._startZ);
    this.root.rotation.y = Math.PI;
    if (this.handBall) this.handBall.visible = true;
    this._setState('runup');
  }

  /**
   * Transitions bowler into a smooth turn-around jog back to the top of the mark.
   */
  startReturn() {
    if (this.animState === 'return' || this.animState === 'idle') return;
    if (this.handBall) this.handBall.visible = false;
    this._setState('return');
  }

  reset() {
    this.runTime = 0;
    this.released = false;
    this.onRelease = null;
    this.root.position.set(0.62, PITCH.SURFACE_Y, this._startZ);
    this.root.rotation.y = Math.PI;
    if (this.handBall) this.handBall.visible = true;
    this._setState('idle');
    if (this.rig) snapRigPose(this.rig, BOWLER_IDLE_POSE);
  }

  getReleaseWorldPosition() {
    if (!this.rig || !this.rig.root.visible) {
      return this._releasePos.set(0.62, 2.08, this._releaseZ);
    }
    this.rig.rightArm.hand.getWorldPosition(this._releasePos);
    return this._releasePos;
  }

  update(dt, elapsed) {
    if (this.gltfChar) {
      this.gltfChar.update(dt);
    }

    if (this.animState === 'idle') {
      this.root.rotation.y = THREE.MathUtils.damp(this.root.rotation.y, Math.PI, 8, dt);
      if (this.handBall) this.handBall.visible = true;
      if (this.rig && this.rig.root.visible) {
        const pose = {
          ...BOWLER_IDLE_POSE,
          hipsY: 0.92 + Math.sin(elapsed * 2.4) * 0.012,
        };
        blendRigPose(this.rig, pose, 6.5, dt);
      }
      return;
    }

    if (this.animState === 'return') {
      // Smoothly turn back toward bowling mark (-Z) and jog back
      const distLeft = this.root.position.z - this._startZ;
      if (distLeft > 0.25) {
        this.root.rotation.y = THREE.MathUtils.damp(this.root.rotation.y, 0, 7.5, dt);
        this.root.position.z = Math.max(this._startZ, this.root.position.z - 5.2 * dt);
        this._stridePhase += dt * 11.5;

        if (this.rig && this.rig.root.visible) {
          const jog = {
            hipsY: 0.92 + Math.abs(Math.sin(this._stridePhase)) * 0.045,
            torso: [-0.08, 0, 0],
            head: [0, 0, 0],
            lLeg: [Math.sin(this._stridePhase) * 0.48, 0, 0],
            lKnee: Math.max(0, -Math.cos(this._stridePhase) * 0.45),
            rLeg: [-Math.sin(this._stridePhase) * 0.48, 0, 0],
            rKnee: Math.max(0, Math.cos(this._stridePhase) * 0.45),
            lShoulder: [-Math.sin(this._stridePhase) * 0.36, 0, -0.14],
            lElbow: [-0.35, 0, 0],
            rShoulder: [Math.sin(this._stridePhase) * 0.36, 0, 0.14],
            rElbow: [-0.35, 0, 0],
          };
          blendRigPose(this.rig, jog, 12, dt);
        }
      } else {
        // Reached mark — turn cleanly to face batsman again
        this.root.rotation.y = THREE.MathUtils.damp(this.root.rotation.y, Math.PI, 8, dt);
        if (Math.abs(this.root.rotation.y - Math.PI) < 0.08) {
          this.root.rotation.y = Math.PI;
          if (this.handBall) this.handBall.visible = true;
          this._setState('idle');
        }
      }
      return;
    }

    // Active bowling sequence: runup (0..0.58) -> bowlingArm (0.58..0.78) -> release (0.78) -> followThrough (0.78..1.0)
    this.runTime += dt;
    const t = Math.min(1, this.runTime / this.runDuration);
    const r = this.rig;

    if (t < 0.58) {
      this._setState('runup');
      const rt = t / 0.58;
      this.root.position.z = THREE.MathUtils.lerp(this._startZ, this._releaseZ - 1.35, rt);
      const stride = rt * Math.PI * 5.2;

      if (r && r.root.visible) {
        const runPose = {
          hipsY: 0.92 + Math.abs(Math.sin(stride)) * 0.085,
          torso: [-0.22, 0, 0],
          head: [0.16, 0, 0],
          lLeg: [Math.sin(stride) * 0.72, 0, 0],
          lKnee: Math.max(0, -Math.cos(stride) * 0.68),
          rLeg: [-Math.sin(stride) * 0.72, 0, 0],
          rKnee: Math.max(0, Math.cos(stride) * 0.68),
          lShoulder: [-Math.sin(stride) * 0.62, 0, -0.18],
          lElbow: [-0.55, 0, 0],
          rShoulder: [Math.sin(stride) * 0.62, 0, 0.18],
          rElbow: [-0.65, 0, 0],
        };
        blendRigPose(r, runPose, 18, dt);
      }
    } else if (t < 0.78) {
      this._setState('bowlingArm');
      const wt = (t - 0.58) / 0.2;
      this.root.position.z = THREE.MathUtils.lerp(this._releaseZ - 1.35, this._releaseZ, wt);

      if (r && r.root.visible) {
        // Gather leap + high-arm coil windup
        const leapPose = {
          hipsY: 0.92 + Math.sin(wt * Math.PI) * 0.25,
          torso: [-0.12 - wt * 0.14, wt * 0.55, -wt * 0.18],
          head: [0.14, -wt * 0.45, 0],
          lLeg: [-0.55 * wt, 0, -0.08],
          lKnee: 0.55 * (1 - wt * 0.4),
          rLeg: [0.45 * wt, 0, 0.08],
          rKnee: 0.28,
          rShoulder: [-wt * Math.PI * 1.05, 0, 0.22],
          rElbow: [-0.1, 0, 0],
          lShoulder: [-1.95 + wt * 0.85, 0, -0.25],
          lElbow: [-0.25, 0, 0],
        };
        blendRigPose(r, leapPose, 20, dt);
      }
    } else {
      if (!this.released) {
        this.released = true;
        this._setState('release');
        const releasePos = this.getReleaseWorldPosition();
        if (this.handBall) this.handBall.visible = false;
        if (this.onRelease) {
          this.onRelease(releasePos);
        }
      }

      const ft = (t - 0.78) / 0.22;
      this._setState('followThrough');
      this.root.position.z = THREE.MathUtils.lerp(this._releaseZ, this._followZ, ft);

      if (r && r.root.visible) {
        const followPose = {
          hipsY: 0.89 + Math.sin(ft * Math.PI * 2) * 0.04,
          torso: [-0.36 + ft * 0.16, 0.55 - ft * 0.65, 0.12 * (1 - ft)],
          head: [0.22, 0, 0],
          rShoulder: [-Math.PI * 1.05 - ft * 2.05, 0, -0.28 * ft],
          rElbow: [-0.18, 0, 0],
          lShoulder: [-0.4 + ft * 0.25, 0, -0.35],
          lElbow: [-0.45, 0, 0],
          lLeg: [Math.sin(ft * Math.PI * 2) * 0.44, 0, 0],
          lKnee: 0.22,
          rLeg: [-Math.sin(ft * Math.PI * 2) * 0.44, 0, 0],
          rKnee: 0.22,
        };
        blendRigPose(r, followPose, 16, dt);
      }
    }

    if (this.runTime >= this.runDuration) {
      this._setState('followThrough');
    }
  }

  dispose() {
    for (const d of this._disposables) {
      if (d && typeof d.dispose === 'function') d.dispose();
    }
    if (this.rig) this.rig.dispose();
    if (this.gltfChar) this.gltfChar.dispose();
  }
}
