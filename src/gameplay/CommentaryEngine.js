import { EXTRA_TYPES } from '../core/constants.js';

function pick(list) {
  return list[Math.floor(Math.random() * list.length)];
}

/**
 * Dedicated ball-by-ball cricket commentary generator.
 * Produces varied, authentic commentary lines for runs (0,1,2,3,4,6),
 * wickets, wides, no-balls, free hits, and match results.
 */
export class CommentaryEngine {
  constructor() {
    this.log = [];
  }

  reset() {
    this.log = [];
  }

  generate({
    runs = 0,
    isWicket = false,
    dismissal = '',
    extra = EXTRA_TYPES.NONE,
    isFreeHit = false,
    shotLabel = '',
    deliveryLabel = '',
    speedKmh = 0,
    shotSpeedKmh = 0,
    overBall = '0.0',
    token = '•',
    kind = 'dot',
  }) {
    const shot = shotLabel || 'shot';
    const dName = deliveryLabel || 'delivery';
    const pace = speedKmh > 0 ? `${speedKmh} km/h` : '';
    const exit = shotSpeedKmh > 0 ? `${shotSpeedKmh} km/h` : '';
    let text = '';

    if (extra === EXTRA_TYPES.WIDE) {
      text = pick([
        `Wide! Strays outside the tramline at ${pace}. Extra run added, ball to be re-bowled.`,
        `Called wide by the umpire! Way off target—plus 1 extra, doesn't count as a legal ball.`,
        `Drifts too wide of the stumps. Penalty run awarded and the bowler reloads.`,
      ]);
    } else if (extra === EXTRA_TYPES.NO_BALL) {
      if (runs === 6) {
        text = `NO-BALL AND SIX! Smashed ${shot} into the night sky off an overstep! +${runs + 1} total & Free Hit coming up!`;
      } else if (runs === 4) {
        text = `NO-BALL, FOUR! Punched away with a crisp ${shot}! +${runs + 1} runs and a Free Hit next ball!`;
      } else if (runs > 0) {
        text = `No-ball called! ${runs} run${runs === 1 ? '' : 's'} taken off the bat plus the penalty—Free Hit up next!`;
      } else {
        text = `No-ball! Bowler overstepped the popping crease. +1 extra and a Free Hit awarded!`;
      }
    } else if (isWicket) {
      if (dismissal === 'caught') {
        text = pick([
          `OUT! Caught cleanly in the deep! Top-edged that ${shot} straight to the fielder.`,
          `WICKET! Taken in the field off the ${dName.toLowerCase()}—crucial breakthrough!`,
        ]);
      } else {
        text = pick([
          `BOWLED HIM! Shatters the stumps at ${pace}! Right through the gate!`,
          `TIMBER! Flying bails under the floodlights—clean bowled by a sharp ${dName.toLowerCase()}!`,
        ]);
      }
    } else if (runs === 6) {
      text = pick([
        `MASSIVE SIX! Monstrous ${shot}${exit ? ` at ${exit}` : ''}—clears the rope by a mile!`,
        `INTO THE STANDS! Pure middle-of-the-bat ${shot} sends the crowd wild!`,
        `SIX! Effortless timing against the ${pace} ${dName.toLowerCase()}!`,
      ]);
    } else if (runs === 4) {
      text = pick([
        `FOUR! Pierces the gap with a textbook ${shot}${exit ? ` (${exit})` : ''}!`,
        `CRACKING BOUNDARY! Races across the lush turf right into the LED boards!`,
        `FOUR! Dispatched cleanly off the ${dName.toLowerCase()}!`,
      ]);
    } else if (runs === 3) {
      text = `Three runs! Deep into the outfield off the ${shot}—sharp running between the wickets!`;
    } else if (runs === 2) {
      text = `Two runs! Placed nicely with a ${shot}, comfortably back for the second.`;
    } else if (runs === 1) {
      text = pick([
        `Single taken! Tucked away off the ${shot} to keep the scoreboard ticking.`,
        `One run—rotated cleanly against the ${pace} delivery.`,
      ]);
    } else if (isFreeHit) {
      text = `Free Hit dot ball! Survived with a swing and a miss—no damage done off the extra chance.`;
    } else {
      text = pick([
        `Dot ball. Tight ${dName.toLowerCase()} beats the outside edge through to the keeper.`,
        `No run! Great discipline from the bowler at ${pace}—pressure building.`,
        `Solid dot. Swung early and missed through to the gloves.`,
      ]);
    }

    const entry = {
      overBall,
      token,
      text,
      kind,
      extra,
      runs,
      isWicket,
    };
    this.log.push(entry);
    return entry;
  }

  getMatchResultLine(summary) {
    if (summary.result === 'WON') {
      return `What a finish! Chased down ${summary.target} with ${summary.ballsLeft} legal ball${summary.ballsLeft === 1 ? '' : 's'} to spare!`;
    }
    if (summary.result === 'TIED') {
      return `Scores level at ${summary.runs}! A thrilling tie under the stadium lights!`;
    }
    return `Brave effort, finishing ${summary.runsNeeded - 1} run${summary.runsNeeded - 1 === 1 ? '' : 's'} short of tying and ${summary.runsNeeded} short of victory.`;
  }

  getLog() {
    return [...this.log];
  }
}
