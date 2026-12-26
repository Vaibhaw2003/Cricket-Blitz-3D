import { STORAGE_KEYS } from '../core/constants.js';

const DEFAULT_STATS = Object.freeze({
  bestScore: 0,
  bestMode: 'blitz',
  totalRuns: 0,
  totalSixes: 0,
  totalFours: 0,
  matchesPlayed: 0,
  bestShotKmh: 0,
});

const DEFAULT_PREFS = Object.freeze({
  muted: false,
  camera: 'broadcast',
  quality: 'auto',
  showPerf: false,
});

/**
 * Safe localStorage persistence for Cricket Blitz 3D records and settings.
 */
export class StorageService {
  constructor() {
    this.available = this._checkAvailability();
  }

  _checkAvailability() {
    try {
      const testKey = '__cb3d_test__';
      window.localStorage.setItem(testKey, '1');
      window.localStorage.removeItem(testKey);
      return true;
    } catch {
      return false;
    }
  }

  getStats() {
    if (!this.available) return { ...DEFAULT_STATS };
    try {
      const raw = window.localStorage.getItem(STORAGE_KEYS.STATS);
      if (!raw) return { ...DEFAULT_STATS };
      return { ...DEFAULT_STATS, ...JSON.parse(raw) };
    } catch {
      return { ...DEFAULT_STATS };
    }
  }

  recordInnings(summary) {
    const current = this.getStats();
    const updated = {
      bestScore: Math.max(current.bestScore, summary.runs || 0),
      bestMode: (summary.runs || 0) >= current.bestScore ? summary.mode || current.bestMode : current.bestMode,
      totalRuns: current.totalRuns + (summary.runs || 0),
      totalSixes: current.totalSixes + (summary.sixes || 0),
      totalFours: current.totalFours + (summary.fours || 0),
      matchesPlayed: current.matchesPlayed + 1,
      bestShotKmh: Math.max(current.bestShotKmh, Math.round(summary.bestShotKmh || 0)),
    };
    if (this.available) {
      try {
        window.localStorage.setItem(STORAGE_KEYS.STATS, JSON.stringify(updated));
      } catch {
        // Ignore quota failures
      }
    }
    return updated;
  }

  getPrefs() {
    if (!this.available) return { ...DEFAULT_PREFS };
    try {
      const raw = window.localStorage.getItem(STORAGE_KEYS.PREFS);
      if (!raw) return { ...DEFAULT_PREFS };
      const merged = { ...DEFAULT_PREFS, ...JSON.parse(raw) };
      if (merged.quality === 'balanced') merged.quality = 'medium';
      return merged;
    } catch {
      return { ...DEFAULT_PREFS };
    }
  }

  savePrefs(partial) {
    const merged = { ...this.getPrefs(), ...partial };
    if (this.available) {
      try {
        window.localStorage.setItem(STORAGE_KEYS.PREFS, JSON.stringify(merged));
      } catch {
        // Ignore quota failures
      }
    }
    return merged;
  }
}
