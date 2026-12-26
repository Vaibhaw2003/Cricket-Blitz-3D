import { GAME_MODES } from '../core/constants.js';

/**
 * Title overlay layered gently over the live orbiting 3D cricket stadium.
 * Keeps the central pitch and player sightline completely clear.
 */
export class MenuOverlay {
  constructor(parent, { onStart, onModeSelect, stats }) {
    this.onStart = onStart;
    this.onModeSelect = onModeSelect;
    this.selectedMode = 'super';

    this.el = document.createElement('div');
    this.el.className = 'screen-overlay menu-overlay is-hidden';

    const modeButtons = Object.values(GAME_MODES)
      .map(
        (m) => `
        <button
          type="button"
          class="mode-btn ${m.id === this.selectedMode ? 'is-active' : ''}"
          data-mode="${m.id}"
        >
          <span class="mode-name">${m.label}</span>
          <span class="mode-meta">${m.description}</span>
        </button>`
      )
      .join('');

    this.el.innerHTML = `
      <div class="menu-top">
        <div class="brand-lockup">
          <h1 class="hero-title">Cricket Blitz 3D</h1>
          <p class="hero-subtitle">Step onto the pitch · Time your swing · Clear the rope</p>
        </div>
      </div>

      <div class="menu-bottom-dock">
        <div class="menu-modes" role="group" aria-label="Match format">
          ${modeButtons}
        </div>
        <div class="menu-action-row">
          <div class="menu-record" data-role="record">
            ${this._formatRecord(stats)}
          </div>
          <button type="button" class="btn-primary-play" data-action="play">
            Play Match
          </button>
        </div>
      </div>
    `;

    this.recordEl = this.el.querySelector('[data-role="record"]');
    this.modeButtons = [...this.el.querySelectorAll('.mode-btn')];

    this.modeButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selectedMode = btn.dataset.mode;
        this.modeButtons.forEach((b) =>
          b.classList.toggle('is-active', b.dataset.mode === this.selectedMode)
        );
        if (this.onModeSelect) this.onModeSelect(this.selectedMode);
      });
    });

    this.el.querySelector('[data-action="play"]').addEventListener('click', () => {
      if (this.onStart) this.onStart(this.selectedMode);
    });

    parent.appendChild(this.el);
  }

  _formatRecord(stats) {
    if (!stats || !stats.matchesPlayed) {
      return `<span>Ready to bat</span>`;
    }
    return `<span>Best ${stats.bestScore}</span><span class="sep" aria-hidden="true">·</span><span>${stats.totalSixes} sixes</span><span class="sep" aria-hidden="true">·</span><span>Top ${stats.bestShotKmh || 0} km/h</span>`;
  }

  updateStats(stats) {
    if (this.recordEl) {
      this.recordEl.innerHTML = this._formatRecord(stats);
    }
  }

  show() {
    this.el.classList.remove('is-hidden');
  }

  hide() {
    this.el.classList.add('is-hidden');
  }
}
