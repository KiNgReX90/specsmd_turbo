'use strict';

/**
 * Whether the scouts of a statement go out at all: for a new intent alone.
 *
 * One scout is the least a statement gets, and a plain sentence can reach a large part of a large tree, so a one-label fix
 * that named a big folder paid for as many scouts as an intent. The planner tells the two apart, by the triage its own text
 * holds, before it reads the code. This module takes that verdict and judges nothing itself: `direct` sends nobody, an
 * `intent` names the letter of the criterion that makes it one, as its ledger comment does (state-criterion.cjs), and a call
 * without a verdict says who gives it.
 *
 * A new item of a claimed intent is planned in the run tree of that intent, by the brief and the specs it already has. There
 * nobody goes out whatever the verdict says.
 */

const lib = require('./run-lib.cjs');
const { scoutPlanCall } = require('./run-call.cjs');
const { ITEM_BRANCH } = require('./run-landing.cjs');
const { intentOf } = require('./run-worktrees.cjs');
const { CRITERIA, namedCriteria } = require('./state-criterion.cjs');

/** The verdict the planner's `Triage:` line opens with, and what follows it. */
const VERDICT = /^\s*(?:Triage:\s*)?(direct|intent)\b[\s,:]*(?:because\b[\s,:]*)?([\s\S]*)$/i;

/** The claimed intent whose run tree `tree` is, by the run branch it stands on or the branch of one of its items, or null. */
function claimedIn(tree) {
  const branch = lib.currentBranch(tree);
  return intentOf(branch) || (branch.startsWith(ITEM_BRANCH) ? branch.slice(ITEM_BRANCH.length).split('/')[0] : null);
}

const none = (why, ...more) => ({ exit: 0, payload: { ok: true, scouts: [], why }, out: [`no scouts: ${why}`, ...more] });

/** The answer of a call that sends no scout, or null where `triage` names an intent. */
function withoutScouts(tree, triage) {
  const claimed = claimedIn(tree);
  if (claimed) {
    return none(`this is the run tree of ${claimed}, and the planner takes a new item of a claimed intent as it stands`,
      'a new intent is planned in a checkout of the branch it ships into');
  }
  if (!triage) {
    return {
      exit: 3,
      payload: { ok: false, owed: 'triage' },
      out: ['no scouts yet: the planner triages the statement first, and a direct build gets none', `then, for an intent alone, ${scoutPlanCall(tree)} sends them`],
    };
  }
  const [, verdict, reason] = VERDICT.exec(triage) || [null, '', ''];
  if (verdict.toLowerCase() === 'direct') return none('the triage calls it a direct build, whose few files the planner reads itself');
  if (verdict && namedCriteria(reason).letters.length > 0) return null;
  throw new lib.RunError(`the triage "${triage}" names no criterion that makes an intent: ${Object.entries(CRITERIA).map(([letter, text]) => `(${letter}) ${text}`).join(', ')}. ` +
    'Pass the one the planner named, --triage "intent (<letter>)", or --triage direct where none holds', 'NO_CRITERION');
}

module.exports = { withoutScouts };
