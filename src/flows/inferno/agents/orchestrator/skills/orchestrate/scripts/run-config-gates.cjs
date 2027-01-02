'use strict';

/**
 * The config keys the gate, ship and verify-item read beside the lanes: `verification.merge_slot`, whether
 * a merge waits its turn in the slot across worktrees, `verification.ship_cleanup`, the host's
 * one shell command ship runs once a shipped worktree is gone, `verification.ship_runs`, the globs
 * whose fold ship answers itself (run-ship-runs.cjs), `verification.run_config`, the config a run reads when
 * no call named one, a path in the run's tree (run-config-record.cjs), read from the project's own config alone, so a
 * file a run names inherits none and one it holds sends nobody on, `verification.session`, the host
 * session the checks of one integrate or gate share (run-check-session.cjs), `verification.groups`, the
 * commands that run side by side (run-check-groups.cjs), `verification.refused`,
 * the line the host's wrapper prints when it ran nothing (run-check-refused.cjs), `verification.waited`,
 * the line it prints while it waits its turn (run-journal.cjs), `verification.run`
 * and `verification.wrapped`, the wrapper an item's own check runs through and the other spellings of
 * a check already wrapped (run-item-check.cjs, read as `mutate.run` is), `verification.item_checks`,
 * the host's checks verify-item adds for an item whose change reaches their paths (the same file),
 * `verification.rewrites`,
 * the paths a check writes itself with the bytes they hold, and `review.outside`,
 * the globs whose folded changes keep the intent review current where the intent never touched the
 * file, such as a knowledge base the base branch syncs; `["**"]` binds the review to the files the
 * intent changed (run-intent-fold.cjs), and `review.external`, the paths an external proof of an
 * item criterion binds: `scope`, a glob list, less `except`, a glob list (run-criterion-proofs.cjs),
 * `review.explain`, the `language` a reviewer explains each new finding to the owner in, with the host's own
 * writing `rules` for it, a path in the tree (run-review-explain.cjs), `review.follow_ups`, the file of the tree an
 * intent review puts a note of low harm in for a later plan (run-review-notes.cjs), `review.reader_lines`, the lines
 * of a change one reader of a lens takes before the item gets more of them (run-review-cut.cjs), `review.disk_reserve_gb`,
 * what the copies reviewers read in leave free of their disk (run-review-room.cjs),
 * and `delivery.landings`, the globs of the branches whose merge into a run is a fold beside the
 * base's (run-landing.cjs), read from the project's own config alone, so no --config file inherits it.
 *
 * It sits apart from run-lib.cjs, as run-lane-config.cjs does, so the config reader validates
 * and inherits both keys and every reader asks one place for their values. The YAML reader has
 * no booleans, so `merge_slot` is read as `true` or `false`, bare or quoted.
 */

const fs = require('fs');
const path = require('path');

const { RunError } = require('./run-error.cjs');
const { validateRefused } = require('./run-check-refused.cjs');
const { validateWrapper } = require('./run-mutate-host.cjs');

const isMap = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const BOOLEANS = [true, false, 'true', 'false'];

const globList = (value) => Array.isArray(value) && value.length > 0 &&
  value.every((glob) => typeof glob === 'string' && glob.trim().length > 0);
const command = (value) => typeof value === 'string' && value.trim().length > 0;
/** One file inside a tree by its path from the top. The YAML reader hands over a number, a boolean and a null as their text, and none of them is a path. */
const pathInTree = (value) => command(value) && !/^(?:[\d.]+|true|false|null|~)$/i.test(value) && !path.isAbsolute(value) &&
  !['.', '..'].includes(path.normalize(value).split(path.sep)[0]);
/** The lines one reader of a lens takes: without the key, and the least and the most the key holds. */
const READER_LINES = { standard: 500, least: 200, most: 10000 };
/** The GB of a disk the copies of reviewers leave free, in the same way. */
const DISK_RESERVE = { standard: 10, least: 1, most: 1000 };
const within = (value, { least, most }) => typeof value === 'string' && /^\d+$/.test(value) && Number(value) >= least && Number(value) <= most;
/** The configs whose verification.base_scoped a --config file took from the project config, which may name commands it does not run. */
const inheritedScoped = new WeakSet();
/** The same for verification.groups. */
const inheritedGroups = new WeakSet();
/** The file each validated config was read from, so a proof read for it is keyed as the call that selected it keys one. */
const sources = new WeakMap();

function validateGates(config, file) {
  sources.set(config, file);
  const verification = isMap(config.verification) ? config.verification : {};
  if (verification.merge_slot !== undefined && !BOOLEANS.includes(verification.merge_slot)) {
    throw new RunError(
      `verification.merge_slot in ${file} must be true or false: "merge_slot: true" under verification:.`,
      'BAD_CONFIG'
    );
  }
  if (verification.ship_cleanup !== undefined && !command(verification.ship_cleanup)) {
    throw new RunError(
      `verification.ship_cleanup in ${file} must be one shell command: "ship_cleanup: \\"<command>\\"" under verification:.`,
      'BAD_CONFIG'
    );
  }
  if (verification.ship_runs !== undefined && !globList(verification.ship_runs)) {
    throw new RunError(
      `verification.ship_runs in ${file} must be a list of path globs, each one not empty: "ship_runs: [\\"wiki/**\\"]" under verification:.`,
      'BAD_CONFIG'
    );
  }
  if (verification.run_config !== undefined && !pathInTree(verification.run_config)) {
    throw new RunError(
      `verification.run_config in ${file} must be one path of a file inside the run's tree: "run_config: .specs-inferno/config.run.yaml" under verification:.`,
      'BAD_CONFIG'
    );
  }
  // Required here: run-check-session.cjs loads run-lib.cjs, which loads this file.
  require('./run-check-session.cjs').validateChecks(verification, file);
  validateRefused(verification, file);
  require('./run-journal.cjs').validateWaited(verification, file);
  validateWrapper(verification, 'verification', file);
  validateBaseScoped(verification, file, inheritedScoped.has(config));
  validateGroups(verification, file, inheritedGroups.has(config));
  validateRewrites(verification.rewrites, file);
  validateItemChecks(verification.item_checks, file);
  const review = isMap(config.review) ? config.review : {};
  if (review.outside !== undefined && !globList(review.outside)) {
    throw new RunError(
      `review.outside in ${file} must be a list of path globs, each one not empty: ` +
        '"outside: [\\"wiki/**\\"]" under review:.',
      'BAD_CONFIG'
    );
  }
  validateExternal(review.external, file);
  validateExplain(review.explain, file);
  if (review.follow_ups !== undefined && !pathInTree(review.follow_ups)) {
    throw new RunError(
      `review.follow_ups in ${file} must be one path of a file inside the tree: "follow_ups: docs/FOLLOW-UPS.md" under review:.`,
      'BAD_CONFIG'
    );
  }
  for (const [key, range] of [['reader_lines', READER_LINES], ['disk_reserve_gb', DISK_RESERVE]]) {
    if (review[key] === undefined || within(review[key], range)) continue;
    throw new RunError(
      `review.${key} in ${file} must be a whole number from ${range.least} to ${range.most}: "${key}: ${range.standard}" under review:.`,
      'BAD_CONFIG'
    );
  }
  landings(config, file);
}

/** `review.explain` is a map of `language` and optionally `rules`, one path, and nothing else; the dispatch that names the path looks for its file. */
function validateExplain(value, file) {
  if (value === undefined) return;
  const shaped = isMap(value) && command(value.language) && (value.rules === undefined || command(value.rules)) &&
    Object.keys(value).every((key) => key === 'language' || key === 'rules');
  if (shaped) return;
  throw new RunError(
    `review.explain in ${file} must be a map of language, the language of the reader, and optionally rules, the path of the host's own writing rules in the tree: ` +
      '"explain:" under review:, then "language: Dutch" and "rules: docs/REVIEW-EXPLAINED.md" under it.',
    'BAD_CONFIG'
  );
}

/** `review.external` is a map of `scope`, a glob list, and optionally `except`, a glob list, and nothing else. */
function validateExternal(value, file) {
  if (value === undefined) return;
  const keys = isMap(value) ? Object.keys(value) : [];
  const shaped = isMap(value) && globList(value.scope) && (value.except === undefined || globList(value.except)) &&
    keys.every((key) => key === 'scope' || key === 'except');
  if (!shaped) {
    throw new RunError(
      `review.external in ${file} must be a map of scope, a list of path globs, and optionally except, a list of path globs: ` +
        '"external:" under review:, then "scope: [\"src/**\"]" and "except: [\"src/**/*.test.ts\"]" under it.',
      'BAD_CONFIG'
    );
  }
}

/**
 * `worktree.review_without` is a list of globs, the tracked folders a review's copy is checked out without
 * (run-review-sparse.cjs). The section is inherited whole, so `file` is the config that holds it.
 */
function validateReviewWithout(config, file) {
  const value = isMap(config.worktree) ? config.worktree.review_without : undefined;
  if (value === undefined || globList(value)) return;
  throw new RunError(
    `worktree.review_without in ${file} must be a list of path globs, each one not empty: "review_without: [\\"media/**\\"]" under worktree:.`,
    'BAD_CONFIG'
  );
}

/** The globs a review's copy is checked out without, or none. */
const reviewWithout = (config) => (isMap(config.worktree) && config.worktree.review_without) || [];

/** A --config file inherits each verification key here, review.outside, review.external, review.explain, review.follow_ups, review.reader_lines and review.disk_reserve_gb from the project config when it sets none. */
function inheritGates(config, defaults) {
  const keys = [['verification', 'merge_slot'], ['verification', 'ship_cleanup'], ['verification', 'session'], ['verification', 'refused'],
    ['verification', 'ship_runs'],
    ['verification', 'refused_exit'],
    ['verification', 'waited'],
    ['verification', 'base_scoped'],
    ['verification', 'groups'],
    ['verification', 'rewrites'],
    ['verification', 'item_checks'],
    ['review', 'explain'], ['review', 'follow_ups'], ['review', 'reader_lines'], ['review', 'disk_reserve_gb'],
    ['verification', 'run'], ['verification', 'wrapped'], ['review', 'outside'], ['review', 'external']];
  for (const [section, key] of keys) {
    const from = defaults[section];
    if (!isMap(from) || from[key] === undefined) continue;
    if (config[section] === undefined) config[section] = {};
    const own = config[section];
    if (isMap(own) && own[key] === undefined) own[key] = from[key];
    if (key === 'base_scoped' && own[key] === from[key]) inheritedScoped.add(config);
    if (key === 'groups' && own[key] === from[key]) inheritedGroups.add(config);
  }
}

/**
 * `verification.base_scoped`: the commands whose verdict reads the merge base, such as a ratchet that
 * counts the head against the base, so their proof is keyed by the merge base too (run-proofs.cjs).
 * An entry names a command of `verification.finalize` or `verification.integrate` verbatim, as a
 * `finalize_scopes` key does; an inherited list is not held to the --config file's own commands.
 */
function validateBaseScoped(verification, file, inherited) {
  const value = verification.base_scoped;
  if (value === undefined) return;
  if (!globList(value)) {
    throw new RunError(
      `verification.base_scoped in ${file} must be a list of commands, each one not empty: "base_scoped: [\\"<command>\\"]" under verification:.`,
      'BAD_CONFIG'
    );
  }
  const ran = [...(verification.finalize || []), ...(verification.integrate || [])];
  const stray = inherited ? undefined : value.find((entry) => !ran.includes(entry));
  if (stray !== undefined) {
    throw new RunError(
      `verification.base_scoped "${stray}" in ${file} names no command in verification.finalize or verification.integrate: list one verbatim or remove it.`,
      'BAD_CONFIG'
    );
  }
}

const GROUP = /^[A-Za-z0-9][\w.-]*$/;

/**
 * `verification.groups`: a map from a group's name to the commands that run in it, one after another
 * and beside the other groups (run-check-groups.cjs). An entry names a command of `verification.finalize`
 * or `verification.integrate` verbatim, and one command stands in one group, since it runs once. An
 * inherited map is not held to the --config file's own commands, as `base_scoped` is not.
 */
function validateGroups(verification, file, inherited) {
  const value = verification.groups;
  if (value === undefined) return;
  const groups = isMap(value) ? Object.entries(value) : [];
  if (groups.length === 0 || !groups.every(([name, commands]) => GROUP.test(name) && globList(commands))) {
    throw new RunError(
      `verification.groups in ${file} must be a map from a group's name, of letters, digits, dots, dashes and underscores, to a list of commands, ` +
        'each one not empty: "groups:" under verification:, then "rust: [\"<command>\"]" under it.',
      'BAD_CONFIG'
    );
  }
  const owner = new Map();
  for (const [name, commands] of groups) {
    for (const entry of commands) {
      if (owner.has(entry)) {
        throw new RunError(`verification.groups in ${file} names "${entry}" twice, in ${owner.get(entry)} and in ${name}: a command belongs to one group.`, 'BAD_CONFIG');
      }
      owner.set(entry, name);
    }
  }
  const ran = [...(verification.finalize || []), ...(verification.integrate || [])];
  const stray = inherited ? undefined : [...owner.keys()].find((entry) => !ran.includes(entry));
  if (stray !== undefined) {
    throw new RunError(
      `verification.groups "${stray}" in ${file} names no command in verification.finalize or verification.integrate: list one verbatim or remove it.`,
      'BAD_CONFIG'
    );
  }
}

/** The groups of the config, each a list of commands by its name, or none. */
function groupsOf(config) {
  return (isMap(config.verification) && config.verification.groups) || {};
}

/** The commands whose proof is keyed by the merge base, or none. */
function baseScoped(config) {
  return (isMap(config.verification) && config.verification.base_scoped) || [];
}

/**
 * `verification.rewrites`: a map from a command, a lane's name or an item's `finalize_check` to the
 * globs of the paths it writes with the bytes they already hold, as `npm install` writes its lock
 * file anew on each run. A file written while a check ran voids its green (run-proofs.cjs), so
 * without the key such a check never proves anything. No key is held to a list of the config, since
 * an item's check stands in its work item.
 */
function validateRewrites(value, file) {
  if (value === undefined || (isMap(value) && Object.values(value).every(globList))) return;
  throw new RunError(
    `verification.rewrites in ${file} must be a map from a command, a lane or an item's check to a list of path globs, none blank: ` +
      '"npm install": ["package-lock.json"] under rewrites:.',
    'BAD_CONFIG'
  );
}

/** The globs `name`, a command, a lane or an item's check, writes with the bytes they hold, or none. */
function rewritesOf(config, name) {
  return (isMap(config.verification) && isMap(config.verification.rewrites) && config.verification.rewrites[name]) || [];
}

/**
 * `verification.item_checks`: the host's checks verify-item runs beside an item's own, each for an
 * item whose change holds a path its globs match (run-item-check.cjs): a list of maps of `paths`, a
 * glob list, and `check`, one shell command, and nothing else. The YAML reader reads an inline list
 * of maps as strings, so the list is a block list. An empty one runs none, which is how a --config
 * file leaves the project's out.
 */
function validateItemChecks(value, file) {
  const shaped = (entry) => globList(entry.paths) && command(entry.check) &&
    Object.keys(entry).every((key) => key === 'paths' || key === 'check');
  if (value === undefined || (Array.isArray(value) && value.every(shaped))) return;
  throw new RunError(
    `verification.item_checks in ${file} must be a block list, each entry a map of paths, a list of path globs, and check, one shell command, ` +
      'and nothing else: "- paths: [\"src/**\"]" and "check: \"<command>\"" below it, under item_checks:.',
    'BAD_CONFIG'
  );
}

/** The checks the host adds per path, `{ paths, check }` each, or none. */
function itemChecks(config) {
  return (isMap(config.verification) && config.verification.item_checks) || [];
}

/** The file `config` was read from (lib.readConfig validates it here), or undefined for one built in code. */
const configFile = (config) => sources.get(config);

/** A copy of `config` with the keys of `extra` beside its own, still the config of the file it was read from. */
function configWith(config, extra) {
  const copy = { ...config, ...extra };
  if (sources.has(config)) sources.set(copy, sources.get(config));
  return copy;
}

/** True only when the config turns the merge slot on. */
function mergeSlot(config) {
  const value = isMap(config.verification) ? config.verification.merge_slot : undefined;
  return value === true || value === 'true';
}

/** The host's ship cleanup command, trimmed, or null when the config sets none. */
function shipCleanup(config) {
  const value = isMap(config.verification) ? config.verification.ship_cleanup : undefined;
  return command(value) ? value.trim() : null;
}

/** The globs whose fold ship answers itself by running what it left without a proof, or none. */
function shipRuns(config) {
  return (isMap(config.verification) && config.verification.ship_runs) || [];
}

/** The config a run reads when no call named one, a path in the run's tree, or null when the host names none, or no path. */
function runConfig(config) {
  const value = isMap(config.verification) ? config.verification.run_config : undefined;
  return pathInTree(value) ? value : null;
}

/** The globs whose base-side changes keep the intent review current where the intent never touched the file, or none. */
function reviewOutside(config) {
  const value = isMap(config.review) ? config.review.outside : undefined;
  return globList(value) ? [...value] : [];
}

/** The globs of the branches a run folds in before the base holds them (run-landing.cjs), or none. Any other value is refused against `file`. */
function landings(config, file) {
  const value = isMap(config.delivery) ? config.delivery.landings : undefined;
  if (value === undefined) return [];
  if (globList(value)) return value;
  throw new RunError(
    `delivery.landings in ${file} must be a list of branch globs, each one not empty: "landings: [\\"landing/**\\"]" under delivery:.`,
    'BAD_CONFIG'
  );
}

/** The paths an external proof binds: the key's scope less its except, or every path when it is unset. */
function reviewExternal(config) {
  const value = isMap(config.review) ? config.review.external : undefined;
  if (!isMap(value) || !globList(value.scope)) return { scope: ['**'], except: [] };
  return { scope: [...value.scope], except: globList(value.except) ? [...value.except] : [] };
}

/** What a reviewer explains a new finding in and by, `{ language, rules }`, or null when the host asks for none. */
const reviewExplain = (config) => (isMap(config.review) && config.review.explain) || null;

/** The file of the tree that takes a note put off for a later plan, or null when the host names none. */
const reviewFollowUps = (config) => (isMap(config) && isMap(config.review) && config.review.follow_ups) || null;
/** That file where the tree holds it, for who plans the next item on the same facts, or null. */
const heldFollowUps = (tree, config) => [reviewFollowUps(config)].find((file) => file && fs.existsSync(path.join(tree, file))) || null;

/** The lines of a change, with a tenth of the words of its spec, that one reader of a lens takes. */
const reviewReaderLines = (config) => Number((isMap(config) && isMap(config.review) && config.review.reader_lines) || READER_LINES.standard);

/** The GB of its disk a print of a reviewer's copy leaves free. */
const reviewDiskReserve = (config) => Number((isMap(config) && isMap(config.review) && config.review.disk_reserve_gb) || DISK_RESERVE.standard);

module.exports = {
  baseScoped, configFile, configWith, inheritGates, mergeSlot, reviewExternal, reviewOutside, rewritesOf, shipCleanup, shipRuns, validateGates,
  groupsOf, itemChecks,
  reviewDiskReserve,
  reviewExplain,
  heldFollowUps, reviewFollowUps,
  reviewReaderLines,
  runConfig,
  landings,
  reviewWithout,
  validateReviewWithout,
};
