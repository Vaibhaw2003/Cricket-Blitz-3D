/**
 * End-of-innings match summary card displaying final match result (Won / Tied / Lost),
 * score, overs, wickets, extras, key batting stats, scrollable ball-by-ball commentary log,
 * and instant restart / mode-switch actions.
 */
export class MatchSummary {
  constructor(parent, { onPlayAgain, onMenu }) {
    this.el = document.createElement('div');
    this.el.className = 'screen-overlay modal-overlay is-hidden';

    this.el.innerHTML = `
      <div class="modal-card modal-summary">
        <div class="modal-kicker" data-role="result-kicker">Match Result</div>
        <h2 class="modal-title" data-role="score">0/0</h2>
        <p class="modal-subtitle" data-role="outcome">Innings complete</p>

        <div class="summary-grid">
          <div class="summary-cell">
            <span class="cell-label">Overs</span>
            <span class="cell-val mono" data-role="overs">0.0</span>
          </div>
          <div class="summary-cell">
            <span class="cell-label">Extras</span>
            <span class="cell-val mono" data-role="extras">0</span>
          </div>
          <div class="summary-cell">
            <span class="cell-label">Strike Rate</span>
            <span class="cell-val mono" data-role="sr">0</span>
          </div>
          <div class="summary-cell">
            <span class="cell-label">Dots</span>
            <span class="cell-val mono" data-role="dots">0</span>
          </div>
          <div class="summary-cell">
            <span class="cell-label">4s / 6s</span>
            <span class="cell-val mono" data-role="boundaries">0 / 0</span>
          </div>
          <div class="summary-cell">
            <span class="cell-label">Best Hit</span>
            <span class="cell-val mono" data-role="speed">0 km/h</span>
          </div>
        </div>

        <div class="summary-comm-wrap is-hidden" data-role="comm-wrap">
          <div class="summary-comm-title">Ball-by-Ball Recap</div>
          <div class="summary-comm-list" data-role="comm-list"></div>
        </div>

        <div class="modal-actions">
          <button type="button" class="btn-secondary" data-action="menu">Modes</button>
          <button type="button" class="btn-primary-play" data-action="again">Play Again</button>
        </div>
      </div>
    `;

    this.kickerEl = this.el.querySelector('[data-role="result-kicker"]');
    this.scoreEl = this.el.querySelector('[data-role="score"]');
    this.outcomeEl = this.el.querySelector('[data-role="outcome"]');
    this.oversEl = this.el.querySelector('[data-role="overs"]');
    this.extrasEl = this.el.querySelector('[data-role="extras"]');
    this.srEl = this.el.querySelector('[data-role="sr"]');
    this.dotsEl = this.el.querySelector('[data-role="dots"]');
    this.boundariesEl = this.el.querySelector('[data-role="boundaries"]');
    this.speedEl = this.el.querySelector('[data-role="speed"]');
    this.commWrapEl = this.el.querySelector('[data-role="comm-wrap"]');
    this.commListEl = this.el.querySelector('[data-role="comm-list"]');

    this.el.querySelector('[data-action="again"]').addEventListener('click', onPlayAgain);
    this.el.querySelector('[data-action="menu"]').addEventListener('click', onMenu);

    parent.appendChild(this.el);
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

  show({ summary, stats }) {
    const result = summary.result || (summary.won ? 'WON' : 'LOST');
    if (result === 'WON') {
      this.kickerEl.textContent = 'Victory · Target Chased';
      this.kickerEl.className = 'modal-kicker is-win';
    } else if (result === 'TIED') {
      this.kickerEl.textContent = 'Match Tied';
      this.kickerEl.className = 'modal-kicker is-tie';
    } else {
      this.kickerEl.textContent = 'Innings Complete · Defeat';
      this.kickerEl.className = 'modal-kicker is-warn';
    }

    this.scoreEl.textContent = `${summary.runs}/${summary.wickets}`;
    const bestNote = stats && stats.bestScore ? ` · High ${stats.bestScore}` : '';
    this.outcomeEl.textContent = (summary.resultHeadline || summary.commentaryLine || '') + bestNote;

    this.oversEl.textContent = `${summary.overs}/${summary.totalOvers}.0`;
    const ex = summary.extras || { wides: 0, noBalls: 0, total: 0 };
    this.extrasEl.textContent = ex.total > 0 ? `${ex.total} (${ex.wides}W ${ex.noBalls}N)` : '0';
    this.srEl.textContent = String(summary.strikeRate);
    this.dotsEl.textContent = String(summary.dots || 0);
    this.boundariesEl.textContent = `${summary.fours} / ${summary.sixes}`;
    this.speedEl.textContent = `${summary.bestShotKmh} km/h`;

    const log = summary.commentaryLog || [];
    if (log.length > 0 && this.commWrapEl && this.commListEl) {
      this.commListEl.innerHTML = log
        .map(
          (entry) => `
            <div class="comm-row">
              <span class="comm-ov mono">${entry.overBall}</span>
              <span class="ball-tok ${this._tokenClass(entry.token)}">${entry.token}</span>
              <span class="comm-txt">${entry.text}</span>
            </div>
          `
        )
        .join('');
      this.commWrapEl.classList.remove('is-hidden');
    } else if (this.commWrapEl) {
      this.commWrapEl.classList.add('is-hidden');
    }

    this.el.classList.remove('is-hidden');
  }

  hide() {
    this.el.classList.add('is-hidden');
  }
}
