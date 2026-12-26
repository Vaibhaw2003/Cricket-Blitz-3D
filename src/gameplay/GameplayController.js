import { EXTRA_TYPES, GAME_STATES, PITCH, SHOT_DIRECTIONS } from '../core/constants.js';
import { CommentaryEngine } from './CommentaryEngine.js';
import { ReplaySystem } from './ReplaySystem.js';

/**
 * Orchestrates the complete match cycle:
 *   READY -> BOWLING -> BALL_IN_FLIGHT -> SHOT_RESULT -> READY / INNINGS_OVER
 * Coordinates bowler run-up, delivery release, timing window, bat hit physics,
 * fielding intercepts/catches, boundary detection, wickets, audio, particles, and scoring.
 */
export class GameplayController {
  constructor({
    eventBus,
    stateManager,
    cameraController,
    stadium,
    batsman,
    bowler,
    fielders,
    wickets,
    ball,
    bowlingAI,
    battingSystem,
    scoring,
    particles,
    audio,
    storage,
  }) {
    this.eventBus = eventBus;
    this.stateManager = stateManager;
    this.cameraController = cameraController;
    this.stadium = stadium;
    this.batsman = batsman;
    this.bowler = bowler;
    this.fielders = fielders;
    this.wickets = wickets;
    this.ball = ball;
    this.bowlingAI = bowlingAI;
    this.battingSystem = battingSystem;
    this.scoring = scoring;
    this.particles = particles;
    this.audio = audio;
    this.storage = storage;

    this.aimDirection = SHOT_DIRECTIONS.STRAIGHT;
    this.loftEnabled = false;
    this.swingAttemptedThisBall = false;
    this.phaseTimer = 0;
    this.currentDelivery = null;
    this.lastShotSpeed = 0;
    this.lastShotLabel = '';
    this.currentModeId = 'super';
    this.commentary = new CommentaryEngine();
    this.replay = new ReplaySystem(260);
    this._replayPending = false;
    this._replayDelay = 0;
  }

  startMatch(modeId = 'super') {
    this.currentModeId = modeId;
    this.scoring.reset(modeId);
    this.commentary.reset();
    this.cancelReplay();
    if (typeof this.bowlingAI.resetHistory === 'function') {
      this.bowlingAI.resetHistory();
    }
    this.aimDirection = SHOT_DIRECTIONS.STRAIGHT;
    this.loftEnabled = false;
    this.batsman.setAim(this.aimDirection);
    this._updateStadiumScoreboard();
    this.eventBus.emit('score:update', this.scoring.getSnapshot());
    this.eventBus.emit('commentary:update', {
      text: `${this.scoring.mode.label} · Target ${this.scoring.target} off ${this.scoring.maxBalls} legal balls.`,
      kind: 'neutral',
      overBall: '0.0',
      token: 'START',
    });
    this.eventBus.emit('control:loft', { loft: this.loftEnabled });
    this.eventBus.emit('control:aim', { direction: this.aimDirection });
    this._prepareNextBall();
  }

  restartMatch() {
    this.startMatch(this.currentModeId || 'super');
  }

  setAim(direction) {
    if (!Object.values(SHOT_DIRECTIONS).includes(direction)) return;
    this.aimDirection = direction;
    this.batsman.setAim(direction);
    this.eventBus.emit('control:aim', { direction });
  }

  toggleLoft() {
    this.loftEnabled = !this.loftEnabled;
    this.eventBus.emit('control:loft', { loft: this.loftEnabled });
  }

  setLoft(enabled) {
    this.loftEnabled = Boolean(enabled);
    this.eventBus.emit('control:loft', { loft: this.loftEnabled });
  }

  triggerSwing(powerCharge = 0) {
    const state = this.stateManager.getState();

    // Pressing swing while waiting during READY kicks off bowling early if user is eager
    if (state === GAME_STATES.READY) {
      this._beginBowling();
      return;
    }

    if (state === GAME_STATES.SHOT_RESULT) {
      if (this.replay.isPlaying() || this._replayPending) {
        this.cancelReplay();
      }
      this._advanceAfterResult();
      return;
    }

    if (state !== GAME_STATES.BALL_IN_FLIGHT && state !== GAME_STATES.BOWLING) {
      return;
    }

    if (this.swingAttemptedThisBall || this.ball.isHit) return;
    this.swingAttemptedThisBall = true;

    const previewShot = this.battingSystem.resolveShotType({
      ballPos: this.ball.position,
      direction: this.aimDirection,
      loft: this.loftEnabled,
      delivery: this.currentDelivery,
    });

    if (state === GAME_STATES.BALL_IN_FLIGHT) {
      const sweetSpot = this.batsman.getSweetSpotWorldPosition
        ? this.batsman.getSweetSpotWorldPosition()
        : null;
      const batCheck = this.ball.checkBatCollision
        ? this.ball.checkBatCollision(sweetSpot, 0.72)
        : { distance: null };
      const result = this.battingSystem.evaluateSwing(
        this.ball.position,
        this.aimDirection,
        this.loftEnabled,
        this.currentDelivery,
        batCheck.distance,
        powerCharge
      );

      // Immediately play the exact matched shot animation (straight drive, cover drive, pull, hook, cut, lofted)
      this.batsman.triggerShot(result.animType || previewShot.animType, this.aimDirection);
      this.audio.playWhoosh();

      if (result.hit) {
        this.ball.applyBatHit(result.exitVelocity, this.loftEnabled);
        this.replay.startRecording();
        this.bowlingAI.hideMarker();
        this.lastShotSpeed = result.exitSpeedKmh;
        this.lastShotLabel = result.shotLabel || previewShot.label;
        this.cameraController.setMode('follow');
        this.audio.playBatHit(result.quality);

        if (result.quality === 'perfect') {
          this.particles.emitPerfectImpact(this.ball.position);
          this.cameraController.triggerShake(0.24 + powerCharge * 0.08, 0.24);
          this.cameraController.triggerPunch(3.8, 0.36);
        } else if (result.quality === 'good') {
          this.cameraController.triggerShake(0.11, 0.14);
          this.cameraController.triggerPunch(1.8, 0.24);
        } else {
          this.cameraController.triggerShake(0.06, 0.1);
        }

        this.eventBus.emit('shot:feedback', {
          label: result.label,
          shotLabel: result.shotLabel,
          quality: result.quality,
          speedKmh: result.exitSpeedKmh,
          powerPct: powerCharge > 0 ? Math.round(powerCharge * 100) : 0,
        });
      } else {
        this.eventBus.emit('shot:feedback', {
          label: result.label,
          shotLabel: result.shotLabel,
          quality: 'miss',
          speedKmh: 0,
          powerPct: 0,
        });
      }
    } else {
      // Early swing during bowler run-up plays crisp preview swing immediately
      this.batsman.triggerShot(previewShot.animType, this.aimDirection);
      this.audio.playWhoosh();
      this.eventBus.emit('shot:feedback', {
        label: 'TOO EARLY',
        shotLabel: previewShot.label,
        quality: 'miss',
        speedKmh: 0,
        powerPct: 0,
      });
    }
  }

  skipResultDelay() {
    if (this.stateManager.is(GAME_STATES.SHOT_RESULT)) {
      this.cancelReplay();
      this._advanceAfterResult();
    }
  }

  cancelReplay() {
    this._replayPending = false;
    this._replayDelay = 0;
    if (this.replay.isPlaying()) {
      this.replay.stopReplay(false);
      this.cameraController.setMode('batting');
      this.eventBus.emit('replay:state', { active: false });
    } else {
      this.replay.reset();
      this.eventBus.emit('replay:state', { active: false });
    }
  }

  _prepareNextBall() {
    this.cancelReplay();
    this.batsman.reset();
    this.bowler.reset();
    this.fielders.reset();
    this.wickets.reset();
    this.ball.reset();
    this.swingAttemptedThisBall = false;
    this.lastShotSpeed = 0;
    this.lastShotLabel = '';
    this.phaseTimer = 0.85;

    this.cameraController.setMode('batting');
    this.currentDelivery = this.bowlingAI.planNextDelivery(
      this.scoring.balls,
      this.scoring.runs,
      this.scoring.wickets
    );
    this.eventBus.emit('delivery:preview', {
      label: this.currentDelivery.label,
      category: this.currentDelivery.category,
      categoryLabel: this.currentDelivery.categoryLabel,
      lineLabel: this.currentDelivery.lineLabel,
      lengthLabel: this.currentDelivery.lengthLabel,
      speedKmh: this.currentDelivery.speedKmh,
      difficultyLevel: this.currentDelivery.difficultyLevel,
      difficultyLabel: this.currentDelivery.difficultyLabel,
      extra: this.currentDelivery.extra || EXTRA_TYPES.NONE,
      freeHit: Boolean(this.scoring.freeHit),
      type: this.currentDelivery.type,
    });
    this.eventBus.emit('timing:update', { active: false, progress: 0 });
    this.stateManager.transition(GAME_STATES.READY);
  }

  _beginBowling() {
    if (!this.stateManager.is(GAME_STATES.READY)) return;
    this.stateManager.transition(GAME_STATES.BOWLING);
    // Batsman smoothly blends from idle stance into coiled backlift as bowler begins run-up
    this.batsman.setState('backlift');
    const runDuration = this.currentDelivery ? this.currentDelivery.runDuration : 1.24;
    this.bowler.startDelivery(
      (releasePos) => {
        if (!this.stateManager.is(GAME_STATES.BOWLING)) return;
        this.ball.launchDelivery(releasePos, this.currentDelivery, {
          onBounce: (bouncePos, impactVy, surface) => {
            this.particles.emitDust(bouncePos);
            this.audio.playBounce(impactVy, surface);
          },
          onStumpHit: (hitPos, vel) => {
            if (!this.stateManager.is(GAME_STATES.BALL_IN_FLIGHT) || this.ball.isHit) return;
            this.wickets.shatterStriker(vel);
            this.particles.emitWicketSplinters(hitPos);
            this.audio.playStumpShatter();
            this.cameraController.triggerShake(0.35, 0.32);

            const isNoBall = this.currentDelivery && this.currentDelivery.isNoBall;
            const isFreeHit = Boolean(this.scoring.freeHit);
            if (isNoBall || isFreeHit) {
              this._resolveDelivery({
                runs: 0,
                isWicket: false,
                extra: isNoBall ? EXTRA_TYPES.NO_BALL : EXTRA_TYPES.NONE,
                title: isNoBall ? 'NO-BALL!' : 'FREE HIT!',
                subtitle: 'Stumps hit — NOT OUT!',
                badge: isNoBall ? 'NB' : '•',
                kind: 'extra',
              });
              return;
            }

            this._resolveDelivery({
              isWicket: true,
              dismissal: 'bowled',
              title: 'BOWLED!',
              subtitle: `Clean through the gate · ${this.currentDelivery.speedKmh} km/h`,
              badge: 'W',
              kind: 'wicket',
            });
          },
          onBoundary: ({ runs, isSix }) => {
            if (!this.stateManager.is(GAME_STATES.BALL_IN_FLIGHT)) return;
            const isNoBall = this.currentDelivery && this.currentDelivery.isNoBall;
            if (isSix) {
              this._resolveDelivery({
                runs: 6,
                extra: isNoBall ? EXTRA_TYPES.NO_BALL : EXTRA_TYPES.NONE,
                title: isNoBall ? 'NB + SIX!' : 'SIX!',
                subtitle: `${this.lastShotLabel || 'Massive hit'} · ${this.lastShotSpeed} km/h`,
                badge: isNoBall ? 'NB+6' : '6',
                kind: 'six',
              });
            } else {
              this._resolveDelivery({
                runs,
                extra: isNoBall ? EXTRA_TYPES.NO_BALL : EXTRA_TYPES.NONE,
                title: isNoBall ? 'NB + FOUR!' : 'FOUR!',
                subtitle: `${this.lastShotLabel || 'Cracking boundary'} · ${this.lastShotSpeed} km/h`,
                badge: isNoBall ? 'NB+4' : '4',
                kind: 'four',
              });
            }
          },
        });
        this.stateManager.transition(GAME_STATES.BALL_IN_FLIGHT);
      },
      { runDuration }
    );
  }

  _resolveDelivery({
    runs = 0,
    isWicket = false,
    dismissal = '',
    extra = EXTRA_TYPES.NONE,
    title,
    subtitle = '',
    badge = null,
    kind = 'neutral',
  }) {
    if (this.stateManager.is(GAME_STATES.SHOT_RESULT)) return;

    this.bowlingAI.hideMarker();
    this.eventBus.emit('timing:update', { active: false, progress: 0 });

    const wasFreeHit = Boolean(this.scoring.freeHit);
    const isLegal = extra === EXTRA_TYPES.NONE;
    const overBallPreview = isLegal
      ? `${Math.floor((this.scoring.balls + 1) / 6)}.${(this.scoring.balls + 1) % 6}`
      : `${Math.floor(this.scoring.balls / 6)}.${this.scoring.balls % 6}*`;

    const commEntry = this.commentary.generate({
      runs,
      isWicket: isWicket && extra === EXTRA_TYPES.NONE && !wasFreeHit,
      dismissal,
      extra,
      isFreeHit: wasFreeHit,
      shotLabel: this.lastShotLabel,
      deliveryLabel: this.currentDelivery ? this.currentDelivery.label : '',
      speedKmh: this.currentDelivery ? this.currentDelivery.speedKmh : 0,
      shotSpeedKmh: this.lastShotSpeed,
      overBall: overBallPreview,
      token: badge || (extra === EXTRA_TYPES.WIDE ? 'Wd' : extra === EXTRA_TYPES.NO_BALL ? 'NB' : runs === 0 ? '•' : String(runs)),
      kind,
    });

    const outcome = this.scoring.recordBall({
      runs,
      isWicket,
      extra,
      badge,
      shotKmh: this.lastShotSpeed,
      label: title,
      commentary: commEntry.text,
      kind,
    });

    this._updateStadiumScoreboard();
    const snapshot = this.scoring.getSnapshot();
    this.eventBus.emit('score:update', snapshot);
    this.eventBus.emit('commentary:update', commEntry);
    this.eventBus.emit('outcome:banner', {
      title,
      subtitle: outcome.freeHitNext ? `${subtitle} · Free Hit next!` : subtitle,
      kind, // 'six' | 'four' | 'wicket' | 'runs' | 'dot' | 'extra'
      runs,
      isWicket: isWicket && extra === EXTRA_TYPES.NONE && !wasFreeHit,
    });

    if (this.replay.recording) {
      this.replay.stopRecording();
    }

    const totalAdded = runs + (extra === EXTRA_TYPES.WIDE || extra === EXTRA_TYPES.NO_BALL ? 1 : 0);
    if (extra === EXTRA_TYPES.WIDE) {
      this.wickets.signalUmpire('wide');
      this.eventBus.emit('score:popup', { text: `+${totalAdded} Wd`, kind: 'extra' });
    } else if (extra === EXTRA_TYPES.NO_BALL) {
      this.wickets.signalUmpire('noball');
      this.eventBus.emit('score:popup', { text: runs > 0 ? `NB +${runs}` : '+1 NB', kind: 'extra' });
      if (runs === 6) {
        this.particles.emitSixCelebration(this.ball.position);
        this.audio.playCelebration('six');
        this.stadium.triggerCrowdCheer(1.5);
        this.cameraController.triggerPunch(4.2, 0.4);
      } else if (runs === 4) {
        this.particles.emitFourCelebration(this.ball.position);
        this.audio.playCelebration('four');
        this.stadium.triggerCrowdCheer(1.0);
      }
    } else if (runs === 6) {
      this.wickets.signalUmpire('six');
      this.stadium.triggerCrowdCheer(1.55);
      this.particles.emitSixCelebration(this.ball.position);
      this.audio.playCelebration('six');
      this.cameraController.triggerShake(0.28, 0.3);
      this.cameraController.triggerPunch(4.4, 0.42);
      this.eventBus.emit('score:popup', { text: '+6!', kind: 'six' });
    } else if (runs === 4) {
      this.wickets.signalUmpire('four');
      this.stadium.triggerCrowdCheer(1.05);
      this.particles.emitFourCelebration(this.ball.position);
      this.audio.playCelebration('four');
      this.cameraController.triggerShake(0.16, 0.22);
      this.eventBus.emit('score:popup', { text: '+4!', kind: 'four' });
    } else if (isWicket && !wasFreeHit) {
      this.wickets.signalUmpire('wicket');
      this.audio.playWicketGroan();
      if (dismissal === 'bowled') {
        this.cameraController.setMode('wicket');
      }
      this.eventBus.emit('score:popup', { text: 'OUT!', kind: 'wicket' });
    } else if (runs >= 1) {
      this.stadium.triggerCrowdCheer(0.35);
      this.eventBus.emit('score:popup', { text: `+${runs}`, kind: 'runs' });
    }

    this.bowler.startReturn();

    // Schedule deterministic slow-motion replay for every SIX when recorded frames exist
    if (runs === 6 && this.replay.canPlay()) {
      this._replayPending = true;
      this._replayDelay = 0.72;
      this.phaseTimer = 4.2; // Guard timer; replay completion advances cleanly
    } else {
      this._replayPending = false;
      this.phaseTimer = outcome.isInningsOver ? 2.2 : 1.95;
    }
    this.stateManager.transition(GAME_STATES.SHOT_RESULT);
  }

  _advanceAfterResult() {
    this.cancelReplay();
    if (this.scoring.isInningsOver()) {
      const summary = this.scoring.getSnapshot();
      summary.commentaryLine = this.commentary.getMatchResultLine(summary);
      summary.commentaryLog = this.commentary.getLog();
      const stats = this.storage.recordInnings(summary);
      this.cameraController.setMode('menu');
      this.stateManager.transition(GAME_STATES.INNINGS_OVER);
      this.eventBus.emit('match:over', { summary, stats });
    } else {
      this._prepareNextBall();
    }
  }

  _updateStadiumScoreboard() {
    const s = this.scoring.getSnapshot();
    this.stadium.updateScoreboard({
      runs: s.runs,
      wickets: s.wickets,
      overs: s.overs,
      target: s.target,
      label: s.modeLabel.toUpperCase(),
    });
  }

  update(dt, elapsed) {
    const state = this.stateManager.getState();

    this.batsman.update(dt, elapsed);
    this.bowler.update(dt, elapsed);
    this.wickets.update(dt);
    this.bowlingAI.update(dt);
    this.particles.update(dt);

    if (state === GAME_STATES.PAUSED) return;

    if (state === GAME_STATES.READY) {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) {
        this._beginBowling();
      }
      this.fielders.update(dt, elapsed, null, null, false);
      return;
    }

    if (state === GAME_STATES.BOWLING) {
      this.fielders.update(dt, elapsed, null, null, false);
      return;
    }

    if (state === GAME_STATES.BALL_IN_FLIGHT) {
      this.ball.update(dt);
      // Fixed-timestep callbacks inside ball.update may already have resolved bowled/boundary
      if (!this.stateManager.is(GAME_STATES.BALL_IN_FLIGHT)) return;

      if (!this.ball.isHit) {
        const progress = this.battingSystem.getTimingProgress(this.ball.position);
        this.eventBus.emit('timing:update', { active: true, progress });

        // Fallback safety check in case stump hit wasn't triggered by callback
        if (this.ball.checkStrikerStumpHit()) {
          this.wickets.shatterStriker(this.ball.velocity);
          this.particles.emitWicketSplinters(this.ball.position);
          this.audio.playStumpShatter();
          this.cameraController.triggerShake(0.35, 0.32);

          const isNoBall = this.currentDelivery && this.currentDelivery.isNoBall;
          const isFreeHit = Boolean(this.scoring.freeHit);
          if (isNoBall || isFreeHit) {
            this._resolveDelivery({
              runs: 0,
              isWicket: false,
              extra: isNoBall ? EXTRA_TYPES.NO_BALL : EXTRA_TYPES.NONE,
              title: isNoBall ? 'NO-BALL!' : 'FREE HIT!',
              subtitle: 'Stumps hit — NOT OUT!',
              badge: isNoBall ? 'NB' : '•',
              kind: 'extra',
            });
            return;
          }

          this._resolveDelivery({
            isWicket: true,
            dismissal: 'bowled',
            title: 'BOWLED!',
            subtitle: `Clean through the gate · ${this.currentDelivery ? this.currentDelivery.speedKmh : 130} km/h`,
            badge: 'W',
            kind: 'wicket',
          });
          return;
        }

        // Ball passed safely to wicketkeeper
        if (this.ball.position.z > PITCH.STRIKER_Z + 3.2) {
          if (this.currentDelivery && this.currentDelivery.isWide) {
            this._resolveDelivery({
              runs: 0,
              extra: EXTRA_TYPES.WIDE,
              title: 'WIDE!',
              subtitle: '+1 extra · Re-bowl this delivery',
              badge: 'Wd',
              kind: 'extra',
            });
          } else if (this.currentDelivery && this.currentDelivery.isNoBall) {
            this._resolveDelivery({
              runs: 0,
              extra: EXTRA_TYPES.NO_BALL,
              title: 'NO-BALL!',
              subtitle: '+1 extra · Free Hit awarded',
              badge: 'NB',
              kind: 'extra',
            });
          } else {
            this._resolveDelivery({
              runs: 0,
              title: 'DOT BALL',
              subtitle: 'Through to the keeper',
              badge: '•',
              kind: 'dot',
            });
          }
          return;
        }
      } else {
        // Ball has been struck — evaluate fielders, boundary rope, or rest
        this.cameraController.setFollowTarget(this.ball.position);
        this.replay.recordFrame(dt, this.ball, this.cameraController);
        const fieldEvent = this.fielders.update(
          dt,
          elapsed,
          this.ball.position,
          this.ball.velocity,
          true
        );

        const isNoBall = this.currentDelivery && this.currentDelivery.isNoBall;
        const isFreeHit = Boolean(this.scoring.freeHit);
        const radialDist = this.ball.getRadialDistance();
        if (radialDist >= PITCH.OUTFIELD_RADIUS) {
          if (!this.ball.bouncedAfterHit) {
            this._resolveDelivery({
              runs: 6,
              extra: isNoBall ? EXTRA_TYPES.NO_BALL : EXTRA_TYPES.NONE,
              title: isNoBall ? 'NB + SIX!' : 'SIX!',
              subtitle: `${this.lastShotLabel || 'Massive hit'} · ${this.lastShotSpeed} km/h`,
              badge: isNoBall ? 'NB+6' : '6',
              kind: 'six',
            });
          } else {
            this._resolveDelivery({
              runs: 4,
              extra: isNoBall ? EXTRA_TYPES.NO_BALL : EXTRA_TYPES.NONE,
              title: isNoBall ? 'NB + FOUR!' : 'FOUR!',
              subtitle: `${this.lastShotLabel || 'Cracking boundary'} · ${this.lastShotSpeed} km/h`,
              badge: isNoBall ? 'NB+4' : '4',
              kind: 'four',
            });
          }
          return;
        }

        if (fieldEvent && fieldEvent.type === 'catch' && !this.ball.bouncedAfterHit) {
          if (isNoBall || isFreeHit) {
            this._resolveDelivery({
              runs: 1,
              isWicket: false,
              extra: isNoBall ? EXTRA_TYPES.NO_BALL : EXTRA_TYPES.NONE,
              title: isNoBall ? 'NO-BALL!' : 'FREE HIT!',
              subtitle: 'Caught — NOT OUT! Single taken',
              badge: isNoBall ? 'NB+1' : '1',
              kind: 'extra',
            });
            return;
          }
          this._resolveDelivery({
            isWicket: true,
            dismissal: 'caught',
            title: 'CAUGHT OUT!',
            subtitle: 'Taken cleanly in the field',
            badge: 'W',
            kind: 'wicket',
          });
          return;
        }

        const speed = Math.hypot(this.ball.velocity.x, this.ball.velocity.z);
        const exceeded = this.ball.hasExceededFlightTime
          ? this.ball.hasExceededFlightTime()
          : this.ball.flightTime > 4.2;
        if ((fieldEvent && fieldEvent.type === 'stop') || speed < 1.8 || exceeded) {
          // Estimate realistic running runs based on distance ball traveled across the oval
          let runs = 0;
          if (radialDist >= 46) runs = 3;
          else if (radialDist >= 29) runs = 2;
          else if (radialDist >= 15) runs = 1;

          const title = isNoBall
            ? runs > 0 ? `NB + ${runs}` : 'NO-BALL!'
            : runs === 0 ? 'DOT BALL' : runs === 1 ? '1 RUN' : `${runs} RUNS`;
          const sub =
            fieldEvent && fieldEvent.type === 'stop'
              ? `${this.lastShotLabel || 'Fielded'} · ${Math.round(radialDist)}m`
              : `${Math.round(radialDist)}m shot`;

          this._resolveDelivery({
            runs,
            extra: isNoBall ? EXTRA_TYPES.NO_BALL : EXTRA_TYPES.NONE,
            title,
            subtitle: sub,
            badge: isNoBall ? (runs > 0 ? `NB+${runs}` : 'NB') : runs === 0 ? '•' : String(runs),
            kind: isNoBall ? 'extra' : runs === 0 ? 'dot' : 'runs',
          });
          return;
        }
      }
      return;
    }

    if (state === GAME_STATES.SHOT_RESULT) {
      if (this._replayPending) {
        if (this.ball.active && (this.ball.isHit || this.ball.stumpsHit)) {
          this.ball.update(dt);
        }
        this._replayDelay -= dt;
        if (this._replayDelay <= 0) {
          this._replayPending = false;
          this.audio.playReplayTransition(true);
          const started = this.replay.startReplay(() => {
            this.audio.playReplayTransition(false);
            this.cameraController.setMode('batting');
            this.eventBus.emit('replay:state', { active: false });
            this._advanceAfterResult();
          });
          if (started) {
            this.eventBus.emit('replay:state', { active: true });
          } else {
            this._advanceAfterResult();
          }
        }
        return;
      }

      if (this.replay.isPlaying()) {
        this.replay.update(dt, this.ball, this.cameraController);
        return;
      }

      if (this.ball.active && (this.ball.isHit || this.ball.stumpsHit)) {
        this.ball.update(dt);
      }
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) {
        this._advanceAfterResult();
      }
    }
  }
}
