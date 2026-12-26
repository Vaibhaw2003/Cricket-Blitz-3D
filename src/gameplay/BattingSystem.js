import * as THREE from 'three';
import { PITCH, SHOT_DIRECTIONS, SHOT_TYPES } from '../core/constants.js';

const SHOT_LABELS = Object.freeze({
  [SHOT_TYPES.STRAIGHT_DRIVE]: 'Straight Drive',
  [SHOT_TYPES.COVER_DRIVE]: 'Cover Drive',
  [SHOT_TYPES.PULL]: 'Pull Shot',
  [SHOT_TYPES.HOOK]: 'Hook Shot',
  [SHOT_TYPES.CUT]: 'Square Cut',
  [SHOT_TYPES.LOFTED]: 'Lofted Shot',
});

/**
 * Responsive Cricket Batting System:
 *  - Evaluates timing: perfect, good, early, late, edge, and missed
 *  - Resolves shot type from ball position (x, y, z), delivery length/height,
 *    input direction, and loft flag: straight drive, cover drive, pull, hook, cut, lofted
 *  - Integrates 3D bat-ball collision proximity, optional hold-to-power charge,
 *    and bowling pace energy transfer (80–145 km/h)
 */
export class BattingSystem {
  constructor() {
    this.idealZ = PITCH.STRIKER_CREASE_Z - 0.55; // Optimal contact ~0.55m in front of popping crease
    this.maxHitWindow = 3.25;                   // Reach window before/after ideal contact
  }

  /**
   * Computes a normalized 0..1 timing progress indicator for the HUD timing bar.
   * Aligns with CSS sweet-spot window regardless of ball speed (80–145 km/h).
   */
  getTimingProgress(ballPos) {
    if (!ballPos) return 0;
    const startZ = PITCH.BOWLER_CREASE_Z;
    const endZ = this.idealZ + 2.2;
    return THREE.MathUtils.clamp((ballPos.z - startZ) / (endZ - startZ), 0, 1);
  }

  /**
   * Selects the authentic cricket shot based on input direction, loft toggle,
   * 3D ball position at contact, and delivery type.
   */
  resolveShotType({ ballPos, direction = SHOT_DIRECTIONS.STRAIGHT, loft = false, delivery = null }) {
    const isBouncer = delivery && delivery.type === 'bouncer';
    const isShort =
      isBouncer ||
      (delivery && delivery.lengthLabel === 'Short') ||
      (ballPos && ballPos.z < 4.2 && ballPos.y >= 0.85);
    const isHigh = isBouncer || (ballPos && ballPos.y >= 1.12);

    if (loft) {
      // Lofted shots still remember direction/base intent for label & arc
      if (isHigh && direction === SHOT_DIRECTIONS.LEFT) {
        return { animType: SHOT_TYPES.HOOK, shotType: SHOT_TYPES.LOFTED, label: 'Lofted Hook' };
      }
      if (isShort && direction === SHOT_DIRECTIONS.RIGHT) {
        return { animType: SHOT_TYPES.CUT, shotType: SHOT_TYPES.LOFTED, label: 'Lofted Cut' };
      }
      if (direction === SHOT_DIRECTIONS.RIGHT) {
        return { animType: SHOT_TYPES.LOFTED, shotType: SHOT_TYPES.LOFTED, label: 'Lofted Cover' };
      }
      if (direction === SHOT_DIRECTIONS.LEFT) {
        return { animType: SHOT_TYPES.LOFTED, shotType: SHOT_TYPES.LOFTED, label: 'Lofted Pull' };
      }
      return { animType: SHOT_TYPES.LOFTED, shotType: SHOT_TYPES.LOFTED, label: 'Lofted Drive' };
    }

    if (isHigh) {
      if (direction === SHOT_DIRECTIONS.LEFT) {
        return { animType: SHOT_TYPES.HOOK, shotType: SHOT_TYPES.HOOK, label: SHOT_LABELS[SHOT_TYPES.HOOK] };
      }
      if (direction === SHOT_DIRECTIONS.RIGHT) {
        return { animType: SHOT_TYPES.CUT, shotType: SHOT_TYPES.CUT, label: SHOT_LABELS[SHOT_TYPES.CUT] };
      }
      return { animType: SHOT_TYPES.PULL, shotType: SHOT_TYPES.PULL, label: SHOT_LABELS[SHOT_TYPES.PULL] };
    }

    if (isShort) {
      if (direction === SHOT_DIRECTIONS.RIGHT) {
        return { animType: SHOT_TYPES.CUT, shotType: SHOT_TYPES.CUT, label: SHOT_LABELS[SHOT_TYPES.CUT] };
      }
      return { animType: SHOT_TYPES.PULL, shotType: SHOT_TYPES.PULL, label: SHOT_LABELS[SHOT_TYPES.PULL] };
    }

    if (direction === SHOT_DIRECTIONS.RIGHT) {
      return {
        animType: SHOT_TYPES.COVER_DRIVE,
        shotType: SHOT_TYPES.COVER_DRIVE,
        label: SHOT_LABELS[SHOT_TYPES.COVER_DRIVE],
      };
    }

    if (direction === SHOT_DIRECTIONS.LEFT) {
      return {
        animType: SHOT_TYPES.PULL,
        shotType: SHOT_TYPES.PULL,
        label: SHOT_LABELS[SHOT_TYPES.PULL],
      };
    }

    return {
      animType: SHOT_TYPES.STRAIGHT_DRIVE,
      shotType: SHOT_TYPES.STRAIGHT_DRIVE,
      label: SHOT_LABELS[SHOT_TYPES.STRAIGHT_DRIVE],
    };
  }

  /**
   * Attempts a bat swing against the incoming ball position.
   * Returns complete collision & physics payload:
   *   { hit, quality, label, shotType, shotLabel, animType, exitVelocity, exitSpeedKmh,
   *     powerRatio, isLoft, timingDelta, collisionOffset }
   */
  evaluateSwing(
    ballPos,
    direction = SHOT_DIRECTIONS.STRAIGHT,
    loft = false,
    delivery = null,
    batDistance = null,
    powerCharge = 0
  ) {
    if (!ballPos) {
      return { hit: false, quality: 'miss', label: 'MISS', shotType: SHOT_TYPES.STRAIGHT_DRIVE };
    }

    const deltaZ = ballPos.z - this.idealZ; // Negative = early, Positive = late
    const absDelta = Math.abs(deltaZ);
    const charge = THREE.MathUtils.clamp(powerCharge, 0, 1);

    const shotInfo = this.resolveShotType({ ballPos, direction, loft, delivery });

    // Vertical / depth reach check
    if (absDelta > this.maxHitWindow || ballPos.y > 2.55) {
      return {
        hit: false,
        quality: deltaZ < 0 ? 'early_miss' : 'late_miss',
        label: deltaZ < 0 ? 'TOO EARLY' : 'TOO LATE',
        shotType: shotInfo.shotType,
        shotLabel: shotInfo.label,
        animType: shotInfo.animType,
        timingDelta: deltaZ,
      };
    }

    // Lateral reach penalty for wildly wide deliveries if player aims completely opposite side
    const oppositeWide =
      (ballPos.x > 0.42 && direction === SHOT_DIRECTIONS.LEFT) ||
      (ballPos.x < -0.38 && direction === SHOT_DIRECTIONS.RIGHT);

    const speedKmh = delivery && delivery.speedKmh ? delivery.speedKmh : 120;
    const isYorker = delivery && delivery.type === 'yorker';
    const sweetBonus = batDistance !== null && batDistance < 0.72 ? 0.14 : 0;

    // Slight sweet-spot precision risk when holding max power charge (>0.85)
    const overchargeTighten = charge > 0.85 ? 0.08 : 0;
    const perfectWindow = 0.65 + sweetBonus * 0.4 - overchargeTighten;
    const goodWindow = 1.48 - overchargeTighten * 0.5;
    const earlyLateWindow = 2.42;

    let quality;
    let label;
    let basePower;

    if (oppositeWide && absDelta > 0.9) {
      quality = 'edge';
      label = 'EDGE';
      basePower = 11.0;
    } else if (absDelta <= perfectWindow) {
      quality = 'perfect';
      label = 'PERFECT';
      basePower = loft ? 30.2 : 27.8;
    } else if (absDelta <= goodWindow) {
      quality = 'good';
      label = 'GOOD';
      basePower = loft ? 23.8 : 22.2;
    } else if (absDelta <= earlyLateWindow) {
      quality = deltaZ < 0 ? 'early' : 'late';
      label = deltaZ < 0 ? 'EARLY' : 'LATE';
      basePower = loft ? 16.0 : 14.8;
    } else {
      quality = 'edge';
      label = 'EDGE';
      basePower = 10.6;
    }

    // Power scaling from hold-to-power (0.94..1.18 when charged, 1.0 on instant tap)
    const chargeMultiplier = charge > 0 ? THREE.MathUtils.lerp(0.96, 1.18, charge) : 1.0;

    // Pace energy transfer: hitting fast 145 km/h cleanly leaves the willow brisker
    const paceFactor = THREE.MathUtils.clamp(0.92 + (speedKmh - 80) * 0.0022, 0.92, 1.08);

    // Shot-type characteristic power modifier
    let shotPowerMod = 1.0;
    if (shotInfo.shotType === SHOT_TYPES.HOOK) shotPowerMod = 1.05;
    else if (shotInfo.shotType === SHOT_TYPES.PULL) shotPowerMod = 1.03;
    else if (shotInfo.shotType === SHOT_TYPES.CUT) shotPowerMod = 0.98;
    else if (shotInfo.shotType === SHOT_TYPES.COVER_DRIVE) shotPowerMod = 1.02;

    let power = basePower * chargeMultiplier * paceFactor * shotPowerMod;

    // Slight penalty trying to loft a deep yorker without perfect timing
    if (isYorker && loft && quality !== 'perfect') {
      power *= 0.87;
    }

    // Characteristic shot yaw angles (-Z = straight down ground; -X = leg side; +X = off side)
    let yawDeg = 0;
    switch (shotInfo.shotType) {
      case SHOT_TYPES.STRAIGHT_DRIVE:
        yawDeg = THREE.MathUtils.randFloat(-10, 10);
        break;
      case SHOT_TYPES.COVER_DRIVE:
        yawDeg = THREE.MathUtils.randFloat(24, 48);
        break;
      case SHOT_TYPES.CUT:
        yawDeg = THREE.MathUtils.randFloat(54, 76); // Backward/square off side
        break;
      case SHOT_TYPES.PULL:
        yawDeg = THREE.MathUtils.randFloat(-48, -24); // Mid-wicket / square leg
        break;
      case SHOT_TYPES.HOOK:
        yawDeg = THREE.MathUtils.randFloat(-74, -46); // Fine leg / deep square leg
        break;
      case SHOT_TYPES.LOFTED:
      default:
        if (direction === SHOT_DIRECTIONS.LEFT) yawDeg = THREE.MathUtils.randFloat(-44, -20);
        else if (direction === SHOT_DIRECTIONS.RIGHT) yawDeg = THREE.MathUtils.randFloat(20, 44);
        else yawDeg = THREE.MathUtils.randFloat(-12, 12);
        break;
    }

    // Ball line gently nudges shot angle
    yawDeg += THREE.MathUtils.clamp(ballPos.x * 16, -9, 9);

    // Early timing whips squarer toward leg side; late timing opens face toward off side
    if (quality === 'early') yawDeg -= 12;
    else if (quality === 'late') yawDeg += 12;
    else yawDeg += THREE.MathUtils.clamp(deltaZ * 6.0, -10, 10);

    if (quality === 'edge') {
      yawDeg += (Math.random() > 0.5 ? 1 : -1) * 34;
    }

    const yawRad = THREE.MathUtils.degToRad(yawDeg);

    // Characteristic shot launch elevation angle
    let pitchDeg;
    if (quality === 'perfect') {
      if (loft) pitchDeg = THREE.MathUtils.randFloat(26, 35);
      else if (shotInfo.shotType === SHOT_TYPES.HOOK) pitchDeg = THREE.MathUtils.randFloat(16, 26);
      else if (shotInfo.shotType === SHOT_TYPES.PULL) pitchDeg = THREE.MathUtils.randFloat(9, 17);
      else if (shotInfo.shotType === SHOT_TYPES.CUT) pitchDeg = THREE.MathUtils.randFloat(5, 11);
      else pitchDeg = THREE.MathUtils.randFloat(3, 8);
    } else if (quality === 'good') {
      pitchDeg = loft ? THREE.MathUtils.randFloat(22, 31) : THREE.MathUtils.randFloat(4, 13);
    } else if (quality === 'edge') {
      pitchDeg = THREE.MathUtils.randFloat(34, 48); // Skyed catchable edge
    } else {
      pitchDeg = loft ? THREE.MathUtils.randFloat(19, 30) : THREE.MathUtils.randFloat(3, 12);
    }

    // Playing a slower ball too early chips it up into the air
    if (speedKmh <= 102 && deltaZ < -0.9 && !loft) {
      pitchDeg += 9;
    }

    const pitchRad = THREE.MathUtils.degToRad(pitchDeg);
    const horiz = Math.cos(pitchRad) * power;
    const vx = Math.sin(yawRad) * horiz;
    const vz = -Math.cos(yawRad) * horiz; // Outfield is -Z
    const vy = Math.sin(pitchRad) * power;

    const exitVelocity = new THREE.Vector3(vx, vy, vz);
    const exitSpeedKmh = Math.round(power * 4.95);

    return {
      hit: true,
      quality,
      label,
      shotType: shotInfo.shotType,
      shotLabel: shotInfo.label,
      animType: shotInfo.animType,
      exitVelocity,
      exitSpeedKmh,
      powerRatio: THREE.MathUtils.clamp((power - 10) / 24, 0, 1),
      isLoft: loft,
      timingDelta: deltaZ,
      collisionOffset: batDistance,
    };
  }
}
