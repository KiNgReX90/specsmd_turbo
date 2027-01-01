'use strict';

/**
 * When a rule started on this host, as the installer recorded it in `flow.lock`.
 *
 * A rule that holds back work its host completed or captured without it starts per host, at
 * the first install of a flow that carries it. The flow declares the rule in
 * `flow-rules.json`, the installer stamps the moment into the lock, and every later install
 * carries it forward. Whoever enforces the rule reads the moment here.
 */

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

/** Where the host's install record sits, relative to a checkout. */
const LOCK = path.join('.specsmd', 'inferno', 'flow.lock');

/**
 * The checkout whose flow.lock holds the cutover: the primary one, where the installer writes
 * it. An intent worktree cut before the lock was committed, or beside a lock left untracked,
 * has none of its own. Git names the primary as the parent of the common `.git` dir. A tree
 * outside git, or one whose common dir is bare, is read as it stands.
 */
function primaryCheckout(root) {
  const result = spawnSync('git', ['rev-parse', '--show-toplevel', '--git-common-dir'], { cwd: root, encoding: 'utf8' });
  const [top, common] = result.status === 0 ? result.stdout.trim().split('\n') : [];
  if (!top || !common || fs.realpathSync(top) !== fs.realpathSync(root)) return root;
  const dir = path.resolve(root, common);
  return path.basename(dir) === '.git' ? path.dirname(dir) : root;
}

/** What the lock in `dir` holds, or nothing for one that is gone or does not read. */
function lockIn(dir) {
  try {
    return JSON.parse(fs.readFileSync(path.join(dir, LOCK), 'utf8')) || {};
  } catch (error) {
    return {};
  }
}

/** The moment the lock in `dir` records for `rule`, in milliseconds, or null when it holds none. */
function lockRule(dir, rule) {
  const { rules } = lockIn(dir);
  const since = Date.parse((rules && rules[rule]) || '');
  return Number.isNaN(since) ? null : since;
}

/** The version of the flow the lock in `dir` was written for, as the installer wrote it; a text that is no version where it holds none. */
const lockVersion = (dir) => String(lockIn(dir).version);

/** When `rule` started on the host `root` belongs to, or null when its lock records none. */
function ruleSince(root, rule) {
  return lockRule(primaryCheckout(root), rule);
}

module.exports = { LOCK, lockRule, lockVersion, primaryCheckout, ruleSince };
