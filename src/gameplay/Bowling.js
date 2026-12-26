import * as THREE from 'three';
import { BALL, EXTRA_TYPES, PITCH } from '../core/constants.js';

/**
 * Cricket delivery templates covering realistic bowling speeds from 80 to 145 km/h
 * across Fast, Medium, and Slower categories with authentic seam, swing, spin,
 * bounce restitution, skid, and bowler run-up pace synchronization.
 */
const DELIVERY_CATALOG = Object.freeze([
  // FAST (130–145 km/h)
  {
    id: 'fast',
    category: 'fast',
    categoryLabel: 'Fast',
    label: 'Fast Straight',
    kmhMin: 135,
    kmhMax: 145,
    zMin: 3.4,
    zMax: 5.8,
    swing: 0.25,
    spin: 0.0,
    bounceBoost: 1.04,
    skidFactor: 1.02,
    runDuration: 1.12,
    minDiff: 0.2,
    weight: 1.2,
  },
  {
    id: 'outswing',
    category: 'fast',
    categoryLabel: 'Fast',
    label: 'Outswinger',
    kmhMin: 131,
    kmhMax: 141,
    zMin: 4.0,
    zMax: 6.6,
    swing: 2.35,
    spin: 0.25,
    bounceBoost: 1.0,
    skidFactor: 1.0,
    runDuration: 1.14,
    minDiff: 0.25,
    weight: 1.1,
  },
  {
    id: 'inswing',
    category: 'fast',
    categoryLabel: 'Fast',
    label: 'Inswinger',
    kmhMin: 130,
    kmhMax: 140,
    zMin: 4.0,
    zMax: 6.8,
    swing: -2.25,
    spin: -0.25,
    bounceBoost: 1.0,
    skidFactor: 1.0,
    runDuration: 1.14,
    minDiff: 0.25,
    weight: 1.1,
  },
  {
    id: 'yorker',
    category: 'fast',
    categoryLabel: 'Fast',
    label: 'Express Yorker',
    kmhMin: 136,
    kmhMax: 145,
    zMin: 7.4,
    zMax: 8.4,
    swing: 0.75,
    spin: 0.0,
    bounceBoost: 0.88,
    skidFactor: 1.03,
    runDuration: 1.08,
    minDiff: 0.45,
    weight: 1.0,
  },
  {
    id: 'bouncer',
    category: 'fast',
    categoryLabel: 'Fast',
    label: 'Short Bouncer',
    kmhMin: 132,
    kmhMax: 144,
    zMin: 0.9,
    zMax: 3.1,
    swing: 0.0,
    spin: 0.18,
    bounceBoost: 1.24,
    skidFactor: 0.98,
    runDuration: 1.1,
    minDiff: 0.35,
    weight: 0.95,
  },

  // MEDIUM (105–129 km/h)
  {
    id: 'medium',
    category: 'medium',
    categoryLabel: 'Medium',
    label: 'Seam Up',
    kmhMin: 112,
    kmhMax: 126,
    zMin: 3.8,
    zMax: 6.1,
    swing: 0.7,
    spin: 0.28,
    bounceBoost: 0.98,
    skidFactor: 0.96,
    runDuration: 1.26,
    minDiff: 0.0,
    weight: 1.35,
  },
  {
    id: 'good',
    category: 'medium',
    categoryLabel: 'Medium',
    label: 'Good Length',
    kmhMin: 118,
    kmhMax: 129,
    zMin: 3.9,
    zMax: 5.7,
    swing: 0.95,
    spin: 0.35,
    bounceBoost: 1.0,
    skidFactor: 0.97,
    runDuration: 1.24,
    minDiff: 0.0,
    weight: 1.4,
  },
  {
    id: 'nibbler',
    category: 'medium',
    categoryLabel: 'Medium',
    label: 'Full Seam',
    kmhMin: 108,
    kmhMax: 124,
    zMin: 5.9,
    zMax: 7.2,
    swing: 1.15,
    spin: -0.45,
    bounceBoost: 0.94,
    skidFactor: 0.95,
    runDuration: 1.28,
    minDiff: 0.12,
    weight: 1.0,
  },

  // SLOWER (80–104 km/h)
  {
    id: 'slower',
    category: 'slower',
    categoryLabel: 'Slower',
    label: 'Slower Ball',
    kmhMin: 92,
    kmhMax: 104,
    zMin: 4.1,
    zMax: 6.5,
    swing: 0.35,
    spin: 0.45,
    bounceBoost: 0.92,
    skidFactor: 0.88,
    runDuration: 1.38,
    minDiff: 0.18,
    weight: 1.15,
  },
  {
    id: 'offspin',
    category: 'slower',
    categoryLabel: 'Slower',
    label: 'Off-Cutter',
    kmhMin: 82,
    kmhMax: 96,
    zMin: 3.9,
    zMax: 6.2,
    swing: 0.25,
    spin: -1.65,
    bounceBoost: 0.95,
    skidFactor: 0.86,
    runDuration: 1.42,
    minDiff: 0.28,
    weight: 1.0,
  },
  {
    id: 'legspin',
    category: 'slower',
    categoryLabel: 'Slower',
    label: 'Leg-Spin',
    kmhMin: 80,
    kmhMax: 94,
    zMin: 3.8,
    zMax: 6.1,
    swing: -0.25,
    spin: 1.75,
    bounceBoost: 0.97,
    skidFactor: 0.86,
    runDuration: 1.44,
    minDiff: 0.35,
    weight: 1.0,
  },
]);

const DIFFICULTY_LABELS = ['Warm-Up', 'Club', 'County', 'International', 'Death Overs'];

function classifyLine(x) {
  if (x >= 0.34) return 'Wide Off';
  if (x >= 0.16) return 'Outside Off';
  if (x >= 0.04) return 'Off Stump';
  if (x >= -0.06) return 'Middle';
  if (x >= -0.22) return 'Leg Stump';
  return 'Down Leg';
}

function classifyLength(z) {
  if (z >= 7.3) return 'Yorker';
  if (z >= 5.8) return 'Full';
  if (z >= 3.5) return 'Good Length';
  return 'Short';
}

/**
 * Reusable Cricket Bowling System:
 *  - Plans randomized line and length deliveries across 80–145 km/h
 *  - Fast, Medium, and Slower variations with seam, swing, spin, and bounce feel
 *  - Gradual difficulty progression tied to balls bowled, score pressure, and wickets
 *  - Bowler run-up animation pace synchronization
 *  - Color-coded 3D pitch landing marker
 */
export class Bowling {
  constructor() {
    this.markerGroup = new THREE.Group();
    this.markerGroup.name = 'PitchMarker';
    this._outerMat = null;
    this._innerMat = null;
    this._disposables = [];
    this.currentDelivery = null;
    this._history = [];
    this._lastExtra = EXTRA_TYPES.NONE;
    this._pulse = 0;
    this.difficulty = 0;
  }

  build() {
    const outerGeo = this._track(new THREE.RingGeometry(0.24, 0.34, 28));
    outerGeo.rotateX(-Math.PI / 2);
    this._outerMat = this._track(
      new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
      })
    );
    const outer = new THREE.Mesh(outerGeo, this._outerMat);
    this.markerGroup.add(outer);

    const innerGeo = this._track(new THREE.CircleGeometry(0.11, 20));
    innerGeo.rotateX(-Math.PI / 2);
    this._innerMat = this._track(
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
      })
    );
    const inner = new THREE.Mesh(innerGeo, this._innerMat);
    inner.position.y = 0.002;
    this.markerGroup.add(inner);

    this.markerGroup.position.set(0, PITCH.SURFACE_Y + 0.02, 4.5);
    this.markerGroup.visible = false;
    return this.markerGroup;
  }

  _track(x) {
    this._disposables.push(x);
    return x;
  }

  /**
   * Computes smooth 0..1 difficulty ramp as the innings progresses.
   */
  computeDifficulty(ballNumber = 0, runs = 0, wickets = 0) {
    const overFactor = Math.min(1, ballNumber / 18); // Peaks around 3 overs
    const runPressure = Math.min(0.28, runs / 160);
    const wicketEase = Math.min(0.08, wickets * 0.015);
    this.difficulty = THREE.MathUtils.clamp(overFactor * 0.86 + runPressure - wicketEase, 0, 1);
    return this.difficulty;
  }

  getDifficultyLevel() {
    return Math.min(5, 1 + Math.floor(this.difficulty * 4.99));
  }

  getDifficultyLabel() {
    return DIFFICULTY_LABELS[this.getDifficultyLevel() - 1];
  }

  _pickTemplate(diff, ballNumber) {
    // Opening delivery is always a crisp playable Medium Good Length ball
    if (ballNumber === 0) {
      return DELIVERY_CATALOG.find((d) => d.id === 'good') || DELIVERY_CATALOG[5];
    }

    const recentLast = this._history[this._history.length - 1];
    const recentPrev = this._history[this._history.length - 2];

    const pool = DELIVERY_CATALOG.filter((d) => d.minDiff <= diff + 0.08);
    const weighted = [];
    for (const d of pool) {
      let w = d.weight;
      // Avoid bowling identical delivery 3 times in a row
      if (d.id === recentLast && d.id === recentPrev) w *= 0.1;
      else if (d.id === recentLast) w *= 0.45;
      // Encourage pace variation (contrast Fast vs Slower at higher difficulty)
      if (diff > 0.35 && recentLast) {
        const lastObj = DELIVERY_CATALOG.find((x) => x.id === recentLast);
        if (lastObj && lastObj.category !== d.category) w *= 1.25;
      }
      weighted.push({ item: d, weight: w });
    }

    const total = weighted.reduce((acc, e) => acc + e.weight, 0);
    let r = Math.random() * total;
    for (const e of weighted) {
      r -= e.weight;
      if (r <= 0) return e.item;
    }
    return pool[pool.length - 1];
  }

  planNextDelivery(ballNumber = 0, runs = 0, wickets = 0) {
    const diff = this.computeDifficulty(ballNumber, runs, wickets);
    const template = this._pickTemplate(diff, ballNumber);

    this._history.push(template.id);
    if (this._history.length > 6) this._history.shift();

    // Scale speed upward gradually within template range, strictly clamped 80–145 km/h
    const baseT = Math.random() * 0.65 + diff * 0.35;
    const rawKmh = THREE.MathUtils.lerp(template.kmhMin, template.kmhMax, baseT);
    const speedKmh = Math.round(
      THREE.MathUtils.clamp(rawKmh, BALL.MIN_BOWL_KMH, BALL.MAX_BOWL_KMH)
    );

    // Determine occasional realistic extras (never on ball 0 or back-to-back extras)
    let extra = EXTRA_TYPES.NONE;
    if (ballNumber >= 1 && this._lastExtra === EXTRA_TYPES.NONE) {
      const roll = Math.random();
      if (roll < 0.11) extra = EXTRA_TYPES.WIDE;
      else if (roll < 0.19) extra = EXTRA_TYPES.NO_BALL;
    }
    this._lastExtra = extra;

    // Randomized line tightens & varies more aggressively as difficulty ramps
    const lineSpread = THREE.MathUtils.lerp(0.18, 0.44, diff);
    const lineBias = template.id === 'yorker' ? 0 : THREE.MathUtils.randFloat(-0.08, 0.12);
    let lineX;
    if (extra === EXTRA_TYPES.WIDE) {
      // Clearly outside the tramlines so wide reads unmistakably
      lineX = Math.random() > 0.35
        ? THREE.MathUtils.randFloat(0.68, 0.84)
        : THREE.MathUtils.randFloat(-0.78, -0.62);
    } else {
      lineX = THREE.MathUtils.clamp(
        THREE.MathUtils.randFloat(-lineSpread, lineSpread) + lineBias,
        -0.46,
        0.52
      );
    }

    // Randomized length inside the delivery template's tactical corridor
    const lengthZ = THREE.MathUtils.randFloat(template.zMin, template.zMax);

    // Scale lateral movement gently with difficulty
    const moveScale = THREE.MathUtils.lerp(0.65, 1.18, diff);
    const swing =
      extra === EXTRA_TYPES.WIDE
        ? 0.25 * Math.sign(lineX)
        : template.swing * moveScale * (0.85 + Math.random() * 0.3);
    const spin =
      extra === EXTRA_TYPES.WIDE
        ? 0
        : template.spin * moveScale * (0.85 + Math.random() * 0.3);

    // Compute physical gravity-based flight duration from release point (~z = -8.66) to bounce
    const releaseZ = PITCH.BOWLER_CREASE_Z + 0.18;
    const distToBounce = Math.max(2.0, lengthZ - releaseZ);
    const flightSpeedMps = (speedKmh / 3.6) * BALL.SPEED_SCALE;
    const timeToBounce = distToBounce / Math.max(10, flightSpeedMps);

    const delivery = {
      type: template.id,
      category: template.category,
      categoryLabel: template.categoryLabel,
      label: extra === EXTRA_TYPES.WIDE ? 'Wide Ball' : extra === EXTRA_TYPES.NO_BALL ? `${template.label} (NB)` : template.label,
      extra,
      isWide: extra === EXTRA_TYPES.WIDE,
      isNoBall: extra === EXTRA_TYPES.NO_BALL,
      lineLabel: extra === EXTRA_TYPES.WIDE ? (lineX > 0 ? 'Wide Off' : 'Wide Leg') : classifyLine(lineX),
      lengthLabel: classifyLength(lengthZ),
      speedKmh,
      swing,
      spin,
      bounceBoost: template.bounceBoost,
      skidFactor: template.skidFactor,
      runDuration: template.runDuration,
      timeToBounce,
      difficulty: diff,
      difficultyLevel: this.getDifficultyLevel(),
      difficultyLabel: this.getDifficultyLabel(),
      bouncePoint: new THREE.Vector3(lineX, PITCH.SURFACE_Y + BALL.RADIUS, lengthZ),
    };

    // Color-code pitch landing marker by extra / pace category for crisp instant readability
    let markerColor = 0xf59e0b; // Medium — gold/amber
    if (extra === EXTRA_TYPES.WIDE) markerColor = 0x94a3b8; // Wide — cool slate
    else if (extra === EXTRA_TYPES.NO_BALL) markerColor = 0xf43f5e; // No-Ball — bright rose
    else if (template.id === 'yorker') markerColor = 0xef4444; // Yorker — crimson warning
    else if (template.id === 'bouncer') markerColor = 0x38bdf8; // Bouncer — electric sky
    else if (template.category === 'fast') markerColor = 0xf97316; // Fast — vivid orange
    else if (template.category === 'slower') markerColor = 0xa855f7; // Slower / Spin — violet

    if (this._outerMat) {
      this._outerMat.color.setHex(markerColor);
      // Marker stays clearly visible early and subtly tightens as difficulty rises
      this._outerMat.opacity = THREE.MathUtils.lerp(0.92, 0.68, diff);
    }
    this.markerGroup.position.set(lineX, PITCH.SURFACE_Y + 0.02, lengthZ);
    this.markerGroup.visible = true;
    this.currentDelivery = delivery;
    return delivery;
  }

  hideMarker() {
    this.markerGroup.visible = false;
  }

  resetHistory() {
    this._history.length = 0;
    this._lastExtra = EXTRA_TYPES.NONE;
    this.difficulty = 0;
    this.currentDelivery = null;
  }

  update(dt) {
    if (!this.markerGroup.visible) return;
    this._pulse += dt * 4.5;
    const s = 0.92 + Math.sin(this._pulse) * 0.11;
    this.markerGroup.scale.set(s, 1, s);
  }

  dispose() {
    for (const d of this._disposables) {
      if (d && typeof d.dispose === 'function') d.dispose();
    }
  }
}
