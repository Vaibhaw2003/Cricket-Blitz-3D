/**
 * Professional responsive broadcast match HUD:
 *   - Compact top utility bar (Camera, FPS, Sound, Restart, Pause)
 *   - Live delivery readout + static Free Hit badge
 *   - Shot feedback & outcome banner
 *   - Broadcast scoreboard showing Score, Overs, Wickets, Extras, Last Ball, CRR, & Over Ball Strip
 *   - Live ball-by-ball commentary bar positioned cleanly clear of the pitch
 */
export class HUD {
  constructor(parent, { onCameraCycle, onMuteToggle, onPauseToggle, onPerfToggle, onRestart }) {
    this.el = document.createElement('div');
    this.el.className = 'hud-layer is-hidden';

    this.el.innerHTML = `
      <div class="hud-top">
        <div class="hud-brand-tag">Cricket Blitz 3D</div>
        <div class="hud-utilities">
          <div class="perf-readout is-hidden" data-role="perf">60 FPS · 16.6 ms</div>
          <button type="button" class="icon-btn" data-action="camera" title="Switch camera (C)" aria-label="Switch camera">
            <span data-role="cam-label">Broadcast</span>
          </button>
          <button type="button" class="icon-btn" data-action="perf" title="Performance monitor (F)" aria-label="Toggle performance monitor">
            FPS
          </button>
          <button type="button" class="icon-btn" data-action="mute" title="Mute audio (M)" aria-label="Toggle sound">
            <span data-role="mute-label">Sound</span>
          </button>
          <button type="button" class="icon-btn" data-action="restart" title="Restart match" aria-label="Restart match">
            Restart
          </button>
          <button type="button" class="icon-btn" data-action="pause" title="Pause (Esc)" aria-label="Pause match">
            Pause
          </button>
        </div>
      </div>

      <div class="hud-delivery-row">
        <div class="hud-delivery-bar is-hidden" data-role="delivery">
          <span data-role="delivery-name">Good Length</span>
          <span class="sep" aria-hidden="true">·</span>
          <span class="mono" data-role="delivery-speed">128 km/h</span>
        </div>
        <div class="hud-freehit-tag is-hidden" data-role="freehit">FREE HIT</div>
      </div>

      <div class="hud-replay-chip is-hidden" data-role="replay-chip">SLOW-MO REPLAY · Tap or Space to skip</div>

      <div class="hud-score-popup is-hidden" data-role="popup" aria-hidden="true"></div>

      <div class="hud-feedback is-hidden" data-role="feedback"></div>

      <div class="hud-banner is-hidden" data-role="banner">
        <div class="banner-title" data-role="banner-title">SIX!</div>
        <div class="banner-sub" data-role="banner-sub">Massive hit</div>
      </div>

      <div class="hud-timing-wrap is-hidden" data-role="timing-wrap" aria-hidden="true">
        <div class="timing-track">
          <div class="timing-good-zone"></div>
          <div class="timing-perfect-zone"></div>
          <div class="timing-marker" data-role="timing-marker"></div>
        </div>
      </div>

      <div class="hud-scoreboard" data-role="scoreboard">
        <div class="score-main">
          <div class="score-figure">
            <span class="score-runs" data-role="runs">0/0</span>
            <span class="score-wkts" data-role="wkts">0/3 W</span>
          </div>
          <span class="score-overs mono" data-role="overs">0.0 / 1.0</span>
        </div>
        <div class="score-meta">
          <span data-role="need">Need 16 off 6</span>
          <span class="sep" aria-hidden="true">·</span>
          <span class="mono" data-role="crr">CRR 0.00</span>
          <span class="score-extras mono is-hidden" data-role="extras"></span>
        </div>
        <div class="score-last-row">
          <span class="last-ball-pill is-hidden" data-role="last-ball"></span>
          <div class="score-balls" data-role="balls" aria-label="Balls this over"></div>
        </div>
        <div class="score-commentary" data-role="commentary">
          Ready to face the opening delivery.
        </div>
      </div>
    `;

    this.camLabelEl = this.el.querySelector('[data-role="cam-label"]');
    this.muteBtn = this.el.querySelector('[data-action="mute"]');
    this.muteLabelEl = this.el.querySelector('[data-role="mute-label"]');
    this.perfEl = this.el.querySelector('[data-role="perf"]');
    this.deliveryEl = this.el.querySelector('[data-role="delivery"]');
    this.deliveryNameEl = this.el.querySelector('[data-role="delivery-name"]');
    this.deliverySpeedEl = this.el.querySelector('[data-role="delivery-speed"]');
    this.freeHitEl = this.el.querySelector('[data-role="freehit"]');
    this.replayChipEl = this.el.querySelector('[data-role="replay-chip"]');
    this.popupEl = this.el.querySelector('[data-role="popup"]');
    this.feedbackEl = this.el.querySelector('[data-role="feedback"]');
    this.bannerEl = this.el.querySelector('[data-role="banner"]');
    this.bannerTitleEl = this.el.querySelector('[data-role="banner-title"]');
    this.bannerSubEl = this.el.querySelector('[data-role="banner-sub"]');
    this.timingWrapEl = this.el.querySelector('[data-role="timing-wrap"]');
    this.timingMarkerEl = this.el.querySelector('[data-role="timing-marker"]');
    this.runsEl = this.el.querySelector('[data-role="runs"]');
    this.wktsEl = this.el.querySelector('[data-role="wkts"]');
    this.oversEl = this.el.querySelector('[data-role="overs"]');
    this.needEl = this.el.querySelector('[data-role="need"]');
    this.crrEl = this.el.querySelector('[data-role="crr"]');
    this.extrasEl = this.el.querySelector('[data-role="extras"]');
    this.lastBallEl = this.el.querySelector('[data-role="last-ball"]');
    this.ballsEl = this.el.querySelector('[data-role="balls"]');
    this.commentaryEl = this.el.querySelector('[data-role="commentary"]');

    this._bannerTimer = 0;
    this._feedbackTimer = 0;
    this._popupTimer = 0;

    this.el.querySelector('[data-action="camera"]').addEventListener('click', onCameraCycle);
    this.el.querySelector('[data-action="perf"]').addEventListener('click', onPerfToggle);
    this.el.querySelector('[data-action="mute"]').addEventListener('click', onMuteToggle);
    this.el.querySelector('[data-action="restart"]').addEventListener('click', () => {
      if (onRestart) onRestart();
    });
    this.el.querySelector('[data-action="pause"]').addEventListener('click', onPauseToggle);

    parent.appendChild(this.el);
  }

  show() {
    this.el.classList.remove('is-hidden');
  }

  hide() {
    this.el.classList.add('is-hidden');
  }

  _tokenClass(tok) {
    if (!tok) return 'ball-dot';
    if (tok === '6' || tok.endsWith('+6')) return 'ball-six';
    if (tok === '4' || tok.endsWith('+4')) return 'ball-four';
    if (tok === 'W') return 'ball-wicket';
    if (tok.startsWith('Wd') || tok.startsWith('NB')) return 'ball-extra';
    if (tok === '•') return 'ball-dot';
    return 'ball-run';
  }

  updateScore(s) {
    this.runsEl.textContent = `${s.runs}/${s.wickets}`;
    if (this.wktsEl) {
      this.wktsEl.textContent = `${s.wickets}/${s.maxWickets} W`;
    }
    this.oversEl.textContent = `${s.overs} / ${s.totalOvers}.0`;
    this.needEl.textContent =
      s.runsNeeded <= 0
        ? 'Target reached'
        : `Need ${s.runsNeeded} off ${s.ballsLeft}`;
    this.crrEl.textContent = `CRR ${s.runRate}`;

    if (this.extrasEl) {
      const ex = s.extras || { wides: 0, noBalls: 0, total: 0 };
      if (ex.total > 0) {
        const parts = [];
        if (ex.wides > 0) parts.push(`${ex.wides}Wd`);
        if (ex.noBalls > 0) parts.push(`${ex.noBalls}NB`);
        this.extrasEl.textContent = `EXT ${ex.total} (${parts.join(' ')})`;
        this.extrasEl.classList.remove('is-hidden');
      } else {
        this.extrasEl.classList.add('is-hidden');
      }
    }

    if (this.freeHitEl) {
      this.freeHitEl.classList.toggle('is-hidden', !s.freeHit);
    }

    if (this.lastBallEl) {
      if (s.lastBall) {
        this.lastBallEl.textContent = `Last: ${s.lastBall.token}`;
        this.lastBallEl.className = `last-ball-pill ${this._tokenClass(s.lastBall.token)}`;
      } else {
        this.lastBallEl.classList.add('is-hidden');
      }
    }

    this.ballsEl.innerHTML = (s.thisOver || [])
      .map((tok) => `<span class="ball-tok ${this._tokenClass(tok)}">${tok}</span>`)
      .join('');
  }

  updateCommentary(entry) {
    if (!this.commentaryEl || !entry) return;
    this.commentaryEl.textContent = entry.text || '';
    this.commentaryEl.className = `score-commentary comm-${entry.kind || 'neutral'}`;
  }

  showDeliveryPreview({ label, speedKmh, lineLabel, lengthLabel, categoryLabel, freeHit }) {
    const parts = [label || categoryLabel || 'Delivery'];
    if (lengthLabel && label && !label.toLowerCase().includes(lengthLabel.toLowerCase())) {
      parts.push(lengthLabel);
    }
    if (lineLabel) {
      parts.push(lineLabel);
    }
    this.deliveryNameEl.textContent = parts.join(' · ');
    this.deliverySpeedEl.textContent = `${speedKmh} km/h`;
    this.deliveryEl.classList.remove('is-hidden');
    if (this.freeHitEl) {
      this.freeHitEl.classList.toggle('is-hidden', !freeHit);
    }
  }

  updateTiming({ active, progress }) {
    if (!active) {
      this.timingWrapEl.classList.add('is-hidden');
      return;
    }
    this.timingWrapEl.classList.remove('is-hidden');
    const pct = Math.max(0, Math.min(100, progress * 100));
    this.timingMarkerEl.style.left = `${pct}%`;
  }

  showShotFeedback({ label, shotLabel, quality, speedKmh, powerPct }) {
    const parts = [label];
    if (shotLabel && quality !== 'miss') parts.push(shotLabel);
    if (speedKmh > 0) parts.push(`${speedKmh} km/h`);
    if (powerPct > 0 && quality !== 'miss') parts.push(`PWR ${powerPct}%`);
    this.feedbackEl.textContent = parts.join(' · ');
    this.feedbackEl.className = `hud-feedback is-${quality}`;
    window.clearTimeout(this._feedbackTimer);
    this._feedbackTimer = window.setTimeout(() => {
      this.feedbackEl.classList.add('is-hidden');
    }, 1050);
  }

  showOutcomeBanner({ title, subtitle, kind }) {
    this.bannerTitleEl.textContent = title;
    this.bannerSubEl.textContent = subtitle;
    this.bannerEl.className = `hud-banner kind-${kind}`;
    window.clearTimeout(this._bannerTimer);
    this._bannerTimer = window.setTimeout(() => {
      this.bannerEl.classList.add('is-hidden');
    }, 1550);
  }

  showScorePopup({ text, kind = 'runs' }) {
    if (!this.popupEl || !text) return;
    window.clearTimeout(this._popupTimer);
    this.popupEl.textContent = text;
    this.popupEl.className = 'hud-score-popup';
    // Force reflow so consecutive identical pop-ups replay their rise animation cleanly
    void this.popupEl.offsetWidth;
    this.popupEl.classList.add('is-active', `kind-${kind}`);
    this._popupTimer = window.setTimeout(() => {
      if (this.popupEl) {
        this.popupEl.className = 'hud-score-popup is-hidden';
      }
    }, 950);
  }

  setReplayActive(active) {
    if (this.replayChipEl) {
      this.replayChipEl.classList.toggle('is-hidden', !active);
    }
  }

  setCameraLabel(label) {
    if (this.camLabelEl) this.camLabelEl.textContent = label;
  }

  setMuted(muted, locked = false) {
    if (this.muteLabelEl) this.muteLabelEl.textContent = muted ? 'Muted' : 'Sound';
    if (this.muteBtn) {
      this.muteBtn.classList.toggle('is-muted', Boolean(muted));
      this.muteBtn.setAttribute('aria-disabled', String(Boolean(locked)));
      this.muteBtn.title = locked ? 'Audio muted by platform' : 'Mute audio (M)';
    }
  }

  setPerfVisible(visible) {
    this.perfEl.classList.toggle('is-hidden', !visible);
  }

  updatePerf({ fps, frameMs, drawCalls }) {
    this.perfEl.textContent = `${fps} FPS · ${frameMs} ms · ${drawCalls} dc`;
  }

  dispose() {
    window.clearTimeout(this._bannerTimer);
    window.clearTimeout(this._feedbackTimer);
    window.clearTimeout(this._popupTimer);
  }
}
