'use strict';

/**
 * The plan lint's findings on an item's own check, the `finalize_check` its planner wrote
 * (run-plan-lint.cjs): words an npm script is handed, a `git grep` on a path that holds no file, and one
 * that skips a file the item adds. What makes each of them green or red for nothing, and what is left
 * unread, stands in run-check-form.cjs. Each finding says what to write instead.
 *
 * It holds the planner's line alone. A check the host gives per path, `verification.item_checks`, is no
 * part of a plan: it runs for items of every intent, so no item's files say what it should read.
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const { handedOn, lostPaths, skippedFiles } = require('./run-check-form.cjs');

/**
 * The findings on `check` of an item that owns `own`. `upstream` is what the open items it depends on own:
 * a path one of them has yet to make is no slip, and a file one of them may make is tracked by the time
 * this item is built.
 */
function checkFindings(tree, id, check, own, upstream) {
  const findings = [];
  const handed = handedOn(tree, check);
  if (handed) {
    findings.push(`hands \`${handed.words}\` to the npm script \`${handed.script}\` as arguments; the flow reads the exit code alone, ` +
      'so write the command alone, or its arguments after --');
  }
  const lost = lostPaths(tree, check, [...own, ...upstream]);
  if (lost.length > 0) {
    findings.push(`has a git grep on ${lost.join(', ')}, where git reads no file (none is there, or git ignores it), so it finds nothing there whatever the code says; ` +
      'a word that must be gone reads `! git grep --untracked -n <word> -- <path>`, and a path that must be gone `test ! -e <path>`');
  }
  const adds = own.filter((entry) => !/[*?[]/.test(entry) && !fs.existsSync(path.join(tree, entry)) && !lib.ownedBy(entry, upstream, tree));
  const skipped = skippedFiles(tree, check, adds);
  if (skipped.length > 0) {
    findings.push(`has a git grep without --untracked over ${skipped.join(', ')}, which ${id} adds: ` +
      'verify-item runs before the commit, and git skips a file it does not track');
  }
  return findings.map((finding) => `${id}: its own finalize_check ${finding}`);
}

module.exports = { checkFindings };
