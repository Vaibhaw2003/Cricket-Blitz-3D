import * as THREE from 'three';
import { BALL, PITCH } from '../core/constants.js';

// Pre-allocated scratch helpers (zero GC allocations inside render/physics loop)
const _segDir = new THREE.Vector3();
const _closest = new THREE.Vector3();
const _stumpCenter = new THREE.Vector3();
const _toBall = new THREE.Vector3();

/**
 * Reusable 3D cricket ball module with:
 *  - Realistic quartered red leather PBR material (albedo + bump + roughness + clearcoat + 3D raised seam ring)
 *  - Controlled fixed-timestep physics accumulator (120 Hz) with frame-rate independent interpolation
 *  - Gravity-based ballistic launch solver calibrated for 80–145 km/h deliveries
 *  - Pitch/grass bounce restitution, friction, spin deviation, and aerodynamic swing
 *  - Swept continuous collision checks against stumps, ground, bat sweet-spot, and boundary rope
 */
export class Ball {
  constructor(textureFactory, shadowTexture) {
    this.textureFactory = textureFactory;
    this.shadowTexture = shadowTexture;

    this.group = new THREE.Group();
    this.group.name = 'CricketBallSystem';
    this.visualGroup = null;
    this.mesh = null;
    this.seamRing = null;
    this.shadow = null;
    this.trailLine = null;
    this._trailPositions = new Float32Array(42 * 3);
    this._trailCount = 0;

    // Physics state (authoritative simulation state)
    this.position = new THREE.Vector3(0, 2.0, PITCH.BOWLER_CREASE_Z);
    this.prevPosition = this.position.clone();
    this.renderPosition = this.position.clone();
    this.velocity = new THREE.Vector3();

    this._rot = new THREE.Euler(0, 0, 0, 'YXZ');
    this._prevRot = new THREE.Euler(0, 0, 0, 'YXZ');
    this._renderRot = new THREE.Euler(0, 0, 0, 'YXZ');
    this._accumulator = 0;

    // Delivery / flight dynamics
    this.spin = 0;             // Lateral deviation on pitch bounce (m/s)
    this.swing = 0;            // Mid-air lateral Magnus/seam acceleration (m/s^2)
    this.bounceBoost = 1.0;    // Per-variation bounce height multiplier (e.g. bouncer vs slower)
    this.skidFactor = 1.0;     // Per-variation post-bounce pace retention
    this.deliveryCategory = 'medium';
    this.deliverySpeedKmh = 120;

    // Lifecycle & collision flags
    this.hasBounced = false;
    this.bouncedAfterHit = false;
    this.isHit = false;
    this.stumpsHit = false;
    this.boundaryReported = false;
    this.active = false;
    this.flightTime = 0;
    this.maxHeightAfterHit = 0;
    this.lastBouncePos = new THREE.Vector3();
    this.lastImpactSpeed = 0;

    // Event hooks fired accurately inside the fixed-timestep simulation
    this.onBounce = null;
    this.onStumpHit = null;
    this.onBoundary = null;

    this._disposables = [];
  }

  build() {
    this.visualGroup = new THREE.Group();
    this.visualGroup.name = 'CricketBallVisual';
    this.visualGroup.visible = false;

    const map = this.textureFactory.createCricketBallTexture();
    const bumpMap = this.textureFactory.createCricketBallBumpTexture();
    const roughnessMap = this.textureFactory.createCricketBallRoughnessTexture();

    // Primary sphere: lacquered red match leather with varied roughness across seam vs polished halves
    const geo = this._track(new THREE.SphereGeometry(BALL.RADIUS, 28, 22));
    const mat = this._track(
      new THREE.MeshPhysicalMaterial({
        map,
        bumpMap,
        bumpScale: 0.0045,
        roughnessMap,
        roughness: 1.0,
        metalness: 0.04,
        clearcoat: 0.85,
        clearcoatRoughness: 0.16,
        sheen: 0.18,
        sheenRoughness: 0.55,
        sheenColor: new THREE.Color(0xffc9c9),
      })
    );
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.castShadow = true;
    this.visualGroup.add(this.mesh);

    // Composite raised cotton-linen equator seam collar for crisp spinning silhouette read
    const seamGeo = this._track(new THREE.TorusGeometry(BALL.RADIUS * 1.008, 0.0045, 8, 32));
    seamGeo.rotateX(Math.PI / 2);
    const seamMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0xf7f1e3,
        roughness: 0.88,
        metalness: 0.0,
      })
    );
    this.seamRing = new THREE.Mesh(seamGeo, seamMat);
    this.visualGroup.add(this.seamRing);

    this.group.add(this.visualGroup);

    // Ground-projected dynamic contact shadow directly under the ball for crisp depth perception
    const shGeo = this._track(new THREE.PlaneGeometry(0.44, 0.44));
    shGeo.rotateX(-Math.PI / 2);
    const shMat = this._track(
      new THREE.MeshBasicMaterial({
        map: this.shadowTexture,
        transparent: true,
        opacity: 0.52,
        depthWrite: false,
      })
    );
    this.shadow = new THREE.Mesh(shGeo, shMat);
    this.shadow.visible = false;
    this.group.add(this.shadow);

    // Luminous trajectory ribbon
    const trailGeo = this._track(new THREE.BufferGeometry());
    trailGeo.setAttribute('position', new THREE.BufferAttribute(this._trailPositions, 3));
    trailGeo.setDrawRange(0, 0);
    const trailMat = this._track(
      new THREE.LineBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.48,
      })
    );
    this.trailLine = new THREE.Line(trailGeo, trailMat);
    this.trailLine.frustumCulled = false;
    this.group.add(this.trailLine);

    return this.group;
  }

  _track(x) {
    this._disposables.push(x);
    return x;
  }

  /**
   * Launches a bowled delivery from the bowler's release hand position using
   * gravity-based ballistic equations calibrated to real 80–145 km/h speed ratios.
   */
  launchDelivery(origin, delivery, callbacks = {}) {
    // Support legacy signature where 3rd argument is directly an onBounce function
    const cb = typeof callbacks === 'function' ? { onBounce: callbacks } : callbacks || {};
    this.onBounce = cb.onBounce || null;
    this.onStumpHit = cb.onStumpHit || null;
    this.onBoundary = cb.onBoundary || null;

    this.position.copy(origin);
    this.prevPosition.copy(origin);
    this.renderPosition.copy(origin);
    this._accumulator = 0;

    this.hasBounced = false;
    this.bouncedAfterHit = false;
    this.isHit = false;
    this.stumpsHit = false;
    this.boundaryReported = false;
    this.active = true;
    this.flightTime = 0;
    this.maxHeightAfterHit = 0;
    this.lastImpactSpeed = 0;

    this.spin = delivery.spin || 0;
    this.swing = delivery.swing || 0;
    this.bounceBoost = delivery.bounceBoost || 1.0;
    this.skidFactor = delivery.skidFactor || 1.0;
    this.deliveryCategory = delivery.category || 'medium';
    this.deliverySpeedKmh = THREE.MathUtils.clamp(
      delivery.speedKmh || 120,
      BALL.MIN_BOWL_KMH,
      BALL.MAX_BOWL_KMH
    );

    // Solve gravity-based ballistic initial velocity to hit exact pitch bouncePoint
    const target = delivery.bouncePoint;
    const g = BALL.GRAVITY;
    const dz = Math.max(2.0, target.z - origin.z);
    const flightSpeedMps = (this.deliverySpeedKmh / 3.6) * BALL.SPEED_SCALE;

    // Derive physical flight time directly from delivery speed & length
    const tBounce =
      delivery.timeToBounce && delivery.timeToBounce > 0.2
        ? delivery.timeToBounce
        : dz / Math.max(10, flightSpeedMps);

    // Compensate slightly for horizontal air drag so ball lands cleanly inside the target ring
    const dragComp = 1 + 0.5 * BALL.AIR_DRAG * tBounce;
    const vx = ((target.x - origin.x - 0.5 * this.swing * tBounce * tBounce) / tBounce) * dragComp;
    const vz = ((target.z - origin.z) / tBounce) * dragComp;
    const vy = (target.y - origin.y - 0.5 * g * tBounce * tBounce) / tBounce;

    this.velocity.set(vx, vy, vz);

    // Orient seam slightly toward swing/spin direction for authentic broadcast visual
    const seamTilt = THREE.MathUtils.clamp(this.swing * 0.14 + this.spin * 0.12, -0.45, 0.45);
    this._rot.set(0, seamTilt, Math.PI * 0.5);
    this._prevRot.copy(this._rot);
    this._renderRot.copy(this._rot);

    this._clearTrail();
    if (this.trailLine) {
      const col =
        this.deliveryCategory === 'fast'
          ? 0xffedd5
          : this.deliveryCategory === 'slower'
            ? 0xe9d5ff
            : 0xffffff;
      this.trailLine.material.color.setHex(col);
      this.trailLine.material.opacity = 0.44;
    }

    if (this.visualGroup) this.visualGroup.visible = true;
    if (this.shadow) this.shadow.visible = true;
    this._syncVisuals();
  }

  /**
   * Computes trajectory sample points using the exact same gravity formula
   * (useful for previews, guides, or analytical checks).
   */
  computeDeliveryArc(origin, delivery, steps = 20) {
    const pts = [];
    const target = delivery.bouncePoint;
    const g = BALL.GRAVITY;
    const speedKmh = THREE.MathUtils.clamp(
      delivery.speedKmh || 120,
      BALL.MIN_BOWL_KMH,
      BALL.MAX_BOWL_KMH
    );
    const flightSpeedMps = (speedKmh / 3.6) * BALL.SPEED_SCALE;
    const tBounce =
      delivery.timeToBounce || Math.max(2.0, target.z - origin.z) / Math.max(10, flightSpeedMps);
    const swing = delivery.swing || 0;

    const vx = (target.x - origin.x - 0.5 * swing * tBounce * tBounce) / tBounce;
    const vz = (target.z - origin.z) / tBounce;
    const vy = (target.y - origin.y - 0.5 * g * tBounce * tBounce) / tBounce;

    for (let i = 0; i <= steps; i++) {
      const t = (i / steps) * tBounce;
      pts.push(
        new THREE.Vector3(
          origin.x + vx * t + 0.5 * swing * t * t,
          origin.y + vy * t + 0.5 * g * t * t,
          origin.z + vz * t
        )
      );
    }
    return pts;
  }

  applyBatHit(exitVelocity, launchLoft = false) {
    this.isHit = true;
    this.bouncedAfterHit = false;
    this.boundaryReported = false;
    this.swing = 0;
    this.spin = 0;
    this.bounceBoost = 1.0;
    this.skidFactor = 1.0;
    this.flightTime = 0;
    this.maxHeightAfterHit = this.position.y;
    this.prevPosition.copy(this.position);
    this.velocity.copy(exitVelocity);
    this._clearTrail();
    if (this.trailLine) {
      this.trailLine.material.color.setHex(launchLoft ? 0xfbbf24 : 0x38bdf8);
      this.trailLine.material.opacity = 0.86;
    }
  }

  reset() {
    this.active = false;
    this.isHit = false;
    this.hasBounced = false;
    this.bouncedAfterHit = false;
    this.stumpsHit = false;
    this.boundaryReported = false;
    this.flightTime = 0;
    this.maxHeightAfterHit = 0;
    this._accumulator = 0;
    this.velocity.set(0, 0, 0);
    this.prevPosition.copy(this.position);
    this.renderPosition.copy(this.position);
    this._clearTrail();
    if (this.visualGroup) this.visualGroup.visible = false;
    if (this.shadow) this.shadow.visible = false;
  }

  _clearTrail() {
    this._trailCount = 0;
    if (this.trailLine) {
      this.trailLine.geometry.setDrawRange(0, 0);
    }
  }

  _pushTrailPoint(pos) {
    const maxPts = 42;
    if (this._trailCount < maxPts) {
      const idx = this._trailCount * 3;
      this._trailPositions[idx] = pos.x;
      this._trailPositions[idx + 1] = pos.y;
      this._trailPositions[idx + 2] = pos.z;
      this._trailCount += 1;
    } else {
      this._trailPositions.copyWithin(0, 3);
      const idx = (maxPts - 1) * 3;
      this._trailPositions[idx] = pos.x;
      this._trailPositions[idx + 1] = pos.y;
      this._trailPositions[idx + 2] = pos.z;
    }
    if (this.trailLine) {
      this.trailLine.geometry.attributes.position.needsUpdate = true;
      this.trailLine.geometry.setDrawRange(0, this._trailCount);
    }
  }

  _syncVisuals() {
    if (this.visualGroup) {
      this.visualGroup.position.copy(this.renderPosition);
      this.visualGroup.rotation.copy(this._renderRot);
    }
    if (this.shadow) {
      const h = Math.max(0, this.renderPosition.y - PITCH.SURFACE_Y);
      const s = THREE.MathUtils.clamp(1.0 + h * 0.085, 0.72, 2.25);
      this.shadow.position.set(
        this.renderPosition.x,
        PITCH.SURFACE_Y + 0.015,
        this.renderPosition.z
      );
      this.shadow.scale.set(s, 1, s);
      this.shadow.material.opacity = THREE.MathUtils.clamp(0.56 - h * 0.045, 0.08, 0.56);
    }
  }

  /**
   * Advances physics with a controlled fixed-timestep accumulator (120 Hz)
   * and interpolates visual state so gameplay feels identical across 60/120/144Hz
   * desktop monitors, mobile displays, and slower devices.
   */
  update(frameDt) {
    if (!this.active) return;

    const clampedDt = Math.min(Math.max(frameDt, 0), BALL.MAX_FRAME_DT);
    this._accumulator += clampedDt;

    const stepDt = BALL.FIXED_DT;
    let steps = 0;

    while (this._accumulator >= stepDt && steps < BALL.MAX_SUB_STEPS) {
      this._stepPhysics(stepDt);
      this._accumulator -= stepDt;
      steps += 1;
      if (!this.active) break;
    }

    // Clamp excess accumulator if device hit an extreme stall
    if (steps >= BALL.MAX_SUB_STEPS) {
      this._accumulator = 0;
    }

    // Smooth visual interpolation between previous and current physics ticks
    const alpha = THREE.MathUtils.clamp(this._accumulator / stepDt, 0, 1);
    this.renderPosition.lerpVectors(this.prevPosition, this.position, alpha);
    this._renderRot.set(
      THREE.MathUtils.lerp(this._prevRot.x, this._rot.x, alpha),
      THREE.MathUtils.lerp(this._prevRot.y, this._rot.y, alpha),
      THREE.MathUtils.lerp(this._prevRot.z, this._rot.z, alpha),
      'YXZ'
    );

    this._pushTrailPoint(this.renderPosition);
    this._syncVisuals();
  }

  _stepPhysics(dt) {
    this.prevPosition.copy(this.position);
    this._prevRot.copy(this._rot);
    this.flightTime += dt;

    // Aerodynamic drag + mid-air seam/swing (before bounce) + gravity
    const drag = Math.max(0, 1 - BALL.AIR_DRAG * dt);
    this.velocity.x *= drag;
    this.velocity.z *= drag;
    if (!this.hasBounced && !this.isHit) {
      this.velocity.x += this.swing * dt;
    }
    this.velocity.y += BALL.GRAVITY * dt;

    this.position.addScaledVector(this.velocity, dt);

    // Authentic seam rotation (backspin/topspin pitch tumble + lateral spin roll)
    const speed = this.velocity.length();
    this._rot.x += speed * dt * 1.45;
    this._rot.z += this.spin * dt * 1.85;

    if (this.isHit) {
      this.maxHeightAfterHit = Math.max(this.maxHeightAfterHit, this.position.y);
    }

    // 1. Ground & pitch collision with bounce restitution & surface friction
    this._resolveGroundCollision(dt);

    // 2. Continuous swept stump collision check (prevents tunneling at 145 km/h)
    if (!this.isHit && !this.stumpsHit && this._checkSweptStumpHit(this.prevPosition, this.position)) {
      this.stumpsHit = true;
      const impactVel = this.velocity.clone();
      // Subtle timber deflection off the stumps
      this.velocity.x *= -0.28;
      this.velocity.x += (Math.random() - 0.5) * 2.2;
      this.velocity.y = Math.max(1.2, Math.abs(this.velocity.y) * 0.45);
      this.velocity.z *= 0.28;
      if (this.trailLine) {
        this.trailLine.material.color.setHex(0xef4444);
        this.trailLine.material.opacity = 0.85;
      }
      if (this.onStumpHit) {
        this.onStumpHit(this.position.clone(), impactVel);
      }
    }

    // 3. Boundary rope crossing detection (distinguishes clean SIX vs bounced FOUR)
    if (this.isHit && !this.boundaryReported) {
      const dist = this.getRadialDistance();
      if (dist >= PITCH.OUTFIELD_RADIUS) {
        this.boundaryReported = true;
        const isSix = !this.bouncedAfterHit;
        if (this.onBoundary) {
          this.onBoundary({
            runs: isSix ? 6 : 4,
            isSix,
            distance: dist,
            position: this.position.clone(),
          });
        }
      }
    }
  }

  _resolveGroundCollision(dt) {
    const onPitch = Math.abs(this.position.x) <= 1.75 && Math.abs(this.position.z) <= 12.2;
    const floorY = (onPitch ? PITCH.SURFACE_Y : 0) + BALL.RADIUS;

    if (this.position.y > floorY) return;

    this.position.y = floorY;
    const prevVy = Math.abs(this.velocity.y);

    if (prevVy > 0.72) {
      const baseRest = onPitch ? BALL.PITCH_RESTITUTION : BALL.GRASS_RESTITUTION;
      const effRest =
        !this.isHit && !this.hasBounced && onPitch
          ? THREE.MathUtils.clamp(baseRest * this.bounceBoost, 0.44, 0.76)
          : baseRest;
      this.velocity.y = prevVy * effRest;
      this.lastBouncePos.copy(this.position);
      this.lastImpactSpeed = prevVy;

      if (!this.isHit && !this.hasBounced) {
        this.hasBounced = true;
        // Apply seam movement or spin turn upon gripping the pitch clay
        this.velocity.x += this.spin;
        const zRetain = onPitch ? THREE.MathUtils.clamp(0.95 * this.skidFactor, 0.84, 1.03) : 0.84;
        this.velocity.z *= zRetain;
        if (this.onBounce) this.onBounce(this.lastBouncePos.clone(), prevVy, 'pitch');
      } else {
        if (this.isHit) this.bouncedAfterHit = true;
        const fric = onPitch ? BALL.PITCH_FRICTION : BALL.GRASS_FRICTION;
        this.velocity.x *= fric;
        this.velocity.z *= fric;
        if (this.onBounce) this.onBounce(this.lastBouncePos.clone(), prevVy, onPitch ? 'pitch' : 'grass');
      }
    } else {
      // Rolling turf resistance
      this.velocity.y = 0;
      const rollDamp = Math.pow(onPitch ? 0.56 : 0.36, dt);
      this.velocity.x *= rollDamp;
      this.velocity.z *= rollDamp;
      if (this.isHit) this.bouncedAfterHit = true;
    }
  }

  /**
   * Swept segment test against the 3 striker stumps so even 145 km/h yorkers
   * never skip across the wicket plane between frames.
   */
  _checkSweptStumpHit(prevPos, currPos) {
    _segDir.subVectors(currPos, prevPos);
    const segLenSq = _segDir.lengthSq();
    _stumpCenter.set(0, PITCH.SURFACE_Y + PITCH.STUMP_HEIGHT * 0.5, PITCH.STRIKER_Z);

    let t = 0;
    if (segLenSq > 1e-6) {
      t = THREE.MathUtils.clamp(
        _toBall.subVectors(_stumpCenter, prevPos).dot(_segDir) / segLenSq,
        0,
        1
      );
    }
    _closest.copy(prevPos).addScaledVector(_segDir, t);

    const zHit = Math.abs(_closest.z - PITCH.STRIKER_Z) <= BALL.RADIUS + 0.065;
    const xHit = Math.abs(_closest.x) <= BALL.STUMP_HALF_WIDTH + BALL.RADIUS;
    const yHit =
      _closest.y >= PITCH.SURFACE_Y - 0.02 &&
      _closest.y <= PITCH.SURFACE_Y + PITCH.STUMP_HEIGHT + BALL.RADIUS + 0.03;

    return zHit && xHit && yHit;
  }

  /**
   * Backward-compatible stump check helper.
   */
  checkStrikerStumpHit() {
    if (this.isHit) return false;
    return this.stumpsHit || this._checkSweptStumpHit(this.prevPosition, this.position);
  }

  /**
   * Checks proximity between the ball and the bat sweet-spot sphere for
   * physical 3D collision feedback.
   */
  checkBatCollision(sweetSpotWorldPos, hitRadius = 0.65) {
    if (this.isHit || !sweetSpotWorldPos) return { collided: false, distance: Infinity };
    const dist = this.position.distanceTo(sweetSpotWorldPos);
    return {
      collided: dist <= hitRadius + BALL.RADIUS,
      distance: dist,
    };
  }

  getRadialDistance() {
    return Math.hypot(this.position.x, this.position.z);
  }

  getSpeedKmh() {
    return Math.round((this.velocity.length() / BALL.SPEED_SCALE) * 3.6);
  }

  hasExceededFlightTime() {
    return this.flightTime >= BALL.MAX_FLIGHT_TIME;
  }

  dispose() {
    for (const d of this._disposables) {
      if (d && typeof d.dispose === 'function') d.dispose();
    }
  }
}
