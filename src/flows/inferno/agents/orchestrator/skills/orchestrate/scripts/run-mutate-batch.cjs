'use strict';

/**
 * `run.cjs mutate --batch <file>`: every mistake of a review in one call.
 *
 * Each Rust mistake costs a build, so the Rust entries share one. Every switchable entry is
 * written into its file at once behind a switch that is off by default (run-mutate-rust.cjs).
 * A control run then proves each distinct test green with every switch off. A switch the build
 * refuses is blamed from the compiler's file:line and moved to its own build, and the control
 * runs again. A test that is red with every switch off stops the batch with no verdict at all,
 * because it is red before any mistake. A control run the machine killed (a compiler or a test a
 * signal ended) stops it too, before it builds anything more: building each mutant alone on that
 * machine would only be killed again, so the same command runs again once it has room. Then each entry's test runs with only its own switch on:
 * the build is done, so a red run is the test noticing. An entry no switch can hold (an
 * attribute line, a string, a const item, a switch that did not compile) takes a classic
 * in-place build of its own, and every other language runs its test once in place. When the host
 * names a session of its test wrapper (run-mutate-session.cjs), every entry whose test goes through
 * that wrapper runs in one session of it for the whole batch instead: the control and the switched
 * runs of the shared build, each entry on a build of its own in its turn, then the other entries. They
 * go first and the session goes with the last of them, so it never holds its machine beside an entry that
 * runs in place. A batch of fewer such entries than the host's `from` opens none.
 * Every test runs through the host's `mutate.run` wrapper when it names one, and a red run of a
 * check the host lists reads caught when it printed its finding line (run-mutate-host.cjs). An
 * entry that says `check: true` runs as written, in place, after its check ran once on the tree as
 * it is, and its exit code is its verdict (run-mutate-check.cjs).
 *
 * The control run is the rule for every test. An entry on a run of its own has its test run once on
 * the tree as it is, in place or in the session, before the first mutant that test is named for: red
 * there it has another cause than any mistake, so none of its mutants runs and each reads no verdict
 * (run-mutate-check.cjs `redAsIs`). A test the control run proved needs no second one, and a Rust one
 * counts as the build it is.
 *
 * Once a run of an entry's test, that one or its mutant's, reads that the test's command was not found
 * (run-mutate-verdict.cjs), every later entry of the batch with that test, the same command as the
 * batch runs it, is not written and not run: it reads not run, marked `skipped`, and the record leaves
 * it owed. A check's run on the tree as it is
 * proved its command, so its 126 or 127 on a mutant reads caught and it is never skipped.
 *
 * A clean tree only, every touched file restored in a finally, and signals held until then.
 * A held signal is read before every run, so the batch starts no run after it, and every entry
 * still to run reads not run. One journal covers every file (run-mutate-journal.cjs), so a run
 * killed outright is put back by the next step that reads the tree. A file the host seals is
 * resealed after each write, and its seal goes back before the next reseal and in the finally
 * (run-mutate-seal.cjs). A reseal that a signal or the timeout ended stops the batch, as a seal
 * that could not go back does, so no test runs against a stale seal.
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const { afterRecovery, openSession, recoverInterrupted } = require('./run-mutate-journal.cjs');
const { readBatch } = require('./run-mutate-entries.cjs');
const { applySwitches, blame, planRust, runsCompiled } = require('./run-mutate-rust.cjs');
const { readLog, verdictOf } = require('./run-mutate-verdict.cjs');
const { runHere } = require('./run-mutate-oom.cjs');
const { reseal, sealOf, unseal } = require('./run-mutate-seal.cjs');
const {
  askAsIs, hostVerdict,
  closeOnce, hostSession, inSession, joinLeft, joinTests, leaveJoined, noVerdict, openOnce, runIn, sessionOf, sessionTests, syncBack, syncBuild,
  unsealedVerdict,
} = require('./run-mutate-session.cjs');
const { commandOf, hostOf } = require('./run-mutate-host.cjs');
const { leftBehind, settle, snapshot } = require('./run-mutate-left.cjs');
const { CHECK_READ, EXIT_READ, baselines, leaveUnrun, placed, redAsIs, unproven } = require('./run-mutate-check.cjs');
const { nameSlow, sendCheck } = require('./run-check-exit.cjs');
const { reach } = require('./run-host-session.cjs');
const turn = require('./run-record-turn.cjs');
const { quoted } = require('./run-yaml.cjs');

const { RunError } = lib;
const OFF = 'unset INFERNO_MUTANT; ';
const ON = (k) => `export INFERNO_MUTANT=${k}; `;

const SOURCE_READ = 'its test starts no cargo run, so it reads the source in place';

/**
 * The plan of every entry: a switch for the Rust ones that can hold one and whose test runs
 * compiled code (run-mutate-rust.cjs `runsCompiled`, through `hosted`'s wrapper too), the classic
 * build otherwise.
 */
function planAll(tree, entries, hosted) {
  // `why` is shown for a Rust entry only: every other language runs in place anyway.
  const plans = new Map(entries.map((e) => [e.k, { form: 'classic', why: e.exit ? EXIT_READ : e.check ? CHECK_READ : SOURCE_READ }]));
  const switchable = entries.filter((e) => e.rust && !e.check && runsCompiled(e.test, hosted && hosted.match));
  for (const rel of [...new Set(switchable.map((e) => e.rel))]) {
    const mine = switchable.filter((e) => e.rel === rel);
    const text = fs.readFileSync(path.join(tree, rel), 'utf8');
    planRust(text, mine).forEach((plan, index) => plans.set(mine[index].k, plan));
  }
  return plans;
}

function writeSwitches(session, switched, plans, written) {
  const files = new Set(switched.map((e) => e.rel));
  for (const rel of written) if (!files.has(rel)) session.putBack(rel);
  for (const rel of files) {
    const items = switched.filter((e) => e.rel === rel).map((e) => plans.get(e.k));
    session.write(rel, applySwitches(session.original(rel), items));
  }
  return files;
}

/** The stop line once a signal is held, so no run starts after it; null otherwise. */
async function signalled(session) {
  const signal = await session.received();
  return signal ? `the batch stopped on ${signal}, so every entry still to run reads not run` : null;
}

/**
 * Run entry `e`'s test behind `prefix`: in the session when it serves `e`, null when it serves `e` but reads no verdict now.
 * A test the host's `mutate.run` carries takes no seat on this machine's build wrapper (run-mutate-host.cjs).
 */
function runOf(hs, e, prefix, label) {
  if (!hs.tests.has(e.k)) {
    // A check runs here even where a wrapper carries every other test.
    const shell = hs.carried && !e.check ? lib.runShell : runHere;
    const run = shell(prefix + e.command, hs.session.tree, hs.session.log(label), { wrap: !e.check && !hs.carried });
    if (e.check) nameSlow(hs.notes, e.test, run.seconds, hs.config);
    return run;
  }
  return noVerdict(hs) ? null : runIn(hs, e, prefix, label);
}

/**
 * Each distinct test once with every switch off: ok, the failed build's text, or a reason to stop,
 * `killed` when the machine ended the run.
 */
async function control(hs, switched, round) {
  const { session, checks } = hs;
  const tests = [...new Map(switched.map((e) => [e.test, e])).values()];
  const files = [...new Set(switched.map((e) => e.abs))];
  for (const [index, e] of tests.entries()) {
    const signal = await signalled(session);
    if (signal) return { signal };
    const run = runOf(hs, e, OFF, `control-${round}-${index + 1}`);
    if (!run) continue;
    const { test } = e;
    const text = readLog(run.log);
    const verdict = verdictOf(run, text, null, { files, test, checks, config: hs.config });
    if (run.code === 0 && !run.signal) {
      // One that selects no test proves nothing on any switch, so its entries stop here.
      hs.asIs.set(e.command, verdict.empty ? { ...verdict, code: run.code, log: run.log } : null);
      continue;
    }
    if (verdict.why === 'did not build') return { text };
    if (verdict.missing && hs.tests.has(e.k) && hs.joins.some((joined) => joined.e.k === e.k)) {
      // A joined test still has a run of its own behind the session (`leaveJoined`), so it stops nothing here.
      hs.asIs.set(e.command, { ...verdict, code: run.code, log: run.log });
      continue;
    }
    if (/^(?:killed|ended on|refused)\b/.test(verdict.why || '')) {
      return {
        killed: true,
        stop: `the run of ${test} with every switch off reads ${verdict.why} (-> ${run.log}): the machine ended it, so the batch stopped before it built any mutant alone`,
      };
    }
    if (verdict.caught) {
      return { stop: `the test ${test} is red with every switch off (exit ${run.code} -> ${run.log}), so it is red before any mistake and no entry has a verdict` };
    }
    return { stop: `the control run of ${test} has no verdict, ${verdict.why} (-> ${run.log}), so no entry has one` };
  }
  return { ok: true };
}

function execute(hs, e, prefix, label) {
  if (e.exit) return hostVerdict(hs, e, prefix, label);
  const run = runOf(hs, e, prefix, label);
  if (!run) return { caught: null, ...noVerdict(hs), unrun: true };
  const verdict = verdictOf(run, readLog(run.log), e.abs, { rel: e.rel, test: e.test, checks: hs.checks, check: e.check, config: hs.config });
  return { ...verdict, code: run.code, log: run.log, signal: run.signal };
}

/**
 * The switched Rust entries on one shared build. When the session serves one of them it opens
 * first, on a whole tree, and gets every path a build changed once per build and back once after.
 */
async function runSwitched(hs, entries, plans, state) {
  const { session, sealed, verdicts } = hs;
  let switched = entries.filter((e) => plans.get(e.k).form === 'switch');
  const served = () => switched.some((e) => hs.tests.has(e.k));
  if (served()) {
    const signal = await signalled(session);
    if (signal) return { stopped: signal };
    const opened = openOnce(hs);
    if (opened.stopped) return opened;
  }
  let written = new Set();
  const touched = new Set();
  while (switched.length > 0) {
    written = writeSwitches(session, switched, plans, written);
    for (const rel of written) touched.add(rel);
    const failed = reseal(session, sealed, [...written], `build-${state.builds + 1}`);
    if (failed) {
      // A reseal that wrote some of the files whole again took only their switches, so the rest share the build.
      const lost = switched.filter((e) => !failed.gone || failed.gone.includes(e.rel));
      for (const e of lost) verdicts.set(e.k, unsealedVerdict(failed));
      if (failed.signal) return { stopped: `the reseal of the switched entries ended on ${failed.signal}, so the batch stopped` };
      switched = switched.filter((e) => !lost.includes(e));
      if (switched.length === 0) break;
    }
    for (const record of session.seal.paths) touched.add(record.file);
    const synced = served() ? syncBuild(hs, [...touched], `send-build-${state.builds + 1}`) : {};
    if (synced.stopped) return synced;
    // A build every test of which the session serves while it reads no verdict is never run.
    const idle = noVerdict(hs) && switched.every((e) => hs.tests.has(e.k));
    const result = await control(hs, switched, state.builds + 1);
    if (!idle) state.builds += 1;
    if (result.ok) break;
    if (result.signal) return { stopped: result.signal };
    if (result.stop) return { stopped: result.stop, killed: result.killed, bare: true };
    const blamed = new Set(blame(result.text, switched));
    for (const k of blamed) plans.set(k, { form: 'classic', why: 'its switch did not compile' });
    switched = switched.filter((e) => !blamed.has(e.k));
  }
  for (const e of switched) {
    const signal = await signalled(session);
    if (signal) return { stopped: signal };
    const verdict = hs.asIs.get(e.command) || execute(hs, e, ON(e.k), `switch-${e.k}`);
    verdicts.set(e.k, verdict);
    if (verdict.signal) return { stopped: `the test of entry ${e.k} ended on ${verdict.signal}, so the batch stopped` };
  }
  for (const rel of written) session.putBack(rel);
  return syncBack(hs, [...touched]);
}

/** The earlier entry whose run of `e`'s test found no command, or undefined; never one for a check. */
const missedBy = (hs, e) => (e.check ? undefined : hs.missing.get(e.command));

/** Whether `e` is not run: its check is unproven, or an earlier run of its test found no command and it reads not run. */
function skipped(hs, e) {
  const held = unproven(hs.base, e);
  if (held) {
    hs.verdicts.set(e.k, { caught: null, ...held });
    return true;
  }
  const first = missedBy(hs, e);
  if (first) hs.verdicts.set(e.k, { caught: null, why: `not run, as the test of criterion ${first.criterion} found no command`, skipped: first.k });
  return Boolean(first);
}

/** Once `e`'s own run found no command, the entry every later one with its test is skipped for; a check's never reads so. */
function remember(hs, e) {
  if (hs.verdicts.get(e.k).missing) hs.missing.set(e.command, e);
}

/** Put back the seal the mutant before left in the tree; `{stopped}` when it could not go back, `{}` otherwise. */
const sealBack = (session) => (unseal(session).length > 0 ? { stopped: 'the batch stopped, since a seal could not be put back' } : {});

/** Every entry on a build or a run of its own: in place, or in the session when it serves the entry. */
async function runOwn(hs, entries, plans, state) {
  const { session, sealed, verdicts, checks } = hs;
  for (const e of entries.filter((item) => plans.get(item.k).form === 'classic')) {
    if (skipped(hs, e)) continue;
    if (hs.tests.has(e.k)) {
      const out = await inSession(hs, e, OFF);
      if (e.rust && out.ran) state.builds += 1;
      if (out.stopped) return out;
      remember(hs, e);
      continue;
    }
    const signal = await signalled(session);
    if (signal) return { stopped: signal };
    const back = sealBack(session);
    if (back.stopped) return back;
    const red = redAsIs(hs, e, (label) => execute(hs, e, OFF, label));
    if (red) {
      const out = leaveUnrun(hs, e, red);
      remember(hs, e);
      if (out.stopped) return out;
      continue;
    }
    const held = await signalled(session);
    if (held) return { stopped: held };
    const line = session.original(e.rel).split('\n')[e.n - 1];
    session.write(e.rel, new Map([[e.n, line.slice(0, e.col) + e.replace + line.slice(e.col + e.find.length)]]));
    const failed = reseal(session, sealed, [e.rel], `own-${e.k}`);
    if (failed && failed.left) return { stopped: `the batch stopped, since ${failed.why}` };
    const verdict = failed ? unsealedVerdict(failed) : execute(hs, e, OFF, `own-${e.k}`);
    session.putBack(e.rel);
    if (e.rust) state.builds += 1;
    verdicts.set(e.k, verdict);
    remember(hs, e);
    const what = failed ? 'reseal' : 'test';
    if (verdict.signal) return { stopped: `the ${what} of entry ${e.k} ended on ${verdict.signal}, so the batch stopped` };
  }
  for (const e of entries.filter((item) => plans.get(item.k).form === 'session')) {
    if (skipped(hs, e)) continue;
    const out = await inSession(hs, e);
    if (out.stopped) return out;
    remember(hs, e);
  }
  return {};
}

/** The entries of one place to their verdicts: each check once on the tree as it is, the switched entries, then every entry on its own. */
async function runPart(hs, entries, plans, state) {
  const ask = (e) => {
    state.asked += 1;
    const label = `unmutated-${state.asked}`;
    return e.exit ? askAsIs(hs, e, label) : { run: runOf(hs, e, '', label) };
  };
  const first = await baselines(hs.session, entries, hs.signalled, ask);
  if (first.stopped) return first;
  hs.base = first.base;
  const out = await runSwitched(hs, entries, plans, state);
  return out.stopped ? out : runOwn(hs, entries, plans, state);
}

/**
 * Whether `e`, which the session does not serve, goes through the host's wrapper: by `mutate.run`, or by its own words, behind an
 * environment or not. `joins` knows such words too, and it marks a bare test by none, so one it takes nothing off is no such test.
 */
function wrapped(hs, e) {
  if (hs.carried && (!e.check || e.exit)) return true;
  if (!hs.hosted) return false;
  const { match, joins } = hs.hosted;
  const text = e.command.replace(/^(?:\w+=\S*\s+)+/, '');
  return reach(match, text) !== null || (Boolean(joins) && ![null, text].includes(reach(joins, text)));
}

/**
 * Every entry the host's one session serves, then the others. The session closes after the last entry it
 * serves, on every exit, or goes to the next record that waits in the tree (run-record-turn.cjs), unless an
 * entry behind it goes through the wrapper too.
 * A stop that comes `bare` leaves every entry with no verdict.
 */
async function runAll(session, sealed, entries, plans, groups) {
  const verdicts = new Map();
  const hs = hostSession({
    session, sealed, hosted: groups.hosted, carried: Boolean(groups.host.run), tests: groups.tests, joins: groups.joins, checks: groups.host.checks, verdicts, signalled,
    config: groups.config, missing: new Map(), asIs: new Map(), asIsBuilds: 0,
    turn,
  });
  const state = { builds: 0, asked: 0 };
  let out = {};
  try {
    out = joinLeft(hs, plans);
    const part = (served) => entries.filter((e) => hs.tests.has(e.k) === served);
    if (!out.stopped) out = await runPart(hs, part(true), plans, state);
    // The checks of the entries in place read the tree as it is, and a reseal for the last entry served may still stand in it.
    if (!out.stopped) out = sealBack(session);
    if (!out.stopped) leaveJoined(hs, plans);
    const here = part(false);
    // An open session holds its machine, so it goes before an entry that runs elsewhere. It goes to no record that waits for this
    // batch while one of those goes through the wrapper, nor while its caller may run another batch behind it (`keeps`): that one may wait
    // for the very machine, and then neither would go on.
    if (!out.stopped) out = closeOnce(hs, !groups.keeps && !here.some((e) => wrapped(hs, e)));
    if (!out.stopped) out = await runPart(hs, here, plans, state);
  } finally {
    const closed = closeOnce(hs);
    if (closed.stopped && !out.stopped) out = closed;
  }
  return {
    builds: state.builds + hs.asIsBuilds, verdicts: out.bare ? undefined : verdicts, stopped: out.stopped, killed: out.killed,
    sessions: hs.sessions, notes: hs.notes, served: hs.tests,
  };
}

const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;

function rowOf(e, plan, verdict) {
  const own = e.rust && plan.form === 'classic' ? plan.why : undefined;
  const base = { criterion: e.criterion, file: e.rel, line: e.n, test: e.test, form: plan.form, own };
  if (!verdict) return { ...base, caught: null, why: 'not run' };
  return { ...base, caught: verdict.caught, why: verdict.why, code: verdict.code, log: verdict.log, skipped: verdict.skipped, unrun: verdict.unrun };
}

function lineOf(row) {
  const said = row.caught === true ? 'caught yes' : row.caught === false ? 'caught no' : `no verdict: ${row.why}`;
  return `${said} | ${row.file}:${row.line} | ${row.criterion}${row.own ? ` | own build: ${row.own}` : ''}`;
}

function report(session, recovered, entries, plans, result) {
  if (!result.verdicts) {
    const again = result.killed ? ['run the same command again'] : [];
    const notes = result.notes || [];
    return {
      exit: 2, payload: { stopped: result.stopped, builds: result.builds, restored: true, ...(notes.length > 0 ? { notes } : {}) },
      out: [...recovered, result.stopped, ...notes, 'every file is restored', ...again],
    };
  }
  const rows = entries.map((e) => rowOf(e, plans.get(e.k), result.verdicts.get(e.k)));
  const rust = entries.filter((e) => e.rust);
  const switched = rust.filter((e) => plans.get(e.k).form === 'switch').length;
  const hosted = rows.filter((row) => row.form === 'session');
  const others = entries.length - rust.length - hosted.length;
  const served = rust.filter((e) => result.served && result.served.has(e.k)).length;
  const sharing = [
    served > 0 ? plural(served, 'Rust entry', 'Rust entries') : '',
    hosted.length > 0 ? plural(hosted.length, 'other entry', 'other entries') : '',
  ].filter(Boolean).join(' and ');
  const counted = `${plural(result.builds, 'build', 'builds')} for ${plural(rust.length, 'Rust entry', 'Rust entries')} ` +
    `(${switched} switched, ${rust.length - switched} on a build of their own)` +
    (others > 0 ? `; ${plural(others, 'other entry', 'other entries')} ran a test once in place` : '') +
    (result.sessions > 0 && sharing ? `; ${sharing} shared ${plural(result.sessions, 'session', 'sessions')} of the host's wrapper` : '');
  const notes = result.notes || [];
  // One line per test whose command was not found, with the entries that did not run for it.
  const skips = [...new Set(rows.map((row) => row.skipped).filter(Boolean))].map((k) =>
    `${plural(rows.filter((row) => row.skipped === k).length, 'entry', 'entries')} did not run, as the test of criterion ${rows[k - 1].criterion} found no command`);
  const paste = rows.filter((row) => row.caught !== null)
    .flatMap((row) => [`  - criterion: ${quoted(row.criterion)}`, `    test: ${quoted(row.test)}`, `    caught: ${row.caught ? 'yes' : 'no'}`]);
  const file = session.log('mutants').replace(/\.log$/, '.yaml');
  fs.writeFileSync(file, paste.length > 0 ? `${paste.join('\n')}\n` : '');
  const out = [...recovered, ...rows.map(lineOf), counted, ...notes, ...skips, ...(result.stopped ? [result.stopped] : [])];
  if (paste.length > 0 && out.length + paste.length + 1 <= 30) out.push('paste under mutants:', ...paste);
  else if (paste.length > 0) out.push(`paste under mutants: the lines in ${file}`);
  return {
    exit: result.stopped ? 2 : 0,
    payload: {
      builds: result.builds, rust: rust.length, switched, entries: rows, paste: file, restored: true, stopped: result.stopped,
      ...(result.sessions > 0 ? { sessions: result.sessions } : {}), ...(notes.length > 0 ? { notes } : {}),
    },
    out,
  };
}

/** The batch's result, a promise: the batch yields a tick before each run so a held signal stops it. */
async function batch(options) {
  const tree = options.tree || lib.repoRoot(options.cwd);
  const file = path.resolve(options.cwd || process.cwd(), options.batch);
  const config = lib.readConfig(tree, options.config);
  const sealed = sealOf(config);
  const recovered = recoverInterrupted(tree);
  const rel = path.relative(tree, file).split(path.sep).join('/');
  // `pending`: the review file a record step is recording, which runs this batch before it commits.
  const dirty = lib.dirtyPaths(tree, [...(rel.startsWith('../') || path.isAbsolute(rel) ? [] : [rel]), ...(options.pending || [])]);
  if (dirty.length > 0) {
    throw new RunError(afterRecovery(recovered,
      `refusing to mutate a dirty tree: ${dirty.slice(0, 5).join(', ')} is uncommitted. Mutate once the tree is clean.`), 'DIRTY');
  }
  const host = hostOf(config);
  const place = (test) => commandOf(host, tree, test);
  const entries = readBatch(tree, file).map((e) => sendCheck(host, placed(host, e, place), place));
  const hosted = sessionOf(config);
  const plans = planAll(tree, entries, hosted);
  const served = entries.filter((e) => !e.check || e.exit);
  const tests = sessionTests(hosted, served, plans);
  const groups = { hosted, host, config, tests, joins: joinTests(hosted, served, tests), keeps: options.keeps };
  // What git calls changed before the first write: the batch file and the review being recorded.
  const before = snapshot(tree);
  const session = openSession(tree);
  let result = null;
  let failed = [];
  try {
    result = await runAll(session, sealed, entries, plans, groups);
  } finally {
    failed = session.close();
  }
  // A batch that stopped says why, before the paths it could not put back.
  const stopped = result && result.stopped ? [result.stopped] : [];
  if (failed.length > 0) return { exit: 2, payload: { restored: false, failed, stopped: stopped[0] }, out: [...recovered, ...stopped, ...failed] };
  return settle(report(session, recovered, entries, plans, result), leftBehind(tree, before));
}

module.exports = { batch };
