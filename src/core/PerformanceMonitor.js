/**
 * Lightweight rolling performance monitor tracking FPS, frame time,
 * draw calls, triangles, and suggesting adaptive quality adjustments.
 */
export class PerformanceMonitor {
  constructor(eventBus, { isSoftwareGl = false } = {}) {
    this.eventBus = eventBus;
    this.isSoftwareGl = isSoftwareGl;
    this.enabled = false;
    this.frames = 0;
    this.elapsed = 0;
    this.fps = 60;
    this.frameMs = 16.6;
    this.drawCalls = 0;
    this.triangles = 0;
    this.lowFpsStreak = 0;
    this.lastDowngradeTime = 0;
    this.lastEmit = 0;
  }

  resetStreak() {
    this.lowFpsStreak = 0;
  }

  setVisible(visible) {
    this.enabled = Boolean(visible);
    this.eventBus.emit('perf:visibility', { visible: this.enabled });
  }

  sample(deltaSeconds, rendererInfo) {
    const dt = Math.min(Math.max(deltaSeconds, 0.0001), 0.25);
    this.frames += 1;
    this.elapsed += dt;

    if (this.elapsed < 0.45) return;

    this.fps = Math.round(this.frames / this.elapsed);
    this.frameMs = Number(((this.elapsed / this.frames) * 1000).toFixed(1));
    this.drawCalls = rendererInfo && rendererInfo.render ? rendererInfo.render.calls : 0;
    this.triangles = rendererInfo && rendererInfo.render ? rendererInfo.render.triangles : 0;

    this.frames = 0;
    this.elapsed = 0;

    const now = performance.now();
    if (!this.isSoftwareGl) {
      if (this.fps < 34) {
        this.lowFpsStreak += 1;
        if (this.lowFpsStreak >= 4 && now - this.lastDowngradeTime > 4500) {
          this.lowFpsStreak = 0;
          this.lastDowngradeTime = now;
          this.eventBus.emit('perf:suggest-lower-quality', { fps: this.fps });
        }
      } else {
        this.lowFpsStreak = 0;
      }
    }

    if (this.enabled && now - this.lastEmit >= 400) {
      this.lastEmit = now;
      this.eventBus.emit('perf:update', this.getSnapshot());
    }
  }

  getSnapshot() {
    return {
      fps: this.fps,
      frameMs: this.frameMs,
      drawCalls: this.drawCalls,
      triangles: this.triangles,
    };
  }
}
