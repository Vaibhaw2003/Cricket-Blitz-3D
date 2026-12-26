import { QUALITY_PRESETS } from '../core/constants.js';

/**
 * Pause overlay providing Resume, Restart, Return to Menu, Controls Reference,
 * and Graphics Quality switcher.
 */
export class PauseOverlay {
  constructor(parent, { onResume, onRestart, onMenu, onQualityChange }) {
    this.el = document.createElement('div');
    this.el.className = 'screen-overlay modal-overlay is-hidden';

    const qualityBtns = Object.values(QUALITY_PRESETS)
      .map(
        (q) =>
          `<button type="button" class="seg-btn" data-quality="${q.id}">${q.label}</button>`
      )
      .join('');

    this.el.innerHTML = `
      <div class="modal-card modal-pause">
        <div class="modal-kicker">Match Paused</div>
        <h2 class="modal-title-sm">Cricket Blitz 3D</h2>

        <div class="pause-section">
          <div class="pause-label-row">
            <span class="pause-label">Graphics Quality</span>
            <span class="pause-quality-meta mono" data-role="quality-meta">Auto</span>
          </div>
          <div class="seg-row" role="group" aria-label="Graphics quality">
            ${qualityBtns}
          </div>
        </div>

        <div class="pause-section controls-ref">
          <div class="pause-label">Controls</div>
          <div class="ref-line"><span>Swing / Hit</span><span class="mono">Space / Click / Tap</span></div>
          <div class="ref-line"><span>Direction</span><span class="mono">A·W·D / Arrows / Swipe</span></div>
          <div class="ref-line"><span>Loft / Six Shot</span><span class="mono">L / Shift / Swipe Up</span></div>
          <div class="ref-line"><span>Hold-to-Power</span><span class="mono">Hold Toggle + Hit</span></div>
          <div class="ref-line"><span>Camera / Sound / FPS</span><span class="mono">C / M / F</span></div>
        </div>

        <div class="modal-actions modal-actions-stack">
          <button type="button" class="btn-primary-play" data-action="resume">Resume Match</button>
          <div class="modal-actions-row">
            <button type="button" class="btn-secondary" data-action="restart">Restart</button>
            <button type="button" class="btn-secondary" data-action="menu">Main Menu</button>
          </div>
        </div>
      </div>
    `;

    this.qualityBtns = [...this.el.querySelectorAll('[data-quality]')];
    this.qualityMetaEl = this.el.querySelector('[data-role="quality-meta"]');
    this.qualityBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const q = btn.dataset.quality;
        this.setQuality(q);
        if (onQualityChange) onQualityChange(q);
      });
    });

    this.el.querySelector('[data-action="resume"]').addEventListener('click', onResume);
    this.el.querySelector('[data-action="restart"]').addEventListener('click', onRestart);
    this.el.querySelector('[data-action="menu"]').addEventListener('click', onMenu);

    parent.appendChild(this.el);
  }

  setQuality(qualityId, resolvedTier = null) {
    this.qualityBtns.forEach((btn) =>
      btn.classList.toggle('is-active', btn.dataset.quality === qualityId)
    );
    if (this.qualityMetaEl) {
      const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '');
      if (qualityId === 'auto' && resolvedTier) {
        this.qualityMetaEl.textContent = `Auto · ${cap(resolvedTier)}`;
      } else {
        this.qualityMetaEl.textContent = cap(qualityId);
      }
    }
  }

  show() {
    this.el.classList.remove('is-hidden');
  }

  hide() {
    this.el.classList.add('is-hidden');
  }
}
