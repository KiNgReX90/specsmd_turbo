'use strict';

/**
 * Which checks `run.cjs verify-item` runs and where: an item's own, its `finalize_check`, and the
 * host's `verification.item_checks` its change reaches (run-item-proof.cjs).
 *
 * An entry of `verification.item_checks` names `paths`, globs, and a `check`, which runs at every
 * verify-item whose change holds a path they match, one outside the item's ownership too, since the
 * item changed it. A host guard that knows what it covers then runs before the item commits, an item
 * without a `finalize_check` included, and `["**"]` with one command of the host's own leaves the
 * choice to that command. The added checks run after the items' own and as they do, each command
 * once, for every item of the call: a red one is every item's red.
 *
 * An item's own check whose `git grep` names a path that holds no file is not run (run-check-form.cjs).
 * The plan lint asked the same of the plan, but a build may move or delete the path since, and the
 * check would be green over nothing. It is the item's red, as a failed check is, and its line says that
 * the spec's line needs correcting. A check of the host's own runs as the host wrote it.
 *
 * Without `verification.run` each check runs in the tree through lib.runShell, as it always did:
 * no host session and no refused reading, whatever else the config sets.
 *
 * With it the check is placed as `mutate.run` places a mutant's test (run-mutate-host.cjs): a bare
 * check goes through the host's wrapper, the tree and the check one single-quoted shell word each,
 * and one that already starts with the wrapper's own words, or that `verification.wrapped` marks,
 * runs as written, and neither takes a seat on this machine's build wrapper, as a mutant's test
 * through `mutate.run` takes none. The placed checks then run as integrate's commands do, through `checkRounds`
 * (run-check-session.cjs): the checks of one verify-item, a batch's too, share one
 * `verification.session` where its match reaches them, as the commands of one integrate do, and a
 * session runs a placed check bare. A check the wrapper refused (`verification.refused`,
 * run-check-refused.cjs) runs once more, in a fresh session where it has one; refused twice it is
 * no verdict, and verify-item writes no proof. Before its checks, verify-item with the key closes
 * each session a killed integrate, gate or verify-item left open in the tree (`closeLeft`), as
 * integrate and the gate do; without the key it closes none.
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const { stateDir } = require('./run-state-dir.cjs');
const { checkRounds, closeLeft } = require('./run-check-session.cjs');
const { readRun } = require('./run-check-refused.cjs');
const { reach } = require('./run-host-session.cjs');
const { commandOf, startsWrapped, wrapperOf } = require('./run-mutate-host.cjs');
const { proving } = require('./run-real-app-prove.cjs');
const { itemChecks } = require('./run-config-gates.cjs');
const { lostPaths } = require('./run-check-form.cjs');

/**
 * Whether verify-item sends `check` to a machine, on a host with `verification.run`: the wrapper takes it,
 * and where the host has a session, its `match` reaches the placed check or the check itself names the
 * wrapper. A placed one that `match` leaves out runs here, as the key says of every command it does not reach.
 */
function sentAway(tree, config, check) {
  const wrapper = wrapperOf(config.verification);
  const { session } = config.verification;
  return !session || startsWrapped(wrapper, String(check)) || reach(new RegExp(session.match), commandOf({ run: wrapper }, tree, String(check))) !== null;
}

/** What `log` holds from byte `from` on: every run, here or in a session, writes its log. */
const readFrom = (log, from) => fs.readFileSync(log).subarray(from).toString('utf8');

/**
 * The checks of one verify-item in the order they run, `{ item, check }` for each item's own, then
 * `{ item, check, paths, items }` for each `verification.item_checks` entry that matches a path of
 * `touched`, the change under proof, whose command no check before it runs: `items` every item of
 * the call, and `item` a name of its own, which no item id is, since a check's log and its place in
 * a session go by that name.
 */
function checksOf(config, items, touched) {
  const own = items.filter((entry) => entry.spec.manifest.finalize_check).map((entry) => ({ item: entry.id, check: entry.spec.manifest.finalize_check }));
  const added = itemChecks(config).map((entry, at) => ({ ...entry, item: `item_checks-${at + 1}`, items: items.map((one) => one.id) }))
    .filter((entry) => touched.some((file) => lib.matchesAny(file, entry.paths)));
  return [...own, ...added].filter((one, at, all) => !one.paths || all.findIndex((other) => other.check === one.check) === at);
}

/**
 * Run each of `checks` (`checksOf`) in `tree`, its log `verify-<item>-<stamp>.log` in the
 * tree's folder (run-state-dir.cjs). Returns `runs`,
 * one per check in order, `{ item, items, command, run, output, line }`: `command` the check as it ran,
 * `run` as the shell returned it, `output` what that run wrote to its log, and `line` the refusal
 * line of a check the wrapper refused twice, else null; `left`, the lines of closing the sessions
 * a killed run left, to print first; and `notes`, the lines a session's close left. An item's own check
 * with a lost path is not run: its `run` has no exit code and names the paths under `lost`.
 */
function runItemChecks(tree, config, checks) {
  const lost = new Map(checks.filter((one) => !one.items).map((one) => [one, lostPaths(tree, String(one.check))]).filter(([, paths]) => paths.length > 0));
  const { runs, ...rest } = runChecks(tree, config, checks.filter((one) => !lost.has(one)));
  const notRun = (one) => ({ item: one.item, command: one.check, output: '', line: null,
    run: { code: null, signal: null, seconds: 0, log: null, lost: lost.get(one) } });
  return { runs: checks.map((one) => (lost.has(one) ? notRun(one) : runs.shift())), ...rest };
}

/** The checks of `runItemChecks` that run, through the host's wrapper where it has one. */
function runChecks(tree, config, checks) {
  const folder = stateDir(tree);
  const logOf = (item) => path.join(folder, `verify-${item}-${lib.stamp()}.log`);
  const wrapper = wrapperOf(config.verification);
  if (!wrapper) {
    const runs = checks.map(({ item, check, items }) => {
      const log = logOf(item);
      return { item, items, command: check, run: lib.runShell(check, tree, log), output: readFrom(log, 0), line: null };
    });
    return { runs, left: [], notes: [] };
  }
  const left = closeLeft(tree);
  const dir = path.join(folder, `verify-${lib.stamp()}`);
  const checked = checkRounds(tree, config, dir, (step) => checks.map(({ item, check, items }) => step(item, (shell) => {
    const command = commandOf({ run: wrapper }, tree, check);
    const log = logOf(item);
    const read = readRun(config, shell, command, tree, log, { wrap: false, ...(command === check ? {} : { test: check }) });
    return { item, items, command, run: read.run, output: readFrom(log, read.from), line: read.line, result: read.line ? 'refused' : 'ran' };
  })));
  return { runs: checked.value, left, notes: checked.notes };
}

/** The line of an item's own check that was not run, since its `git grep` names `paths` that hold no file. */
const lostLine = (item, paths) =>
  `FAIL ${item}: its own finalize_check, not one of the host's verification.item_checks, has a git grep on ${paths.join(', ')}, where git reads no file, ` +
  'so it was not run: it finds nothing there whatever the code says. The line in the item\'s spec needs correcting, not the build: name the path the code went to, ' +
  'or write `test ! -e <path>` for a path that must be gone';

/**
 * What verify-item prints and records of its checks `ran` (`runItemChecks`) for the items `ids`: the
 * lines, `checks` and `commands` as its payload and its proof hold them, an added check under the
 * `items` it ran for, and whether one was red. `summarize(output)` gives the `counts` and `tail` recorded.
 */
function reportChecks(ids, ran, summarize) {
  const told = { out: [], checks: [], commands: [], failed: false };
  const tell = ({ item, items, command, run, output, line }) => {
    const of = items ? { items } : { item };
    told.checks.push({ ...of, ...run, command });
    if (line) {
      told.out.push(`NO VERDICT ${command} -> ${run.log}`, line);
      return;
    }
    if (run.lost) {
      told.commands.push({ ...of, command, exit: null, seconds: 0, counts: null, tail: [], log: null, lost: run.lost });
      told.out.push(lostLine(item, run.lost));
      told.failed = true;
      return;
    }
    told.commands.push({ ...of, command, exit: run.code, seconds: run.seconds, ...summarize(output), log: run.log });
    told.out.push(run.code === 0 ? `PASS ${run.seconds}s ${command}` : `FAIL ${run.seconds}s ${command} -> ${run.log}`);
    if (run.code !== 0) {
      told.out.push(...lib.tail(run.log, 5));
      told.failed = true;
    }
  };
  for (const id of ids) {
    const own = ran.runs.find((one) => one.item === id);
    if (own) tell(own);
    else told.out.push(`PASS ${id} carries no finalize_check`);
  }
  ran.runs.filter((one) => one.items).forEach(tell);
  told.out.push(...ran.notes);
  return told;
}

/**
 * What the checks of one verify-item read, for its mark in the tree (run-busy.cjs): the whole tree
 * when `files`, the item's diff, holds a journey the real-app run builds the app for, else each
 * check's `finalize_scopes` entry, or the item's own files, which its proof is held to, for a check
 * without one, and for one of `checks` the host added, the paths it is for.
 */
function checksRead(config, items, files, own, checks = []) {
  const host = proving(config);
  if (host && files.some((file) => lib.matchesAny(file, host.globs))) return null;
  const scopes = (config.verification && config.verification.finalize_scopes) || {};
  return [...new Set([...items.flatMap((entry) => scopes[entry.spec.manifest.finalize_check] || own),
    ...checks.filter((one) => one.paths).flatMap((one) => scopes[one.check] || one.paths)])];
}

module.exports = { checksOf, checksRead, reportChecks, runItemChecks, sentAway };
