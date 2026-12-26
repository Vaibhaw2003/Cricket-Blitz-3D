import * as THREE from 'three';

/**
 * Mobile-optimized pooled InstancedMesh burst particle engine (1 draw call)
 * for pitch dust, golden bat-impact sparks, bowled wood splinters,
 * Four boundary sparks, and Six celebration fireworks/confetti.
 */
export class ParticleFX {
  constructor(maxParticles = 160) {
    this.max = maxParticles;
    this.mesh = null;
    this.particles = [];
    this.mobileScale = 1.0;
    this._dummy = new THREE.Object3D();
    this._color = new THREE.Color();
    this._tmpOrigin = new THREE.Vector3();
    this._disposables = [];
  }

  setMobileScale(isMobile) {
    // Reduce burst particle density gently on mobile devices while keeping punchy visuals
    this.mobileScale = isMobile ? 0.65 : 1.0;
  }

  setQualityScale(scale = 1.0) {
    this.mobileScale = THREE.MathUtils.clamp(scale, 0.35, 1.0);
  }

  build() {
    const geo = new THREE.BoxGeometry(0.11, 0.11, 0.11);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this._disposables.push(geo, mat);

    this.mesh = new THREE.InstancedMesh(geo, mat, this.max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;

    for (let i = 0; i < this.max; i++) {
      this.particles.push({
        active: false,
        life: 0,
        maxLife: 1,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        scale: 1,
      });
      this._dummy.scale.set(0, 0, 0);
      this._dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this._dummy.matrix);
      this.mesh.setColorAt(i, this._color.setHex(0xffffff));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    return this.mesh;
  }

  emitBurst(origin, { count = 16, colors = [0xf59e0b, 0xffffff], speed = 5.5, upward = 3.5, life = 0.65, size = 0.9 } = {}) {
    const scaledCount = Math.max(4, Math.round(count * this.mobileScale));
    let spawned = 0;
    for (let i = 0; i < this.max && spawned < scaledCount; i++) {
      const p = this.particles[i];
      if (p.active) continue;
      p.active = true;
      p.life = 0;
      p.maxLife = life * (0.7 + Math.random() * 0.5);
      p.pos.copy(origin);
      const ang = Math.random() * Math.PI * 2;
      const spd = speed * (0.35 + Math.random() * 0.85);
      p.vel.set(Math.cos(ang) * spd, upward * (0.5 + Math.random() * 0.8), Math.sin(ang) * spd);
      p.scale = size * (0.6 + Math.random() * 0.7);
      this._color.setHex(colors[spawned % colors.length]);
      this.mesh.setColorAt(i, this._color);
      spawned += 1;
    }
    if (spawned > 0 && this.mesh.instanceColor) {
      this.mesh.instanceColor.needsUpdate = true;
    }
  }

  emitDust(origin) {
    this.emitBurst(origin, {
      count: 10,
      colors: [0xd9be8e, 0xc4a472, 0xe8d5b3],
      speed: 2.2,
      upward: 1.8,
      life: 0.45,
      size: 0.65,
    });
  }

  emitPerfectImpact(origin) {
    this.emitBurst(origin, {
      count: 26,
      colors: [0xfbbf24, 0xfef08a, 0xffffff],
      speed: 7.5,
      upward: 4.5,
      life: 0.55,
      size: 0.95,
    });
  }

  emitFourCelebration(origin = null) {
    if (origin) {
      this.emitBurst(origin, {
        count: 24,
        colors: [0x38bdf8, 0xe0f2fe, 0xffffff],
        speed: 8.5,
        upward: 5.5,
        life: 0.95,
        size: 1.25,
      });
    }
    this._tmpOrigin.set(0, 7.0, 2);
    this.emitBurst(this._tmpOrigin, {
      count: 28,
      colors: [0x38bdf8, 0x0ea5e9, 0xffffff, 0xf59e0b],
      speed: 10.5,
      upward: 5.0,
      life: 1.3,
      size: 1.35,
    });
  }

  emitSixCelebration(origin = null) {
    if (origin) {
      this.emitBurst(origin, {
        count: 28,
        colors: [0xfbbf24, 0xfef08a, 0xf97316, 0xffffff],
        speed: 11.0,
        upward: 7.0,
        life: 1.15,
        size: 1.4,
      });
    }
    // Dual stadium fireworks & confetti cascade above the pitch
    this._tmpOrigin.set(-8, 9.5, -6);
    this.emitBurst(this._tmpOrigin, {
      count: 28,
      colors: [0xf59e0b, 0xfef08a, 0x38bdf8, 0xffffff],
      speed: 12.5,
      upward: 6.5,
      life: 1.55,
      size: 1.65,
    });
    this._tmpOrigin.set(8, 9.5, -6);
    this.emitBurst(this._tmpOrigin, {
      count: 28,
      colors: [0xf59e0b, 0x22c55e, 0xef4444, 0xffffff],
      speed: 12.5,
      upward: 6.5,
      life: 1.55,
      size: 1.65,
    });
  }

  emitConfetti() {
    this.emitSixCelebration(null);
  }

  emitWicketSplinters(origin) {
    this.emitBurst(origin, {
      count: 24,
      colors: [0xe6cb94, 0xf8fafc, 0xef4444],
      speed: 6.5,
      upward: 4.8,
      life: 0.78,
      size: 0.9,
    });
  }

  update(dt) {
    let dirty = false;
    for (let i = 0; i < this.max; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      dirty = true;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        this._dummy.scale.set(0, 0, 0);
        this._dummy.updateMatrix();
        this.mesh.setMatrixAt(i, this._dummy.matrix);
        continue;
      }
      p.vel.y -= 9.5 * dt;
      p.pos.addScaledVector(p.vel, dt);
      if (p.pos.y < 0.04) {
        p.pos.y = 0.04;
        p.vel.y *= -0.3;
        p.vel.x *= 0.7;
        p.vel.z *= 0.7;
      }
      const k = 1 - p.life / p.maxLife;
      const sc = p.scale * k;
      this._dummy.position.copy(p.pos);
      this._dummy.rotation.set(p.life * 6, p.life * 4, p.life * 5);
      this._dummy.scale.set(sc, sc, sc);
      this._dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this._dummy.matrix);
    }
    if (dirty) {
      this.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  dispose() {
    for (const d of this._disposables) {
      if (d && typeof d.dispose === 'function') d.dispose();
    }
  }
}
