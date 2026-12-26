/**
 * LoadingScreen component showing genuine asset/scene boot progress
 * over a deep stadium-night backdrop before fading cleanly to the live 3D arena.
 */
export class LoadingScreen {
  constructor(parent) {
    this.el = document.createElement('div');
    this.el.className = 'screen-overlay loading-screen';
    this.el.setAttribute('role', 'status');
    this.el.setAttribute('aria-live', 'polite');

    this.el.innerHTML = `
      <div class="loading-card">
        <div class="loading-seam" aria-hidden="true">
          <svg viewBox="0 0 64 64" width="54" height="54" fill="none">
            <circle cx="32" cy="32" r="26" fill="#9E1B24" stroke="#F8FAFC" stroke-width="2.5" />
            <path d="M10 38 C24 22, 40 22, 54 38" stroke="#FFFBEB" stroke-width="2.5" stroke-dasharray="4 3" />
            <path d="M12 44 C26 28, 38 28, 52 44" stroke="#FFFBEB" stroke-width="2" stroke-dasharray="4 3" />
          </svg>
        </div>
        <h1 class="loading-title">Cricket Blitz 3D</h1>
        <p class="loading-stage" data-role="stage">Preparing stadium viewport...</p>
        <div class="loading-track">
          <div class="loading-bar" data-role="bar"></div>
        </div>
      </div>
    `;

    this.stageEl = this.el.querySelector('[data-role="stage"]');
    this.barEl = this.el.querySelector('[data-role="bar"]');
    parent.appendChild(this.el);
  }

  setProgress(percent, label) {
    const pct = Math.max(0, Math.min(100, Math.round(percent)));
    if (this.barEl) this.barEl.style.width = `${pct}%`;
    if (this.stageEl && label) this.stageEl.textContent = label;
  }

  hide() {
    this.el.classList.add('is-hidden');
    window.setTimeout(() => {
      if (this.el && this.el.parentNode) {
        this.el.classList.add('is-removed');
      }
    }, 360);
  }

  show() {
    this.el.classList.remove('is-removed', 'is-hidden');
  }
}
