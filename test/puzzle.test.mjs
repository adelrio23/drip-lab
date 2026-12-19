import assert from 'node:assert/strict';
import {
  TOTAL_CAMPAIGN_LEVELS,
  applyPour,
  cloneVials,
  getCampaignLevel,
  getDailyLevel,
  isSolved,
  solveLevel,
} from '../src/puzzle.js';

const t0 = Date.now();
console.log('Verifying Drip Lab campaign levels 1..' + TOTAL_CAMPAIGN_LEVELS + ' + 14 Daily Alchemy seeds...');

function verifyReplay(label, level) {
  const sol = solveLevel(level.vials, 18000);
  assert.equal(sol.solved, true, label + ' must be solvable');
  assert.ok(sol.moves.length > 0, label + ' must require at least 1 move');

  const board = cloneVials(level.vials);
  const initialCatalysts = board.filter((v) => v.catalystActive).length;
  const initialSealed = board.filter((v) => v.sealed).length;
  let catalystTriggers = 0;
  let uncorkedTotal = 0;

  for (const [from, to] of sol.moves) {
    const res = applyPour(board, from, to);
    assert.ok(res, label + ' replay move [' + from + ' -> ' + to + '] must be legal');
    if (res.catalystTriggered) catalystTriggers++;
    uncorkedTotal += res.uncorkedIndices.length;
  }

  assert.equal(isSolved(board), true, label + ' must reach solved state after replay');
  assert.equal(catalystTriggers, initialCatalysts, label + ' must trigger all Catalyst Rings');
  assert.equal(uncorkedTotal, initialSealed, label + ' must uncork all Sealed Mystery Flasks');
  return sol.moves.length;
}

let minMoves = Infinity;
let maxMoves = 0;
for (let n = 1; n <= TOTAL_CAMPAIGN_LEVELS; n++) {
  const lvl = getCampaignLevel(n);
  const m = verifyReplay('Campaign #' + n, lvl);
  minMoves = Math.min(minMoves, m);
  maxMoves = Math.max(maxMoves, m);
}

for (let d = 0; d < 14; d++) {
  const daily = getDailyLevel(d);
  verifyReplay('Daily +' + d + ' (' + daily.dailyKey + ')', daily);
}

const ms = Date.now() - t0;
console.log('PASS: ' + TOTAL_CAMPAIGN_LEVELS + '/' + TOTAL_CAMPAIGN_LEVELS + ' campaign levels + 14/14 daily seeds verified solvable & replay-checked in ' + ms + 'ms (moves range: ' + minMoves + '..' + maxMoves + ').');
