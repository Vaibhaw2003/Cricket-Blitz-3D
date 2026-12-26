import { EXTRA_TYPES, GAME_MODES } from '../core/constants.js';

const BALLS_PER_OVER = 6;

/**
 * Pure cricket scoring & match-result logic module (separated cleanly from 3D/match state orchestration):
 *   - Enforces strictly 6 legal balls per over
 *   - Tracks runs (0, 1, 2, 3, 4, 6), wickets, dot balls, boundaries, and extras
 *   - Handles wides & no-balls without counting them as legal balls
 *   - Arms Free Hit after every no-ball (carrying over on subsequent wide/no-ball)
 *   - Computes last-ball summary, match result (WON / TIED / LOST), and full over log
 */
export class ScoringSystem {
  constructor() {
    this.mode = GAME_MODES.super;
    this.reset('super');
  }

  reset(modeId = 'super') {
    this.mode = GAME_MODES[modeId] || GAME_MODES.super;
    this.runs = 0;
    this.wickets = 0;
    this.balls = 0;                 // LEGAL balls bowled only (6 per over)
    this.totalDeliveries = 0;       // Includes wides & no-balls
    this.maxBalls = this.mode.overs * BALLS_PER_OVER;
    this.maxWickets = this.mode.wickets;
    this.target = this.mode.target;

    this.fours = 0;
    this.sixes = 0;
    this.dots = 0;
    this.extras = { wides: 0, noBalls: 0, total: 0 };
    this.freeHit = false;

    this.bestShotKmh = 0;
    this.streak = 0;
    this.thisOver = [];
    this.allDeliveries = [];
    this.lastBall = null;
  }

  /**
   * Records any bowled delivery (legal or extra).
   * - extra: EXTRA_TYPES.NONE | EXTRA_TYPES.WIDE | EXTRA_TYPES.NO_BALL
   * - runs: runs scored off the bat (or additional wide runs); penalty +1 is added automatically for extras
   */
  recordBall({
    runs = 0,
    isWicket = false,
    extra = EXTRA_TYPES.NONE,
    badge = null,
    shotKmh = 0,
    label = '',
    commentary = '',
    kind = 'neutral',
  }) {
    this.totalDeliveries += 1;
    if (shotKmh > this.bestShotKmh) {
      this.bestShotKmh = shotKmh;
    }

    const isWide = extra === EXTRA_TYPES.WIDE;
    const isNoBall = extra === EXTRA_TYPES.NO_BALL;
    const isLegal = !isWide && !isNoBall;
    const wasFreeHit = this.freeHit;

    // Free Hit / No-Ball protects batsman from bowled & caught wickets
    const countedWicket = isWicket && !isWide && !isNoBall && !wasFreeHit;

    // Compute total runs awarded on this delivery
    let penaltyRuns = 0;
    if (isWide) {
      penaltyRuns = 1;
      this.extras.wides += 1 + runs;
      this.extras.total += 1 + runs;
    } else if (isNoBall) {
      penaltyRuns = 1;
      this.extras.noBalls += 1;
      this.extras.total += 1;
    }

    const totalRunsAdded = penaltyRuns + runs;
    this.runs += totalRunsAdded;

    // Only legal balls advance the over count (6 legal balls = 1 completed over)
    if (isLegal) {
      this.balls += 1;
      this.freeHit = false; // Legal ball consumes active Free Hit
    }

    // No-ball arms a Free Hit for the next legal delivery
    if (isNoBall) {
      this.freeHit = true;
    }

    // Compute token badge & update batting tallies
    let token = badge;
    if (isWide) {
      token = runs > 0 ? `Wd+${runs}` : 'Wd';
      this.streak = 0;
    } else if (isNoBall) {
      token = runs > 0 ? `NB+${runs}` : 'NB';
      if (runs === 4) this.fours += 1;
      if (runs === 6) this.sixes += 1;
    } else if (countedWicket) {
      this.wickets += 1;
      this.streak = 0;
      token = 'W';
    } else {
      if (runs === 4) {
        this.fours += 1;
        this.streak += 1;
      } else if (runs === 6) {
        this.sixes += 1;
        this.streak += 1;
      } else if (runs === 0) {
        this.dots += 1;
        this.streak = 0;
      }
      if (!token) token = runs === 0 ? '•' : String(runs);
    }

    const overBall = isLegal
      ? this.getOversString()
      : `${Math.floor(this.balls / BALLS_PER_OVER)}.${this.balls % BALLS_PER_OVER}*`;

    // Start fresh over token strip after 6 legal balls (including when the new over opens with a Wide or No-Ball)
    const completedLegalCount = this.thisOver.filter((t) => !t.isExtra).length;
    if (completedLegalCount >= BALLS_PER_OVER) {
      this.thisOver = [];
    }

    const ballEntry = {
      overBall,
      token,
      label: label || (countedWicket ? 'Wicket' : isWide ? 'Wide' : isNoBall ? 'No-Ball' : runs === 0 ? 'Dot Ball' : `${runs} Run${runs === 1 ? '' : 's'}`),
      runs: totalRunsAdded,
      batRuns: runs,
      extra,
      isExtra: !isLegal,
      isLegal,
      isWicket: countedWicket,
      wasFreeHit,
      kind,
      commentary,
    };

    this.thisOver.push(ballEntry);
    this.allDeliveries.push(ballEntry);
    this.lastBall = ballEntry;

    return {
      isInningsOver: this.isInningsOver(),
      result: this.getMatchResult(),
      won: this.runs >= this.target,
      token,
      isLegal,
      freeHitNext: this.freeHit,
      overBall,
    };
  }

  getOversString() {
    const complete = Math.floor(this.balls / BALLS_PER_OVER);
    const rem = this.balls % BALLS_PER_OVER;
    return `${complete}.${rem}`;
  }

  getRunRate() {
    if (this.balls === 0) return '0.00';
    return ((this.runs / this.balls) * BALLS_PER_OVER).toFixed(2);
  }

  getStrikeRate() {
    if (this.balls === 0) return 0;
    return Math.round((this.runs / this.balls) * 100);
  }

  isInningsOver() {
    return (
      this.runs >= this.target ||
      this.balls >= this.maxBalls ||
      this.wickets >= this.maxWickets
    );
  }

  getMatchResult() {
    if (!this.isInningsOver()) return null;
    if (this.runs >= this.target) return 'WON';
    if (this.runs === this.target - 1) return 'TIED';
    return 'LOST';
  }

  getResultHeadline() {
    const result = this.getMatchResult();
    if (!result) return '';
    const ballsLeft = Math.max(0, this.maxBalls - this.balls);
    const wicketsLeft = Math.max(0, this.maxWickets - this.wickets);
    if (result === 'WON') {
      return `Won by ${wicketsLeft} wicket${wicketsLeft === 1 ? '' : 's'} (${ballsLeft} ball${ballsLeft === 1 ? '' : 's'} left)`;
    }
    if (result === 'TIED') {
      return `Match Tied! Both sides finished on ${this.runs}`;
    }
    const shortBy = Math.max(0, this.target - 1 - this.runs);
    if (this.wickets >= this.maxWickets) {
      return shortBy === 0
        ? `All Out — Match Tied on ${this.runs}`
        : `All Out — Lost by ${shortBy} run${shortBy === 1 ? '' : 's'}`;
    }
    return `Lost by ${shortBy} run${shortBy === 1 ? '' : 's'}`;
  }

  getSnapshot() {
    const ballsLeft = Math.max(0, this.maxBalls - this.balls);
    const runsNeeded = Math.max(0, this.target - this.runs);
    const result = this.getMatchResult();

    return {
      mode: this.mode.id,
      modeLabel: this.mode.label,
      runs: this.runs,
      wickets: this.wickets,
      maxWickets: this.maxWickets,
      balls: this.balls,
      totalDeliveries: this.totalDeliveries,
      maxBalls: this.maxBalls,
      ballsLeft,
      overs: this.getOversString(),
      totalOvers: this.mode.overs,
      target: this.target,
      runsNeeded,
      runRate: this.getRunRate(),
      strikeRate: this.getStrikeRate(),
      fours: this.fours,
      sixes: this.sixes,
      dots: this.dots,
      extras: { ...this.extras },
      freeHit: this.freeHit,
      bestShotKmh: this.bestShotKmh,
      streak: this.streak,
      thisOver: this.thisOver.map((b) => b.token),
      thisOverEntries: this.thisOver.map((b) => ({ ...b })),
      allDeliveries: this.allDeliveries.map((b) => ({ ...b })),
      lastBall: this.lastBall ? { ...this.lastBall } : null,
      result,
      resultHeadline: this.getResultHeadline(),
      won: result === 'WON',
      tied: result === 'TIED',
    };
  }
}
