'use strict';

/**
 * A host session for `run.cjs mutate --batch`. A host whose tests run through a wrapper that
 * first syncs the tree to another machine and waits there for a slot pays that sync and that wait
 * once per mutant. With `mutate.session` every entry of a batch whose test goes through that
 * wrapper shares one session of it, whatever its test command, so the tree is synced once and the
 * slot is taken once per batch.
 *
 * The key holds five strings. `match` is a regex that marks a test command as going through the
 * wrapper when it matches at the command's start; the rest of the command is the test the session
 * runs. `open` copies the tree as it stands into a fresh session and takes the slot. `send` puts
 * one path of the tree into the session as it stands now, and deletes it there when it is gone.
 * `run` runs the test in the session, with the test's output and exit code. `close` gives the
 * session and the slot up, and exits 0 when nothing is open. Each runs in the tree under bash
 * with INFERNO_TREE, the tree, and INFERNO_SESSION, an empty directory of this session beside the
 * batch's logs, outside the tree, for the host's own state. `send` also gets INFERNO_FILE, the path
 * relative to the tree, and `run` gets INFERNO_TEST, the test of the entry it runs for. None of
 * the five takes a seat on this machine's build wrapper (run-lib.cjs runShell): the host's wrapper
 * queues the test on the machine it runs on, and a seat here for the call that carries it there
 * made the test wait behind its own caller where both are one machine.
 *
 * A session waits in the machine's line and says nothing of its length, so a break or two waited there
 * behind every long run. The optional `from` is the least number of entries the wrapper serves for which
 * a session is worth opening. A batch of fewer opens none: each goes through the wrapper by itself, as on
 * a host without a session, and Rust entries keep their one shared build. A session the record before
 * left open serves such a batch too, since it waits for nobody any more (`joinLeft`).
 *
 * The optional `joins` is a regex of tests that run by themselves, as the reviewer wrote them, and that the
 * session can run as well: one behind the wrapper by hand, or one the host lets run in place. The rest of the
 * command is the test, out of its quotes when it is one quoted word (`unquoted`). One it marks opens no session and
 * counts for no `from`. It runs in the one the batch has for its other entries, so nothing of the batch waits elsewhere
 * while the next record waits for that session. One the session never ran, as when it did not open, or found no command
 * for runs by itself behind it (`leaveJoined`). A test `match` reaches is the session's own, whatever `joins` says of it.
 *
 * An entry whose test command neither reaches runs in place as before. `match` reads the
 * command as `mutate.run` wrapped it (run-mutate-host.cjs), and a session of a test the key wrapped
 * runs the test as written. The session opens, on a whole tree, at the first entry it serves and
 * closes once after the last. A shared Rust build it serves sends its switched files and every path
 * their reseal changed once per build, runs its control and each switched run there (with
 * INFERNO_MUTANT as the plain wrapper gets it), and sends those paths back once after. Per mutant
 * the line is written (and resealed when the host seals the file), the file and every path the
 * reseal changed are sent, the test runs, the file and the seal go back, and those paths are sent
 * again. The first mutant of a test finds the test run once in the session before it, on the copy as it
 * is (run-mutate-check.cjs `redAsIs`). A session that did not open, and a send of the mutant that failed, read no verdict. A send
 * back that failed may leave the mutant in the session, so the session's remaining entries read no
 * verdict. A session command that a signal ended, or that a shell reports killed, stops the batch,
 * as a test that a signal ended does. The close runs once the open has started, on every exit.
 *
 * The journal holds the open session's close (run-mutate-journal.cjs), so the next step that
 * reads the tree closes a session a killed batch left open (`closeLeft`). A close that failed says
 * so, and the host closes it by hand. The batch of a record that ran as its own job leaves its open
 * session to the next item's record that waits in the tree (run-record-turn.cjs). A session that may
 * hold a mutant never reaches a verdict: it is closed, and every open copies the whole tree again.
 */

const path = require('path');
const fs = require('fs');

const lib = require('./run-lib.cjs');
const { reseal, unseal } = require('./run-mutate-seal.cjs');
const { readLog, verdictOf } = require('./run-mutate-verdict.cjs');
const { ask } = require('./run-check-exit.cjs');
const { leaveUnrun, redAsIs } = require('./run-mutate-check.cjs');
const { commandOf, hostOf } = require('./run-mutate-host.cjs');
const { call, ending, exported, reach, validateSessionKey } = require('./run-host-session.cjs');

const KEYS = ['match', 'open', 'send', 'run', 'close'];
const UNSEALED = 'the batch stopped, since a seal could not be put back';

/** Refuse a `mutate.session` this runner cannot use, naming the file. */
function validateSession(mutate, file) {
  const { from, joins, ...strings } = Object(mutate.session);
  validateSessionKey(from === undefined && joins === undefined ? mutate.session : strings, 'mutate.session', KEYS, file);
  if (from !== undefined && !(typeof from === 'string' && /^[1-9]\d*$/.test(from))) {
    throw new lib.RunError(`mutate.session.from in ${file} must be a whole number of 1 or more.`, 'BAD_CONFIG');
  }
  if (joins !== undefined) validateJoins(joins, file);
}

/** Refuse a `mutate.session.joins` that is no regex, or one an empty test matches: it would mark every test. */
function validateJoins(joins, file) {
  const bad = (what) => new lib.RunError(`mutate.session.joins in ${file} must be ${what}.`, 'BAD_CONFIG');
  if (typeof joins !== 'string' || joins.trim() === '') throw bad('a non-empty regex');
  let marks;
  try {
    marks = new RegExp(joins);
  } catch (error) {
    throw bad(`a regex (${error.message})`);
  }
  if (marks.test('')) throw bad('a regex that an empty test does not match, or every test reads as one the session may run');
}

/** The session a config names, with its regexes compiled, `joins` null without the key, and `from` a number, 1 without it, or null. */
function sessionOf(config) {
  const session = config.mutate && config.mutate.session;
  return session ? { ...session, match: new RegExp(session.match), joins: session.joins ? new RegExp(session.joins) : null, from: Number(session.from || 1) } : null;
}

/**
 * The test the batch's session runs for each entry `hosted` reaches, by entry number. An entry's
 * `command` is its test as the host's wrapper runs it, the test itself when no `mutate.run` wrapped
 * it. The plan of each reached entry no Rust build can hold becomes `session`.
 */
function sessionTests(hosted, entries, plans) {
  const tests = new Map();
  for (const e of hosted ? entries : []) {
    const command = e.command || e.test;
    const rest = reach(hosted.match, command);
    if (rest === null) continue;
    tests.set(e.k, command === e.test ? rest : e.test);
    if (!e.rust) plans.set(e.k, { form: 'session' });
  }
  return tests;
}

/** One shell word in quotes throughout, with nothing in it the shell that reads it would fill in. */
const QUOTED = /^\s*(?:'[^']*'|"(?:[^"\\$`]|\\.)*"|\\')+\s*$/;

/**
 * `rest`, what `joins` left of a test, as its wrapper gets it: one quoted word, the way to hand a wrapper a `&&` or a pipe,
 * comes out of its quotes. Any other goes as written, and so does one this machine fills in before the wrapper has it.
 */
function unquoted(rest) {
  if (!QUOTED.test(rest)) return rest;
  return rest.trim().replace(/'([^']*)'|"((?:[^"\\]|\\.)*)"|\\'/g, (part, single, double) => {
    if (single !== undefined) return single;
    return double === undefined ? "'" : double.replace(/\\([\\"$`])/g, '$1');
  });
}

/** What the session runs for `test` when `joins` marks it, null when it does not. One it takes no word off is a command as it stands. */
function joinedTest(joins, test) {
  const rest = reach(joins, test);
  return rest === null || rest === test ? rest : unquoted(rest);
}

/**
 * The entries whose test, as written, `joins` marks and `match` did not reach, each as `{ e, test }`, `test` what the
 * session runs for it. None where that is nothing, which ends green and would read as a survivor, and none where the
 * runner refuses every entry `match` reached, since those open no session.
 */
function joinTests(hosted, entries, tests) {
  if (!hosted || !hosted.joins || !entries.some((e) => tests.has(e.k) && !e.refused)) return [];
  return entries.filter((e) => !tests.has(e.k)).map((e) => ({ e, test: joinedTest(hosted.joins, e.test) })).filter(({ test }) => test && test.trim() !== '');
}

/**
 * The one session of a batch, not open yet. `ctx` holds the batch's journal session, the seal, the
 * session key, the tests `sessionTests` gave, those `joinTests` gave, the host's checks, the verdicts to fill and
 * `signalled`, and `turn`, which hands a session on (run-record-turn.cjs). It gathers the notes to
 * print and the count of sessions opened. `lost` is the
 * verdict every entry still to run in it reads once it cannot serve one, and `missed` the one the
 * entries of the batch's one shared build read once its send failed; `sent` says that build's
 * paths went in and must go back.
 */
function hostSession(ctx) {
  return { ...ctx, notes: [], sessions: 0, started: false, env: null, head: null, shut: null, lost: null, missed: null, sent: false };
}

/** The verdict of a mistake whose reseal did not exit 0: none, with the signal that stops the batch if one ended it. */
const unsealedVerdict = (failed) => ({ caught: null, why: failed.why, code: failed.code, log: failed.log, signal: failed.signal });

const stopOn = (what, signal) => ({ stopped: `the ${what} ended on ${signal}, so the batch stopped` });

/**
 * Take over the session the record before this one left open, once the ledger's paths that moved
 * since are in it. One that cannot serve this record, or a send into it that failed, is closed, and
 * this batch opens its own.
 */
function takeLeft(hs) {
  const { session } = hs;
  // The commit whose copy the session holds: read before the open copies the tree and waits.
  hs.head = lib.git(session.tree, ['rev-parse', 'HEAD']);
  const left = hs.turn.takeOver(session.tree, hs.hosted, session.hold);
  if (!left) return {};
  Object.assign(hs, { env: { INFERNO_TREE: session.tree, INFERNO_SESSION: left.dir }, shut: left.close, started: true, sessions: 1 });
  const failed = left.stale ? { signal: null } : send(hs, left.paths, 'send-ledger');
  if (!failed) return {};
  const closed = closeOnce(hs);
  Object.assign(hs, { started: false, sessions: 0 });
  return failed.signal ? stopOn(`send of ${failed.rel}`, failed.signal) : closed;
}

/** Open the session unless it was; `{stopped}` when the batch must stop, `{}` otherwise. */
function openOnce(hs) {
  if (hs.started) return {};
  const { session } = hs;
  if (unseal(session).length > 0) return { stopped: UNSEALED };
  const taken = takeLeft(hs);
  if (taken.stopped || hs.started) return taken;
  const dir = session.log('host-session').replace(/\.log$/, '');
  fs.mkdirSync(dir, { recursive: true });
  hs.env = { INFERNO_TREE: session.tree, INFERNO_SESSION: dir };
  hs.shut = hs.hosted.close;
  session.hold({ close: hs.shut, dir });
  hs.started = true;
  hs.sessions += 1;
  const opened = call(hs.hosted.open, hs.env, session.log('host-session-open'));
  if (opened.signal) return stopOn("session's open", opened.signal);
  if (opened.code !== 0) hs.lost = { why: `the session did not open (exit ${opened.code} -> ${opened.log})`, code: opened.code, log: opened.log };
  return {};
}

/**
 * Before anything runs: a batch of fewer entries than `from` takes over the session the record before left open, and
 * where none serves it, no entry has one, so none of them opens it. Where the batch has one, the tests that may join it do.
 * `{stopped}` when the batch must stop, `{}` otherwise.
 */
function joinLeft(hs, plans) {
  if (hs.tests.size === 0) return {};
  const enough = hs.tests.size >= hs.hosted.from;
  const taken = enough ? {} : takeLeft(hs);
  if (enough || hs.started) {
    for (const { e, test } of hs.joins) {
      hs.tests.set(e.k, test);
      if (!e.rust) plans.set(e.k, { form: 'session' });
    }
    return taken;
  }
  for (const k of hs.tests.keys()) if (plans.get(k).form === 'session') plans.set(k, { form: 'classic' });
  hs.tests = new Map();
  return taken;
}

/**
 * Behind the session: a joined test it never ran, or found no command for, runs by itself after all, as without the key.
 * The verdict of one it never ran stands until then, so that session is handed to nobody. What the session said of the
 * test on the tree as it is, and of its command, holds there alone.
 */
function leaveJoined(hs, plans) {
  for (const { e } of hs.joins) {
    const read = hs.verdicts.get(e.k) || {};
    if (!hs.tests.has(e.k) || !(read.unrun || read.missing || read.skipped)) continue;
    hs.tests.delete(e.k);
    hs.asIs.delete(e.command);
    hs.missing.delete(e.command);
    if (!e.rust) plans.set(e.k, { form: 'classic' });
  }
}

/** Whether the session's copy is the tree again and its host ran every entry, so another record may go on in it. */
const sound = (hs) => !hs.lost && ![...hs.verdicts.values()].some((verdict) => verdict.unrun);

/**
 * Close the session when it was opened, once after the batch's last entry; `{stopped}` when a signal ended the
 * close, `{}` otherwise. After a batch that ran `whole`, a sound one goes to the next record that waits in the tree instead.
 */
function closeOnce(hs, whole = false) {
  if (!hs.started) return {};
  const left = whole && sound(hs) && hs.turn.handOn(hs.session.tree, hs.hosted, { dir: hs.env.INFERNO_SESSION, head: hs.head });
  // Closed or another record's from here on, so no later exit of the batch closes it again; one whose hand-over threw is still its own.
  hs.started = false;
  if (left) {
    hs.session.hold(null);
    return {};
  }
  const closed = call(hs.shut, hs.env, hs.session.log('host-session-close'));
  hs.session.hold(null);
  if (closed.code !== 0) hs.notes.push(`the close of the host session ${ending(closed)}; close it on the host`);
  return closed.signal ? stopOn("session's close", closed.signal) : {};
}

/** Why an entry the session serves reads no verdict now, or null when it can run there. */
const noVerdict = (hs) => hs.lost || hs.missed;

/** Run entry `e`'s test in the session, behind `prefix`; `test` is the text it runs there. */
function runIn(hs, e, prefix, label, test = hs.tests.get(e.k)) {
  const env = exported({ ...hs.env, INFERNO_TEST: test });
  return lib.runShell(prefix + env + hs.hosted.run, hs.session.tree, hs.session.log(label), { wrap: false, check: prefix + (e.command || e.test) });
}

/** Run the check of `e` that the host names, in the session when it serves `e` and through `mutate.run` otherwise (run-check-exit.cjs). */
function askHost(hs, e, prefix, label) {
  const { session } = hs;
  return ask(hs.tests.get(e.k) || e.test, hs.config, (text) => (hs.tests.has(e.k) ? runIn(hs, e, prefix, label, text)
    : lib.runShell(prefix + commandOf(hostOf(hs.config), session.tree, text), session.tree, session.log(label), { wrap: false, check: prefix + e.command })));
}

/** The check of `e` that the host names, on the tree as it is, as `baselines` asks for it; the session opens for it when it serves `e`. */
function askAsIs(hs, e, label) {
  if (hs.tests.has(e.k)) {
    const opened = openOnce(hs);
    if (opened.stopped) return opened;
    if (hs.lost) return { lost: hs.lost.why };
  }
  return askHost(hs, e, '', label);
}

/** The verdict of a mutant on the check of `e` that the host names: the check's own exit, and none with `unrun` set when the host never ran it. */
function hostVerdict(hs, e, prefix, label) {
  const { run, lost } = askHost(hs, e, prefix, label);
  const read = lost ? { caught: null, why: lost, unrun: true }
    : verdictOf(run, readLog(run.log), e.abs, { rel: e.rel, test: e.test, check: true, config: hs.config });
  return { ...read, code: run.code, log: run.log, signal: run.signal };
}

/** Send each of `paths`; the first send that failed, with the path, or null. */
function send(hs, paths, label) {
  for (const [index, rel] of paths.entries()) {
    const sent = call(hs.hosted.send, { ...hs.env, INFERNO_FILE: rel }, hs.session.log(`${label}-${index + 1}`));
    if (sent.code !== 0) return { ...sent, rel };
  }
  return null;
}

/** Send what a shared build changed, `paths`, into the session it runs in; a failed send leaves its entries `missed`. */
function syncBuild(hs, paths, label) {
  if (!hs.started || noVerdict(hs)) return {};
  hs.sent = true;
  const sent = send(hs, paths, label);
  if (sent && sent.signal) return stopOn(`send of ${sent.rel}`, sent.signal);
  if (sent) hs.missed = { why: `the send of ${sent.rel} into the session failed (exit ${sent.code} -> ${sent.log})`, code: sent.code, log: sent.log };
  return {};
}

/** Once a shared build's files are back in the tree, send `paths` back into the session too. */
function syncBack(hs, paths) {
  if (!hs.sent) return {};
  hs.sent = false;
  if (unseal(hs.session).length > 0) return { stopped: UNSEALED };
  const back = send(hs, paths, 'back-build');
  if (back && back.signal) return stopOn(`send of ${back.rel}`, back.signal);
  if (back) {
    hs.lost = { why: `the send of ${back.rel} back into the session failed (exit ${back.code} -> ${back.log}), ` +
      'so the session may still hold the switches of the shared build and the rest of the session stopped' };
  }
  return {};
}

/** Run entry `e`'s test in the session on what its copy holds now, and read the verdict. */
function judged(hs, e, prefix, label) {
  const run = runIn(hs, e, prefix, label);
  const read = verdictOf(run, readLog(run.log), e.abs, { rel: e.rel, test: e.test, checks: hs.checks || [], config: hs.config });
  return { ...read, code: run.code, log: run.log, signal: run.signal };
}

/** One mutant in the session: written, resealed, sent, run, put back and sent back. */
function mutant(hs, e, prefix) {
  const { session, verdicts } = hs;
  const line = session.original(e.rel).split('\n')[e.n - 1];
  session.write(e.rel, new Map([[e.n, line.slice(0, e.col) + e.replace + line.slice(e.col + e.find.length)]]));
  // The seal went back before the open and after the mutant before, so this reseal finds none left.
  const failed = reseal(session, hs.sealed, [e.rel], `own-${e.k}`);
  if (failed) {
    session.putBack(e.rel);
    if (failed.left) return { stopped: UNSEALED };
    verdicts.set(e.k, unsealedVerdict(failed));
    return failed.signal ? { stopped: `the reseal of entry ${e.k} ended on ${failed.signal}, so the batch stopped` } : {};
  }
  const paths = [e.rel, ...session.seal.paths.map((record) => record.file)];
  const sent = send(hs, paths, `send-${e.k}`);
  if (sent && sent.signal) return stopOn(`send of ${sent.rel}`, sent.signal);
  let verdict = sent ? { caught: null, why: `the send of ${sent.rel} into the session failed (exit ${sent.code} -> ${sent.log})`, code: sent.code, log: sent.log, unrun: true } : null;
  if (!verdict) verdict = (e.exit ? hostVerdict : judged)(hs, e, prefix, `session-${e.k}`);
  verdicts.set(e.k, verdict);
  session.putBack(e.rel);
  if (unseal(session).length > 0) return { stopped: UNSEALED };
  if (verdict.signal) return { stopped: `the test of entry ${e.k} ended on ${verdict.signal}, so the batch stopped` };
  const back = send(hs, paths, `back-${e.k}`);
  if (back && back.signal) return stopOn(`send of ${back.rel}`, back.signal);
  if (back) {
    hs.lost = { why: `the send of ${back.rel} back into the session failed (exit ${back.code} -> ${back.log}), ` +
      `so the session may still hold the mutant of entry ${e.k} and the rest of the session stopped` };
  }
  return {};
}

/**
 * Run entry `e` as a mutant of its own in the session, opening it first when this is the first
 * entry it serves. Returns `{stopped}` when the batch must stop, and `ran` once the mutant was written.
 */
async function inSession(hs, e, prefix = '') {
  const signal = await hs.signalled(hs.session);
  if (signal) return { stopped: signal };
  const opened = openOnce(hs);
  if (opened.stopped) return opened;
  if (hs.lost) {
    hs.verdicts.set(e.k, { caught: null, ...hs.lost, unrun: true });
    return {};
  }
  // A reseal that failed for the mutant before left its paths in the tree, though never in the session.
  if (unseal(hs.session).length > 0) return { stopped: UNSEALED };
  const red = redAsIs(hs, e, (label) => judged(hs, e, prefix, label));
  if (red) return leaveUnrun(hs, e, red);
  const held = await hs.signalled(hs.session);
  if (held) return { stopped: held };
  return { ...mutant(hs, e, prefix), ran: true };
}

/**
 * Close the session a killed batch left open, from its record in `entry`, the journal read from
 * `journal`, and drop the record from `entry`, which every later write of that journal starts
 * from. Returns the line that says what happened, none when no session was open.
 */
function closeLeft(tree, entry, journal) {
  const left = entry.session;
  if (!left) return [];
  const log = path.join(path.dirname(journal), `mutate-recover-${lib.stamp()}-${process.pid}-close.log`);
  const closed = call(left.close, { INFERNO_TREE: tree, INFERNO_SESSION: left.dir }, log);
  delete entry.session;
  return [closed.code === 0 ? 'closed the host session an interrupted mutate left open'
    : `the close of the host session an interrupted mutate left open failed (exit ${closed.code} -> ${closed.log}); close it on the host by hand`];
}

module.exports = {
  askAsIs, hostVerdict,
  closeLeft, closeOnce, hostSession, inSession, joinLeft, joinTests, leaveJoined, noVerdict, openOnce, runIn, sessionOf, sessionTests, syncBack, syncBuild,
  unsealedVerdict, validateSession,
};
