import * as THREE from 'three';
import { FIELDER_POSITIONS } from '../core/constants.js';
import { buildPlayerRig } from './PlayerRigBuilder.js';

/**
 * Manages the 10 composite fielding team players (including Wicket Keeper).
 * Fielders turn and sprint toward a struck ball and can intercept grounded shots or catch lofted balls.
 */
export class FielderManager {
  constructor(shadowTexture) {
    this.shadowTexture = shadowTexture;
    this.group = new THREE.Group();
    this.group.name = 'Fielders';
    this.fielders = [];
  }

  build() {
    FIELDER_POSITIONS.forEach((pos) => {
      const isKeeper = pos.role === 'keeper';
      const rig = buildPlayerRig({
        jerseyColor: 0xc2410c,
        trimColor: 0xf8fafc,
        trouserColor: 0x1e293b,
        skinColor: Math.random() > 0.5 ? 0xc68e65 : 0x9f6b47,
        padColor: isKeeper ? 0x1e293b : null,
        gloveColor: isKeeper ? 0xf59e0b : 0xf8fafc,
        capColor: isKeeper ? 0x0f172a : 0x9a3412,
        shadowTexture: this.shadowTexture,
      });

      rig.root.position.set(pos.x, 0, pos.z);
      // Face batsman / striker zone at (0, 0, 9)
      rig.root.lookAt(0, 0, 9.0);

      if (isKeeper) {
        rig.hips.position.y = 0.72;
        rig.torso.rotation.x = -0.35;
        rig.leftLeg.legPivot.rotation.x = -0.45;
        rig.leftLeg.kneePivot.rotation.x = 0.65;
        rig.rightLeg.legPivot.rotation.x = -0.45;
        rig.rightLeg.kneePivot.rotation.x = 0.65;
      }

      this.group.add(rig.root);
      this.fielders.push({
        role: pos.role,
        ring: pos.ring,
        rig,
        home: new THREE.Vector3(pos.x, 0, pos.z),
        chasing: false,
        speed: isKeeper ? 4.8 : pos.ring === 'deep' ? 7.8 : 7.2,
        phase: Math.random() * Math.PI * 2,
      });
    });

    return this.group;
  }

  reset() {
    for (const f of this.fielders) {
      f.chasing = false;
      f.rig.root.position.copy(f.home);
      f.rig.root.lookAt(0, 0, 9.0);
      f.rig.leftLeg.legPivot.rotation.x = f.role === 'keeper' ? -0.45 : 0;
      f.rig.rightLeg.legPivot.rotation.x = f.role === 'keeper' ? -0.45 : 0;
      f.rig.leftArm.shoulder.rotation.x = 0;
      f.rig.rightArm.shoulder.rotation.x = 0;
      f.rig.hips.position.y = f.role === 'keeper' ? 0.72 : 0.92;
    }
  }

  /**
   * Moves fielders toward active struck ball and checks for field stop or catch.
   * Returns { type: 'catch' | 'stop', fielderRole } or null.
   */
  update(dt, elapsed, ballPos, ballVel, isHitInPlay) {
    for (const f of this.fielders) {
      if (!isHitInPlay || !ballPos) {
        // Subtle idle readiness sway
        if (f.role !== 'keeper') {
          f.rig.hips.position.y = 0.92 + Math.sin(elapsed * 2.2 + f.phase) * 0.012;
        }
        continue;
      }

      const dx = ballPos.x - f.rig.root.position.x;
      const dz = ballPos.z - f.rig.root.position.z;
      const dist = Math.hypot(dx, dz);

      // Chase only nearest fielders within realistic radius
      if (dist < 28 && f.role !== 'keeper') {
        f.chasing = true;
        const moveDist = Math.min(dist, f.speed * dt);
        if (dist > 0.25) {
          f.rig.root.position.x += (dx / dist) * moveDist;
          f.rig.root.position.z += (dz / dist) * moveDist;
          f.rig.root.lookAt(ballPos.x, 0, ballPos.z);

          const stride = elapsed * 14 + f.phase;
          f.rig.leftLeg.legPivot.rotation.x = Math.sin(stride) * 0.65;
          f.rig.rightLeg.legPivot.rotation.x = -Math.sin(stride) * 0.65;
          f.rig.leftArm.shoulder.rotation.x = -Math.sin(stride) * 0.5;
          f.rig.rightArm.shoulder.rotation.x = Math.sin(stride) * 0.5;
          f.rig.hips.position.y = 0.92 + Math.abs(Math.sin(stride)) * 0.06;
        }

        // Catch check: if lofted ball is falling near fielder at catchable chest-to-overhead height
        const horizontalSpeed = Math.hypot(ballVel.x, ballVel.z);
        if (dist < 1.55 && ballPos.y > 0.45 && ballPos.y < 2.25 && ballVel.y <= 3.5) {
          return { type: 'catch', fielderRole: f.role };
        }

        // Ground intercept stop check (slower balls or well inside fielder reach)
        if (dist < 1.35 && ballPos.y <= 0.45 && horizontalSpeed < 22) {
          return { type: 'stop', fielderRole: f.role };
        }
      }
    }
    return null;
  }

  dispose() {
    for (const f of this.fielders) {
      f.rig.dispose();
    }
  }
}
