import * as THREE from 'three';
import { PITCH, SHOT_DIRECTIONS } from '../core/constants.js';
import { buildPlayerRig } from './PlayerRigBuilder.js';
import { CharacterAssetLoader } from './CharacterAssetLoader.js';
import { blendRigPose, snapRigPose } from './PoseBlender.js';

const BATSMAN_POSES = Object.freeze({
  idle: {
    hipsY: 0.86,
    hipsRot: [0, 0, 0],
    torso: [-0.24, 0.14, -0.03],
    head: [0.18, 0.88, 0],
    lLeg: [-0.22, 0, -0.08],
    lKnee: 0.34,
    rLeg: [-0.18, 0, 0.08],
    rKnee: 0.28,
    lShoulder: [-0.62, 0.34, -0.24],
    lElbow: [-0.58, 0, 0],
    rShoulder: [-0.52, -0.14, 0.24],
    rElbow: [-0.62, 0.14, -0.1],
    bat: [0.38, 0.18, 0.12],
  },
  backlift: {
    hipsY: 0.84,
    hipsRot: [0, -0.08, 0],
    torso: [-0.28, -0.12, -0.04],
    head: [0.22, 0.96, 0],
    lLeg: [-0.26, 0, -0.1],
    lKnee: 0.42,
    rLeg: [-0.22, 0, 0.1],
    rKnee: 0.36,
    lShoulder: [-1.18, 0.28, -0.32],
    lElbow: [-0.88, 0, 0],
    rShoulder: [-1.25, -0.22, 0.36],
    rElbow: [-0.95, 0.2, -0.12],
    bat: [0.85, 0.25, 0.22],
  },
  straightDrive: {
    hipsY: 0.8,
    hipsRot: [0.06, 0.12, 0],
    torso: [-0.38, 0.28, 0.03],
    head: [0.28, 0.78, 0],
    lLeg: [-0.74, 0, -0.05],
    lKnee: 0.62,
    rLeg: [0.38, 0, 0.08],
    rKnee: 0.22,
    lShoulder: [-1.82, 0.14, -0.16],
    lElbow: [-0.22, 0, 0],
    rShoulder: [-1.88, -0.12, 0.18],
    rElbow: [-0.28, 0.1, -0.06],
    bat: [-0.42, 0.06, 0.04],
  },
  coverDrive: {
    hipsY: 0.79,
    hipsRot: [0.08, 0.28, 0.05],
    torso: [-0.4, 0.56, 0.08],
    head: [0.3, 0.64, 0],
    lLeg: [-0.78, -0.14, -0.08],
    lKnee: 0.66,
    rLeg: [0.42, 0, 0.1],
    rKnee: 0.2,
    lShoulder: [-1.96, 0.38, -0.28],
    lElbow: [-0.18, 0, 0],
    rShoulder: [-2.02, 0.18, 0.22],
    rElbow: [-0.34, 0.16, -0.08],
    bat: [-0.52, 0.36, 0.18],
  },
  pull: {
    hipsY: 0.88,
    hipsRot: [0, -0.32, 0],
    torso: [-0.12, -0.66, -0.06],
    head: [0.16, 1.06, 0],
    lLeg: [0.22, 0, -0.12],
    lKnee: 0.26,
    rLeg: [-0.38, 0, 0.14],
    rKnee: 0.48,
    lShoulder: [-1.32, 0.82, -0.58],
    lElbow: [-0.32, 0, 0],
    rShoulder: [-1.46, 0.72, 0.52],
    rElbow: [-0.26, 0.22, -0.18],
    bat: [-0.66, 0.62, 0.36],
  },
  hook: {
    hipsY: 0.9,
    hipsRot: [-0.04, -0.44, -0.08],
    torso: [0.14, -0.78, -0.12],
    head: [-0.14, 1.12, 0],
    lLeg: [0.28, 0, -0.14],
    lKnee: 0.18,
    rLeg: [-0.46, 0, 0.16],
    rKnee: 0.54,
    lShoulder: [-2.18, 0.86, -0.62],
    lElbow: [-0.38, 0, 0],
    rShoulder: [-2.32, 0.78, 0.56],
    rElbow: [-0.34, 0.2, -0.22],
    bat: [-0.78, 0.74, 0.48],
  },
  cut: {
    hipsY: 0.85,
    hipsRot: [0.02, 0.46, 0.06],
    torso: [-0.24, 0.78, 0.12],
    head: [0.22, 0.48, 0],
    lLeg: [0.2, 0, -0.1],
    lKnee: 0.28,
    rLeg: [-0.42, 0.16, 0.14],
    rKnee: 0.52,
    lShoulder: [-1.42, -0.78, -0.44],
    lElbow: [-0.34, 0, 0],
    rShoulder: [-1.52, -0.68, 0.66],
    rElbow: [-0.28, -0.18, 0.18],
    bat: [-0.55, -0.78, -0.34],
  },
  lofted: {
    hipsY: 0.82,
    hipsRot: [0.04, 0.38, -0.04],
    torso: [0.14, 0.64, -0.06],
    head: [-0.18, 0.54, 0],
    lLeg: [-0.66, 0, -0.05],
    lKnee: 0.54,
    rLeg: [0.42, 0, 0.08],
    rKnee: 0.18,
    lShoulder: [-2.6, 0.28, -0.28],
    lElbow: [-0.24, 0, 0],
    rShoulder: [-2.72, -0.2, 0.28],
    rElbow: [-0.32, 0.15, -0.12],
    bat: [-0.9, 0.22, -0.08],
  },
});

const BATSMAN_GLTF_ALIASES = {
  idle: ['idle', 'stance', 'ready'],
  backlift: ['backlift', 'ready', 'prepare', 'windup'],
  straightDrive: ['straight', 'frontfoot', 'drive', 'swing'],
  coverDrive: ['cover', 'frontfoot', 'drive', 'swing'],
  pull: ['pull', 'backfoot', 'back_foot'],
  hook: ['hook', 'pull', 'backfoot'],
  cut: ['cut', 'square', 'backfoot'],
  lofted: ['six', 'loft', 'power', 'smash', 'hit'],
  frontFoot: ['frontfoot', 'drive', 'swing'],
  backFoot: ['backfoot', 'pull', 'cut'],
  sixHit: ['six', 'loft', 'smash'],
};

/**
 * Striker Batsman character with detailed cricket gear (helmet, grille, gloves,
 * contoured pads, English willow bat), optional GLTFLoader + AnimationMixer support,
 * and smooth pose blending across idle, backlift, front-foot, back-foot, and six-hitting animations.
 */
export class Batsman {
  constructor(textureFactory, shadowTexture) {
    this.textureFactory = textureFactory;
    this.shadowTexture = shadowTexture;
    this.root = new THREE.Group();
    this.root.name = 'StrikerBatsman';
    this.rig = null;
    this.gltfChar = null;
    this.batPivot = null;
    this.batSweetSpot = new THREE.Object3D();
    this._disposables = [];

    this.aimDirection = SHOT_DIRECTIONS.STRAIGHT;
    this.animState = 'idle'; // 'idle' | 'backlift' | 'frontFoot' | 'backFoot' | 'sixHit' | 'followThrough'
    this.shotTime = 0;
    this.shotDuration = 0.58;
    this.shotDir = SHOT_DIRECTIONS.STRAIGHT;

    this._baseZ = PITCH.STRIKER_CREASE_Z - 0.12;
    this._worldSweetSpot = new THREE.Vector3();
    this._loader = new CharacterAssetLoader();
  }

  build() {
    this.rig = buildPlayerRig({
      jerseyColor: 0x1652ad,
      trimColor: 0xf59e0b,
      trouserColor: 0x133e87,
      skinColor: 0xc2895f,
      padColor: 0xf8fafc,
      helmetColor: 0x0f2d5e,
      gloveColor: 0xf8fafc,
      shadowTexture: this.shadowTexture,
      isBatsman: true,
    });

    // Right-handed batsman stands on leg side (-X) facing off side (+X), left shoulder toward bowler (-Z)
    this.root.position.set(-0.46, PITCH.SURFACE_Y, this._baseZ);
    this.root.rotation.y = -Math.PI * 0.42;
    this.root.add(this.rig.root);

    // Authentic English willow cricket bat
    this.batPivot = new THREE.Group();
    this.batPivot.position.set(0.0, -0.26, -0.02);

    const handleMat = this._track(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.85 }));
    const gripBandMat = this._track(new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.55 }));
    const willowTex = this.textureFactory.createWillowBatTexture();
    const bladeMat = this._track(
      new THREE.MeshStandardMaterial({ map: willowTex, roughness: 0.4, metalness: 0.04 })
    );

    const handle = new THREE.Mesh(this._track(new THREE.CylinderGeometry(0.022, 0.025, 0.3, 10)), handleMat);
    handle.position.y = -0.14;
    this.batPivot.add(handle);

    const gripBand = new THREE.Mesh(this._track(new THREE.CylinderGeometry(0.025, 0.025, 0.055, 10)), gripBandMat);
    gripBand.position.y = -0.04;
    this.batPivot.add(gripBand);

    const blade = new THREE.Mesh(this._track(new THREE.BoxGeometry(0.115, 0.57, 0.044)), bladeMat);
    blade.position.y = -0.55;
    blade.castShadow = true;
    this.batPivot.add(blade);

    // Raised willow back ridge spine
    const spine = new THREE.Mesh(this._track(new THREE.BoxGeometry(0.045, 0.52, 0.022)), bladeMat);
    spine.position.set(0, -0.54, 0.026);
    this.batPivot.add(spine);

    this.batSweetSpot.position.set(0, -0.64, -0.02);
    this.batPivot.add(this.batSweetSpot);

    this.rig.rightArm.elbow.add(this.batPivot);
    snapRigPose(this.rig, BATSMAN_POSES.idle, this.batPivot);

    // Attempt optional GLTF/GLB load only if explicitly configured
    const modelUrl = CharacterAssetLoader.getConfiguredUrl('batsman');
    if (modelUrl) {
      this.loadModel(modelUrl);
    }

    return this.root;
  }

  async loadModel(url) {
    const loaded = await this._loader.loadCharacter(url, {
      targetHeight: 1.84,
      aliasMap: BATSMAN_GLTF_ALIASES,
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

  setAim(direction) {
    this.aimDirection = direction;
  }

  setState(nextState) {
    if (this.animState === nextState) return;
    this.animState = nextState;

    if (this.gltfChar) {
      const looping = nextState === 'idle' || nextState === 'backlift';
      this.gltfChar.play(nextState, { fade: 0.2, loop: looping, clamp: !looping });
    }
  }

  /**
   * Triggers a specific cricket batting shot animation:
   *  straightDrive | coverDrive | pull | hook | cut | lofted
   *  (Also accepts legacy aliases: frontFoot, backFoot, sixHit.)
   */
  triggerShot(shotType = 'straightDrive', direction = SHOT_DIRECTIONS.STRAIGHT) {
    let resolved = shotType;
    if (resolved === 'sixHit') resolved = 'lofted';
    else if (resolved === 'frontFoot') {
      resolved = direction === SHOT_DIRECTIONS.RIGHT ? 'coverDrive' : 'straightDrive';
    } else if (resolved === 'backFoot') {
      resolved = direction === SHOT_DIRECTIONS.RIGHT ? 'cut' : 'pull';
    }
    this.shotDir = direction || this.aimDirection;
    this.shotTime = 0;
    this.shotDuration = resolved === 'lofted' || resolved === 'hook' ? 0.66 : 0.54;
    this.setState(resolved);
  }

  // Backward-compatible wrapper preserved for existing callers
  triggerSwing(direction, loft = false, deliveryType = 'good') {
    let shotType = 'straightDrive';
    if (loft) {
      shotType = 'lofted';
    } else if (deliveryType === 'bouncer') {
      shotType = direction === SHOT_DIRECTIONS.RIGHT ? 'cut' : direction === SHOT_DIRECTIONS.LEFT ? 'hook' : 'pull';
    } else if (direction === SHOT_DIRECTIONS.LEFT) {
      shotType = 'pull';
    } else if (direction === SHOT_DIRECTIONS.RIGHT) {
      shotType = 'coverDrive';
    }
    this.triggerShot(shotType, direction);
  }

  reset() {
    this.shotTime = 0;
    this.setState('idle');
    this.root.position.set(-0.46, PITCH.SURFACE_Y, this._baseZ);
  }

  getSweetSpotWorldPosition() {
    this.batSweetSpot.getWorldPosition(this._worldSweetSpot);
    return this._worldSweetSpot;
  }

  update(dt, elapsed) {
    if (this.gltfChar) {
      this.gltfChar.update(dt);
    }

    // Subtle lateral footwork shift based on selected shot zone
    const targetX =
      this.aimDirection === SHOT_DIRECTIONS.LEFT
        ? -0.34
        : this.aimDirection === SHOT_DIRECTIONS.RIGHT
          ? -0.58
          : -0.46;
    this.root.position.x = THREE.MathUtils.damp(this.root.position.x, targetX, 8, dt);

    // Compute forward/back crease footwork Z offset smoothly
    let targetZ = this._baseZ;
    if (this.animState === 'straightDrive' || this.animState === 'coverDrive') {
      targetZ = this._baseZ - 0.54;
    } else if (this.animState === 'lofted') {
      targetZ = this._baseZ - 0.44;
    } else if (this.animState === 'pull' || this.animState === 'hook' || this.animState === 'cut') {
      targetZ = this._baseZ + 0.36;
    } else if (this.animState === 'backlift') {
      targetZ = this._baseZ + 0.08;
    }
    this.root.position.z = THREE.MathUtils.damp(this.root.position.z, targetZ, 11, dt);

    if (!this.rig || !this.rig.root.visible) return;

    const dirYaw =
      this.shotDir === SHOT_DIRECTIONS.LEFT
        ? -0.52
        : this.shotDir === SHOT_DIRECTIONS.RIGHT
          ? 0.42
          : 0.0;

    if (this.animState === 'idle') {
      const breathe = Math.sin(elapsed * 2.8) * 0.014;
      const tap = Math.sin(elapsed * 5.2) * 0.04;
      const pose = {
        ...BATSMAN_POSES.idle,
        hipsY: BATSMAN_POSES.idle.hipsY + breathe,
        bat: [BATSMAN_POSES.idle.bat[0] + tap, BATSMAN_POSES.idle.bat[1], BATSMAN_POSES.idle.bat[2]],
      };
      blendRigPose(this.rig, pose, 7.5, dt, this.batPivot);
      return;
    }

    if (this.animState === 'backlift') {
      const coil = Math.sin(elapsed * 4.5) * 0.025;
      const pose = {
        ...BATSMAN_POSES.backlift,
        hipsY: BATSMAN_POSES.backlift.hipsY + coil * 0.4,
        rShoulder: [
          BATSMAN_POSES.backlift.rShoulder[0] + coil,
          BATSMAN_POSES.backlift.rShoulder[1],
          BATSMAN_POSES.backlift.rShoulder[2],
        ],
      };
      blendRigPose(this.rig, pose, 8.5, dt, this.batPivot);
      return;
    }

    if (this.animState === 'followThrough') {
      this.shotTime += dt;
      blendRigPose(this.rig, BATSMAN_POSES.idle, 3.2, dt, this.batPivot);
      if (this.shotTime > 0.65) {
        this.setState('idle');
      }
      return;
    }

    // Active shot animation curves ('straightDrive', 'coverDrive', 'pull', 'hook', 'cut', 'lofted')
    this.shotTime += dt;
    const p = Math.min(1, this.shotTime / this.shotDuration);

    if (p < 0.14) {
      // Crisp, low-latency preload backlift before explosive downswing
      blendRigPose(this.rig, BATSMAN_POSES.backlift, 22, dt, this.batPivot);
    } else {
      const basePose = BATSMAN_POSES[this.animState] || BATSMAN_POSES.straightDrive;
      const yawScale =
        this.animState === 'pull' || this.animState === 'hook' || this.animState === 'cut'
          ? 0.45
          : 0.78;
      const target = {
        ...basePose,
        torso: [basePose.torso[0], basePose.torso[1] + dirYaw * yawScale, basePose.torso[2]],
      };
      blendRigPose(this.rig, target, p < 0.52 ? 22 : 7.5, dt, this.batPivot);
    }

    if (this.shotTime >= this.shotDuration) {
      this.shotTime = 0;
      this.setState('followThrough');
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
