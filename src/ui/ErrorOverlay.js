/**
 * Graceful WebGL / runtime fallback screen rendered if 3D context initialization fails.
 */
export class ErrorOverlay {
  constructor(parent, { onRetry }) {
    this.el = document.createElement('div');
    this.el.className = 'screen-overlay modal-overlay is-hidden';

    this.el.innerHTML = `
      <div class="modal-card">
        <div class="modal-kicker is-warn">Display Interrupted</div>
        <h2 class="modal-title-sm">Unable to run 3D stadium</h2>
        <p class="modal-subtitle" data-role="message">WebGL graphics context is unavailable on this device.</p>
        <div class="modal-actions">
          <button type="button" class="btn-primary-play" data-action="retry">Reload Stadium</button>
        </div>
      </div>
    `;

    this.msgEl = this.el.querySelector('[data-role="message"]');
    this.el.querySelector('[data-action="retry"]').addEventListener('click', () => {
      if (onRetry) onRetry();
    });

    parent.appendChild(this.el);
  }

  show(message) {
    if (message && this.msgEl) {
      this.msgEl.textContent = message;
    }
    this.el.classList.remove('is-hidden');
  }

  hide() {
    this.el.classList.add('is-hidden');
  }
}
