import * as THREE from 'three';
import { PITCH } from '../core/constants.js';
import { buildPlayerRig } from './PlayerRigBuilder.js';

/**
 * Manages both Striker and Non-Striker sets of 3 wooden stumps + 2 bails
 * with physics shatter/flying reaction on bowled or hit, plus the standing Umpire.
 */
export class WicketSystem {
  constructor(shadowTexture) {
    this.group = new THREE.Group();
    this.group.name = 'WicketSystem';
    this.shadowTexture = shadowTexture;
    this.strikerSet = null;
    this.bowlerSet = null;
    this.umpire = null;
    this._disposables = [];
    this._shattered = false;
  }

  build() {
    this.strikerSet = this._createStumpSet(PITCH.STRIKER_Z);
    this.bowlerSet = this._createStumpSet(PITCH.BOWLER_Z);
    this.group.add(this.strikerSet.group);
    this.group.add(this.bowlerSet.group);

    // Build standing umpire behind bowler's stumps
    this.umpire = buildPlayerRig({
      jerseyColor: 0xf8fafc,
      trimColor: 0x0f172a,
      trouserColor: 0x1e293b,
      skinColor: 0xb9825c,
      isUmpire: true,
      shadowTexture: this.shadowTexture,
    });
    this.umpire.root.position.set(0.35, 0, PITCH.BOWLER_Z - 2.6);
    this.umpire.root.rotation.y = Math.PI; // Face toward striker end (+Z)
    this.umpire.leftArm.shoulder.rotation.z = -0.14;
    this.umpire.rightArm.shoulder.rotation.z = 0.14;
    this.group.add(this.umpire.root);

    return this.group;
  }

  _track(x) {
    this._disposables.push(x);
    return x;
  }

  _createStumpSet(zPos) {
    const group = new THREE.Group();
    group.position.set(0, PITCH.SURFACE_Y, zPos);

    const woodMat = this._track(
      new THREE.MeshStandardMaterial({ color: 0xe6cb94, roughness: 0.45, metalness: 0.04 })
    );
    const bailMat = this._track(
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35, metalness: 0.08 })
    );
    const stripeMat = this._track(
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4, metalness: 0.15 })
    );

    const stumps = [];
    const stumpGeo = this._track(
      new THREE.CylinderGeometry(PITCH.STUMP_RADIUS * 0.92, PITCH.STUMP_RADIUS, PITCH.STUMP_HEIGHT, 10)
    );
    const capGeo = this._track(new THREE.CylinderGeometry(PITCH.STUMP_RADIUS, PITCH.STUMP_RADIUS, 0.06, 10));

    [-PITCH.STUMP_SPACING, 0, PITCH.STUMP_SPACING].forEach((sx) => {
      const sGroup = new THREE.Group();
      const basePos = new THREE.Vector3(sx, 0, 0);
      sGroup.position.copy(basePos);

      const pole = new THREE.Mesh(stumpGeo, woodMat);
      pole.position.y = PITCH.STUMP_HEIGHT / 2;
      pole.castShadow = true;
      sGroup.add(pole);

      const band = new THREE.Mesh(capGeo, stripeMat);
      band.position.y = PITCH.STUMP_HEIGHT - 0.12;
      sGroup.add(band);

      group.add(sGroup);
      stumps.push({
        mesh: sGroup,
        basePos,
        vel: new THREE.Vector3(),
        angVel: new THREE.Vector3(),
        active: false,
      });
    });

    const bails = [];
    const bailGeo = this._track(new THREE.CylinderGeometry(0.013, 0.013, PITCH.BAIL_LENGTH, 8));
    bailGeo.rotateZ(Math.PI / 2);

    [-PITCH.STUMP_SPACING / 2, PITCH.STUMP_SPACING / 2].forEach((bx) => {
      const bail = new THREE.Mesh(bailGeo, bailMat);
      const basePos = new THREE.Vector3(bx, PITCH.STUMP_HEIGHT + 0.016, 0);
      bail.position.copy(basePos);
      bail.castShadow = true;
      group.add(bail);
      bails.push({
        mesh: bail,
        basePos,
        vel: new THREE.Vector3(),
        angVel: new THREE.Vector3(),
        active: false,
      });
    });

    return { group, stumps, bails, zPos };
  }

  shatterStriker(impactVel) {
    if (this._shattered || !this.strikerSet) return;
    this._shattered = true;

    const speed = Math.max(4, impactVel ? impactVel.length() * 0.25 : 6);
    this.strikerSet.stumps.forEach((s, idx) => {
      s.active = true;
      const spread = (idx - 1) * 1.9 + (Math.random() - 0.5) * 0.8;
      s.vel.set(spread, 2.6 + Math.random() * 2.1, 2.5 + speed * 0.45);
      s.angVel.set(7 + Math.random() * 6, (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 6);
    });

    this.strikerSet.bails.forEach((b, idx) => {
      b.active = true;
      b.vel.set((idx === 0 ? -1 : 1) * (2.4 + Math.random() * 2.2), 5.2 + Math.random() * 2.4, 3.8 + speed * 0.5);
      b.angVel.set(14 + Math.random() * 10, 10 + Math.random() * 8, 12 + Math.random() * 8);
    });
  }

  signalUmpire(type) {
    if (!this.umpire) return;
    if (type === 'six') {
      // Umpire raises both arms high
      this.umpire.leftArm.shoulder.rotation.set(0, 0, -2.75);
      this.umpire.rightArm.shoulder.rotation.set(0, 0, 2.75);
    } else if (type === 'wicket') {
      // Right index arm raised for Out
      this.umpire.rightArm.shoulder.rotation.set(0, 0, 2.8);
      this.umpire.leftArm.shoulder.rotation.set(0, 0, -0.14);
    } else if (type === 'four') {
      // Right arm waved horizontally
      this.umpire.rightArm.shoulder.rotation.set(0, 0, 1.55);
      this.umpire.leftArm.shoulder.rotation.set(0, 0, -0.14);
    } else if (type === 'wide') {
      // Both arms stretched straight out horizontally
      this.umpire.leftArm.shoulder.rotation.set(0, 0, -1.55);
      this.umpire.rightArm.shoulder.rotation.set(0, 0, 1.55);
    } else if (type === 'noball') {
      // One arm extended horizontally out
      this.umpire.rightArm.shoulder.rotation.set(0, 0, 1.55);
      this.umpire.leftArm.shoulder.rotation.set(0, 0, -0.14);
    } else {
      this.umpire.leftArm.shoulder.rotation.set(0, 0, -0.14);
      this.umpire.rightArm.shoulder.rotation.set(0, 0, 0.14);
    }
  }

  reset() {
    this._shattered = false;
    if (this.strikerSet) {
      for (const s of this.strikerSet.stumps) {
        s.active = false;
        s.vel.set(0, 0, 0);
        s.angVel.set(0, 0, 0);
        s.mesh.position.copy(s.basePos);
        s.mesh.rotation.set(0, 0, 0);
      }
      for (const b of this.strikerSet.bails) {
        b.active = false;
        b.vel.set(0, 0, 0);
        b.angVel.set(0, 0, 0);
        b.mesh.position.copy(b.basePos);
        b.mesh.rotation.set(0, 0, 0);
      }
    }
    this.signalUmpire('idle');
  }

  update(dt) {
    if (!this._shattered || !this.strikerSet) return;
    const g = -12.5;
    const updatePieces = (list, floorY) => {
      for (const p of list) {
        if (!p.active) continue;
        p.vel.y += g * dt;
        p.mesh.position.addScaledVector(p.vel, dt);
        p.mesh.rotation.x += p.angVel.x * dt;
        p.mesh.rotation.y += p.angVel.y * dt;
        p.mesh.rotation.z += p.angVel.z * dt;
        if (p.mesh.position.y < floorY) {
          p.mesh.position.y = floorY;
          p.vel.y *= -0.35;
          p.vel.x *= 0.72;
          p.vel.z *= 0.72;
          p.angVel.multiplyScalar(0.68);
        }
      }
    };
    updatePieces(this.strikerSet.stumps, 0.04);
    updatePieces(this.strikerSet.bails, 0.02);
  }

  dispose() {
    for (const d of this._disposables) {
      if (d && typeof d.dispose === 'function') d.dispose();
    }
    if (this.umpire) this.umpire.dispose();
  }
}
