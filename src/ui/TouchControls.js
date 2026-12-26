import { SHOT_DIRECTIONS } from '../core/constants.js';

/**
 * Virtual responsive touch/tablet batting dock:
 *   - Leg / Straight / Off aim buttons
 *   - Loft toggle + optional Hold-to-Power shot charge toggle with live fill bar
 *   - Large low-latency Hit button (fires on pointerdown unless Hold-to-Power is active)
 * Canvas swipe/tap, mouse, and keyboard input live centrally in InputManager.
 */
export class TouchControls {
  constructor(parent, { onAim, onLoftToggle, onSwing }) {
    this.onAim = onAim;
    this.onLoftToggle = onLoftToggle;
    this.onSwing = onSwing;

    this.holdMode = false;
    this._charging = false;
    this._chargeStart = 0;
    this._chargeVal = 0;
    this._chargeRaf = 0;

    this.el = document.createElement('div');
    this.el.className = 'controls-dock is-hidden';

    this.el.innerHTML = `
      <div class="controls-aim-group" role="group" aria-label="Shot direction">
        <button type="button" class="ctrl-btn" data-dir="${SHOT_DIRECTIONS.LEFT}">Leg</button>
        <button type="button" class="ctrl-btn is-active" data-dir="${SHOT_DIRECTIONS.STRAIGHT}">Straight</button>
        <button type="button" class="ctrl-btn" data-dir="${SHOT_DIRECTIONS.RIGHT}">Off</button>
      </div>
      <div class="controls-mods">
        <button type="button" class="ctrl-btn ctrl-loft" data-action="loft" aria-pressed="false">
          Loft
        </button>
        <button type="button" class="ctrl-btn ctrl-hold" data-action="hold" aria-pressed="false" title="Toggle hold-to-power shot charging">
          Hold
        </button>
      </div>
      <button type="button" class="ctrl-swing" data-action="swing" aria-label="Hit ball">
        <span class="ctrl-swing-fill" data-role="power-fill"></span>
        <span class="ctrl-swing-label" data-role="swing-label">Hit</span>
      </button>
    `;

    this.aimBtns = [...this.el.querySelectorAll('[data-dir]')];
    this.loftBtn = this.el.querySelector('[data-action="loft"]');
    this.holdBtn = this.el.querySelector('[data-action="hold"]');
    this.swingBtn = this.el.querySelector('[data-action="swing"]');
    this.swingLabel = this.el.querySelector('[data-role="swing-label"]');
    this.powerFill = this.el.querySelector('[data-role="power-fill"]');
    this._loftOn = false;

    this.aimBtns.forEach((btn) => {
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        if (this.onAim) this.onAim(btn.dataset.dir);
      });
    });

    this.loftBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (this.onLoftToggle) this.onLoftToggle();
    });

    this.holdBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.holdMode = !this.holdMode;
      this.holdBtn.classList.toggle('is-active', this.holdMode);
      this.holdBtn.setAttribute('aria-pressed', String(this.holdMode));
      if (!this.holdMode) this._cancelCharge();
      this._refreshSwingLabel();
    });

    // Ultra-low-latency batting button: instant swing on pointerdown unless Hold-to-Power is active
    this.swingBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (this.holdMode) {
        this._startCharge(e.pointerId);
      } else if (this.onSwing) {
        this.onSwing(0);
      }
    });

    this.swingBtn.addEventListener('pointerup', (e) => {
      if (!this._charging) return;
      e.preventDefault();
      const power = this._finishCharge();
      if (this.onSwing) this.onSwing(power);
    });

    this.swingBtn.addEventListener('pointercancel', () => {
      if (this._charging) this._cancelCharge();
    });

    this.swingBtn.addEventListener('pointerleave', () => {
      if (this._charging) {
        const power = this._finishCharge();
        if (this.onSwing) this.onSwing(power);
      }
    });

    this.el.addEventListener('contextmenu', (e) => e.preventDefault());
    parent.appendChild(this.el);
  }

  _startCharge(pointerId) {
    this._cancelCharge();
    this._charging = true;
    this._chargeStart = performance.now();
    this._chargeVal = 0.08;
    this.swingBtn.classList.add('is-charging');
    try {
      if (this.swingBtn.setPointerCapture && pointerId !== undefined) {
        this.swingBtn.setPointerCapture(pointerId);
      }
    } catch {
      // Ignore capture errors on unsupported environments
    }

    const tick = () => {
      if (!this._charging) return;
      const elapsed = (performance.now() - this._chargeStart) / 1000;
      this._chargeVal = Math.min(1, 0.08 + elapsed / 0.56);
      if (this.powerFill) {
        this.powerFill.style.transform = `scaleX(${this._chargeVal.toFixed(3)})`;
      }
      this.swingBtn.classList.toggle('is-max-power', this._chargeVal >= 0.85);
      this._chargeRaf = window.requestAnimationFrame(tick);
    };
    this._chargeRaf = window.requestAnimationFrame(tick);
  }

  _finishCharge() {
    const val = this._chargeVal;
    this._cancelCharge();
    return val;
  }

  _cancelCharge() {
    this._charging = false;
    this._chargeVal = 0;
    if (this._chargeRaf) {
      window.cancelAnimationFrame(this._chargeRaf);
      this._chargeRaf = 0;
    }
    this.swingBtn.classList.remove('is-charging', 'is-max-power');
    if (this.powerFill) {
      this.powerFill.style.transform = 'scaleX(0)';
    }
  }

  _refreshSwingLabel() {
    if (!this.swingLabel) return;
    if (this._loftOn) {
      this.swingLabel.textContent = this.holdMode ? 'Hold Loft' : 'Loft Hit';
    } else {
      this.swingLabel.textContent = this.holdMode ? 'Hold Hit' : 'Hit';
    }
  }

  setAim(direction) {
    this.aimBtns.forEach((b) => b.classList.toggle('is-active', b.dataset.dir === direction));
  }

  setLoft(enabled) {
    this._loftOn = Boolean(enabled);
    this.loftBtn.classList.toggle('is-active', this._loftOn);
    this.loftBtn.setAttribute('aria-pressed', String(this._loftOn));
    this._refreshSwingLabel();
  }

  show() {
    this.el.classList.remove('is-hidden');
  }

  hide() {
    this._cancelCharge();
    this.el.classList.add('is-hidden');
  }
}
