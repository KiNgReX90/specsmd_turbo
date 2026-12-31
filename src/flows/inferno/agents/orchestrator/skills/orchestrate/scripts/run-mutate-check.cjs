'use strict';

/**
 * A mutant whose test is a plain check: a grep count, a probe line, a diff count. It prints no test
 * runner's summary, so its entry says `check: true` and the batch reads its exit code instead
 * (run-mutate-batch.cjs). The check runs once on the tree as it is, before its first mutant is written,
 * and every entry of the batch that names the same check shares that run: a batch of N entries on
 * M distinct checks costs M unmutated runs beside its N mutant runs. Green there and red on the
 * mutant reads caught; green on the mutant reads caught no, a survivor like any other.
 *
 * A plain check has no summary to tell its own red from a run that never got that far, so every
 * other way to a non-zero exit reads no verdict. A check red on the tree as it is proves nothing
 * on the mutant, and its mutant never runs. A run a signal ended stops the batch; one whose exit
 * says a signal killed it, a failed build and a file that does not parse read no verdict
 * (run-mutate-verdict.cjs). And no wrapper can fail a check: it runs as written in the tree, under
 * bash, never through the host's `mutate.run`, never in a `mutate.session`, never queued on the
 * machine's build wrapper (run-lib.cjs runShell), and never on a Rust switch, so a Rust check runs
 * on a build of its own in place. A check written behind the wrapper's own words, or a spelling
 * `mutate.wrapped` marks, would go through it, so it reads no verdict. A host's `mutate.checks`
 * entry is another way: its check runs through the wrapper and reads caught on its finding line, or
 * with `exit: true` keeps its exit as its verdict, which the check's own shell prints, so there too no
 * wrapper's failure reads as caught (run-check-exit.cjs).
 * A command that starts a test runner is no check: its summary tells a red from a run that never got
 * to a test, and the host's wrapper gives it its machine, so it reads no verdict until the mark goes.
 * A package script named test is held to the same, since its name does not say what it starts, and the
 * reason names the two ways one that is a plain check reads its verdict. An `exit: true` entry that
 * names either one changes nothing: its exit is what tells too little, wherever it runs.
 *
 * Every other test has its run on the tree as it is too, `redAsIs` below, so no red counts that was
 * there before the mistake.
 */

const { runHere } = require('./run-mutate-oom.cjs');
const { startsWrapped } = require('./run-mutate-host.cjs');
const { KILLED, LISTS_SCRIPT, commandMissing, readLog, runsScript, startsRunner } = require('./run-mutate-verdict.cjs');

const CHECK_HOW = 'write check: true for a test that is a plain check, or leave it out';
/** Why a Rust check takes no switch: it runs as written, so it never reads one. */
const CHECK_READ = 'a check runs as written, in place';
const EXIT_READ = 'a check runs as written, where the host places it';
const WRAPPED = 'a check runs as written in the tree, never through the host\'s wrapper, whose own failure would read as caught; ' +
  'write the bare check';
const RUNS_TESTS = 'this test starts a test runner, whose summary is its verdict: leave check: true out';
const RUNS_SCRIPT = 'a package script named test may start a test runner, so its exit code is no verdict: when it starts one, leave check: true out; ' +
  `when it starts none, write the bare command it runs in its place, or leave check: true out and have ${LISTS_SCRIPT}`;

/** The command `e` runs as: a check as written, any other test as `commandOf` places it; `refused` when a check would go through the wrapper. */
function placed(host, e, commandOf) {
  if (!e.check) return { ...e, command: commandOf(e.test) };
  if (startsRunner(e.test)) return { ...e, command: e.test, refused: runsScript(e.test) ? RUNS_SCRIPT : RUNS_TESTS };
  return { ...e, command: e.test, refused: host.run && startsWrapped(host.run, e.test) ? WRAPPED : undefined };
}

/** Whether `why`, what `unmutated` said of a check, is that something ended its run. */
const checkEnded = (why) => /^the unmutated run of the check was killed\b/.test(why || '');

/** What an unmutated run of a check says: null when it is green, else why its entries read no verdict. */
function unmutated(run) {
  if (run.code === 0) return null;
  if (KILLED.has(run.code) || run.oom) return `the unmutated run of the check was killed (exit ${run.code} -> ${run.log})`;
  const missing = commandMissing(run, readLog(run.log));
  if (missing) return missing.why;
  return `the check is red on the tree as it is (exit ${run.code} -> ${run.log}), so its red on the mutant would prove nothing`;
}

/** Whether `held`, what a check's run on the tree as it is left, says nothing of the check: the host never ran it, or something ended it. */
const unsaid = (held) => Boolean(held) && (held.unrun === true || checkEnded(held.why));

/** The run of check `e` in place, as written, as `baselines` asks for it. */
const askHere = (session, e, label) => ({ run: runHere(e.test, session.tree, session.log(label), { wrap: false }) });

/**
 * Each distinct check of `entries` once, on the tree as it is, before any mutant of theirs is written: `{ base }`,
 * a map from each check to null when it is green, else `{ why }`, why its entries read no verdict, with
 * `missing` set when its command was not found, or
 * `{ stopped }` once a signal is held or ended a run. A run that says nothing of the check is no answer
 * for its other entries: the next one that names it asks again, and what that run says holds for all.
 * `ask(e, label)` runs the check of `e` where it belongs, in place unless the caller says otherwise, and
 * returns `{ run }`, with `lost` set when the host never ran it, or `{ stopped }`.
 */
async function baselines(session, entries, signalled, ask = (e, label) => askHere(session, e, label)) {
  const base = new Map();
  let runs = 0;
  for (const e of entries) {
    if (!e.check || e.refused || (base.has(e.test) && !unsaid(base.get(e.test)))) continue;
    const signal = await signalled(session);
    if (signal) return { stopped: signal };
    runs += 1;
    const { run, lost, stopped } = ask(e, `unmutated-${runs}`);
    if (stopped) return { stopped };
    if (lost) {
      base.set(e.test, { why: lost, unrun: true });
      continue;
    }
    if (run.signal) return { stopped: `the unmutated run of ${e.test} ended on ${run.signal}, so the batch stopped` };
    const why = unmutated(run);
    base.set(e.test, why && { why, missing: commandMissing(run, '') !== null });
  }
  return { base };
}

/** Why a check entry reads no verdict before its mutant runs, as its verdict's `why` and `unrun`, or null. */
const unproven = (base, e) => (e.refused ? { why: e.refused } : (e.check && base.get(e.test)) || null);

/** Why a test that is red before any mistake gives its mutant no verdict. */
const redThere = (run) => `the test is red on the tree as it is (exit ${run.code} -> ${run.log}), so its red on the mutant would prove nothing`;

/**
 * The verdict of `e` when its test is not green on the tree as it is, null when it is. Each test
 * runs there once, by `run(label)`, before the first mutant it is named for: a red there has another
 * cause than any mistake, and one that selects no test never judges one. A run with no verdict of its own, such as one the machine killed or the
 * wrapper refused, holds for `e` alone, so the next mutant asks again. A check had its run before
 * the batch.
 */
function redAsIs(hs, e, run) {
  if (e.check) return null;
  if (!hs.asIs.has(e.command)) {
    const read = run(`asis-${e.k}`);
    if (e.rust) hs.asIsBuilds += 1;
    if (read.caught === null && !read.empty) return read;
    hs.asIs.set(e.command, read.caught ? { ...read, caught: null, why: redThere(read) } : read.empty ? read : null);
  }
  return hs.asIs.get(e.command);
}

/** Keep `red`, the verdict `redAsIs` gave `e`; `{stopped}` when a signal ended that run. */
function leaveUnrun(hs, e, red) {
  hs.verdicts.set(e.k, red);
  return red.signal ? { stopped: `the run of ${e.test} on the tree as it is ended on ${red.signal}, so the batch stopped` } : {};
}

module.exports = { CHECK_HOW, CHECK_READ, EXIT_READ, askHere, baselines, checkEnded, leaveUnrun, placed, redAsIs, redThere, unproven, unsaid };
