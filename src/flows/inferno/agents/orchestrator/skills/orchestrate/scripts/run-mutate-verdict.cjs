'use strict';

const fs = require('fs');
const path = require('path');

const { refusal } = require('./run-check-refused.cjs');

/**
 * Whether a red run caught the mistake. A mistake is caught only when its test ran and noticed it.
 * A build that failed, a file that does not parse and a run something killed never got that far,
 * so each reads no verdict, with the reason. Past those, a red run is caught only when it printed
 * a test summary that reports a failure: a run that never reached a test (remote-run refusing, a
 * disk-ceiling stop, a missing binary, a wrapper error) prints none, and a summary of `fail 0`
 * under a non-zero exit names no failing test, so both read no verdict too.
 *
 * The summaries read are node --test's `ℹ fail N` (node 24) or `# fail N` (TAP, older node), cargo's
 * `test result: FAILED`, vitest's `Tests  N failed` or `Test Files  N failed`, Playwright's
 * `N failed` and Jest's `Tests: N failed`, each with N at least 1. Cargo's is read past what cargo
 * says itself (`withoutCargo`), which may stand in the middle of it.
 *
 * Cargo marks a failed build with `error: could not compile` or a rustc `error[E....]`, and a test
 * binary something killed with `(signal: 9, SIGKILL`. A compiler a signal ended fails the build the
 * same way, so a failed build whose compiler line reads `killed by signal N` or `terminated with
 * signal N` (sccache, rustc, the linker) is a kill: the machine's doing, not the mutant's. A
 * `could not compile` of a crate no mutated file belongs to is never the mutant's doing either. A
 * file belongs to the package of the nearest Cargo.toml above it; when any mutated file has none,
 * every failed build is the mutant's, as before. Node marks a file it could not parse with the
 * source frame `<file>:<line>` above a SyntaxError whose first stack frame is node's module loader,
 * under CommonJS, ES modules and type stripping alike. A SyntaxError the code throws while it runs
 * has the code's own frame there, so it stays caught. Vitest marks it with `Transform failed`
 * (esbuild, oxc) or `Parse failure` (rollup, rolldown) above `File: <file>`, and a Svelte file with
 * `CompileError: <file>:<line>:<column>`. Only a parse failure in the mutated file counts, named by
 * its path in the tree or by that path in the copy of the tree a host's wrapper ran the test in. A
 * module that cannot be resolved still reads caught, since no runner ties that failure to the
 * mutated line.
 *
 * A runner outlives a test file or a worker something killed, counts it as a failure and exits 1.
 * node --test's TAP report and Playwright name the signal, and node's spec report drops it: a whole
 * file that failed there with no failing test and no error reads no verdict, and the reason names the
 * TAP report. A run on this machine during which the kernel ended a process for want of memory reads
 * none either (run-mutate-oom.cjs). A wrapper on another machine says it by exiting 137. None of
 * these is asked of a plain check but the kernel's count, since a check prints no runner's report.
 *
 * A green run is a survivor only when a test ran. A filter that selects none exits 0 too, as after a
 * correction renamed the case it named, so such a run reads no verdict with NO_TEST as its reason. Cargo
 * says it with a `running 0 tests` line for every binary and vitest with a `Tests` line of skipped ones
 * alone. node --test counts the test file itself as one that passed, so only a regex of the host's
 * `mutate.no_tests` can tell it there.
 *
 * A check (a contract script, a lint) prints no runner's summary. A host that lists it under
 * `mutate.checks` names the line it prints on a finding, and a red run of it that printed that line
 * is caught (run-mutate-host.cjs). An entry that says `check: true` is read by its exit code, past
 * every guard above (run-mutate-check.cjs). For any other red run with no summary, of a command that
 * starts no runner read here, the reason names the ways a check reads a verdict. A package script
 * named test may start one, so it is no check by its exit code, and its reason names the ways one that
 * starts none reads a verdict all the same.
 *
 * A shell exits 127 for a command it could not find and 126 for one it could not execute, never
 * for a test that noticed a mistake: the tree the test ran in lacks what it calls. Past a kill, a
 * failed build and a parse failure, such a run reads no verdict with a reason of its own: the exit,
 * the last line of the log's tail that names why a command could not run (else its last line), and
 * what the host does. A failing summary or a check's finding line still reads caught, since the test
 * ran and noticed, and so does an entry that says `check: true`: its check was green on the tree as
 * it is, so the command is there and a 126 or 127 on the mutant is the mutant's.
 *
 * An exit that says the run has no verdict wins over every line its log holds. `timeout`, and a
 * wrapper that caps its runs with it, ends 124: the tests that failed before the cut may have failed
 * on the machine that was too slow to finish. A run whose last line is the host's
 * `verification.refused` line was refused (run-check-refused.cjs), and a red above that line is one
 * the wrapper itself took back: a try it was about to repeat, or a run whose lock ended under it.
 */

/** Exit codes of a run ended from outside: its time limit, then SIGINT, SIGKILL and SIGTERM. */
const KILLED = new Set([124, 130, 137, 143]);
const KILL_SIGNALS = new Set(['SIGINT', 'SIGKILL', 'SIGTERM']);
const SIGNAL_NAMES = { 2: 'SIGINT', 9: 'SIGKILL', 15: 'SIGTERM' };
const ANSI = /\x1b\[[0-9;]*m/g;

/**
 * What cargo itself prints once a test binary failed: its line, in quotes of its version, and under --no-fail-fast the
 * list of every target that failed. It goes to stderr while the binary's last lines are still on their way through
 * stdout, so in a log that holds both it may stand in the middle of any of them, the summary's too. A summary that
 * starts a line behind it still does, whatever a wrapper put in front of cargo's.
 */
const CARGO_SAID = /error: (?:(?:test|doctest) failed, to rerun pass (?:`[^`\n]*`|'[^'\n]*')|\d+ targets? failed:(?:\r?\n {4}`[^`\n]*`)+)(?:\r?\n(?!test result: ))?/g;

/** An ANSI-stripped log as the test binaries wrote it, for a reader of cargo's `test result:` lines alone: any other line may quote cargo's. */
const withoutCargo = (text) => text.replace(CARGO_SAID, '');

const CARGO_SUMMARY = /^test result: FAILED\b/m;
// A summary line that reports at least one failure, per other runner, on the ANSI-stripped log.
const FAILED_SUMMARY = [
  /^(?:#|ℹ) fail [1-9]\d*\b/m,
  /^[ \t]*(?:Test Files|Tests)[ \t]+[1-9]\d* failed\b/m,
  /^[ \t]*[1-9]\d* failed\b/m,
  /^Tests:[ \t]+[1-9]\d* failed\b/m,
];

// A package script named test, which starts a runner or a plain check: its name does not say.
const SCRIPT = /(?:^|[\s;&|('"])(?:npm|pnpm|yarn|bun)\s+(?:run\s+)?test\b/;
// A command that starts a runner whose summary is read above.
const NAMED_RUNNER = new RegExp([
  /(?:^|[\s;&|('"])node\b[^;&|]*\s--test(?=[\s=]|$)/.source,
  /(?:^|[\s;&|('"/])cargo\s+(?:\+\S+\s+)?(?:test|nextest)\b/.source,
  /(?:^|[\s;&|('"/])(?:vitest|jest)\b/.source,
  /(?:^|[\s;&|('"/])playwright\s+test\b/.source,
].join('|'));
const RUNNER = new RegExp(`${NAMED_RUNNER.source}|${SCRIPT.source}`);
// What may stand before the runner in its own part of a command: a variable, a shell, a limit, and the path to it.
const LEAD = /^\s*(?:(?:!|\w+=\S*|env|sh|bash|npx|timeout\s+\S+|nice\s+-n\s+\S+)\s+)*(?:\S*\/)?/;

/** Whether a part of `command` starts a test runner. A runner's name inside an argument or a quoted text starts none. */
function startsRunner(command) {
  const bare = command.replace(/'[^']*'|"(?:\\.|[^"\\])*"/g, '""');
  return bare.split(/[;&|(\n]+/).some((part) => (RUNNER.exec(part.replace(LEAD, '')) || { index: -1 }).index === 0);
}

/** Whether the one thing in `command` that may start a runner is a package script named test. */
const runsScript = (command) => SCRIPT.test(command) && !NAMED_RUNNER.test(command);

// The line a runner prints for a process of the run that a signal ended: node --test's TAP report of
// a test file, and Playwright's of a worker.
const RUNNER_SIGNAL = [
  /^[ \t]*exitCode: ~\n[ \t]*signal: '(SIG[A-Z0-9]+)'[ \t]*$/m,
  /\bworker process exited unexpectedly \(code=null, signal=(SIG[A-Z0-9]+)\)/,
];
const TAP_HOW = 'run it with --test-reporter=tap, whose report names its exit or its signal';
const CHECK_HINT = 'a plain check reads a verdict only as a batch entry that says check: true; else end the criterion\'s line ' +
  'with (gate: <name>), or have the host list the check and its finding line under mutate.checks';
const LISTS_SCRIPT = 'the host list this one under mutate.checks, with a match that takes it and the line it prints on a finding';
const SCRIPT_HINT = 'a package script named test that starts no test runner reads a verdict only as the bare command it runs, in an entry that says ' +
  `check: true, or by having ${LISTS_SCRIPT}`;

/** Why a green run gives no verdict: its filter selected no test. */
const NO_TEST = 'its test selects no test';

/** Whether the log of a green run says that its command selected no test, by the defaults or a regex of the host's `mutate.no_tests`. */
function selectsNone(text, config = {}) {
  const clean = String(text || '').replace(ANSI, '');
  const cargo = [...clean.matchAll(/^running (\d+) tests?$/gm)];
  if (cargo.length > 0 && cargo.every((line) => line[1] === '0')) return true;
  if (/^[ \t]*Tests[ \t]+\d+ skipped \(\d+\)[ \t]*$/m.test(clean)) return true;
  return ((config.mutate && config.mutate.no_tests) || []).some((source) => new RegExp(source, 'm').test(clean));
}

/** What exit 126 and 127 say about the test's command, and about the tree it ran in. */
const MISSING = {
  126: { said: 'could not be executed', tree: 'holds that command but cannot run it' },
  127: { said: 'was not found', tree: 'lacks that command' },
};
/** The last lines of a log read for one that names why a command could not run, and the length a named line is cut to. */
const TAIL = 20;
const LINE_MAX = 200;
const NAMES_FAILURE = /not found|Permission denied|cannot execute|No such file or directory/;

function rustBuildFailed(text) {
  return /^error: could not compile `/m.test(text) || /^error\[E\d{4}\]/m.test(text);
}

/** The signal a compiler line of a failed build says ended the compiler, or null. */
function compilerKilled(text) {
  for (const line of text.split('\n')) {
    const said = /\b(?:killed by|terminated with) signal (\d+)\b/i.exec(line);
    if (said && SIGNAL_NAMES[said[1]]) return SIGNAL_NAMES[said[1]];
    if (/\bKilled signal terminated program\b/.test(line)) return 'SIGKILL';
  }
  return null;
}

const crateName = (name) => name.replace(/-/g, '_');

/** The package of the nearest Cargo.toml above `file`, up to the repository's root, or null. */
function crateOf(file) {
  let dir = path.dirname(file);
  for (;;) {
    const manifest = path.join(dir, 'Cargo.toml');
    if (fs.existsSync(manifest)) {
      const text = fs.readFileSync(manifest, 'utf8');
      const section = /^\[package\][ \t]*$([\s\S]*?)(?=^\[|(?![\s\S]))/m.exec(text);
      const name = section && /^[ \t]*name[ \t]*=[ \t]*["']([^"']+)["']/m.exec(section[1]);
      if (name) return crateName(name[1]);
    }
    const up = path.dirname(dir);
    if (up === dir || fs.existsSync(path.join(dir, '.git'))) return null;
    dir = up;
  }
}

/**
 * The crates a failed build names, when none is one a mutated file of `files` belongs to; null
 * when one is, when it names none, or when a file belongs to no crate this can tell.
 */
function othersFailed(text, files) {
  const failed = [...new Set([...text.matchAll(/^error: could not compile `([^`]+)`/gm)].map((m) => m[1]))];
  if (failed.length === 0 || files.length === 0) return null;
  const own = files.map(crateOf);
  if (own.some((name) => name === null)) return null;
  return failed.some((name) => own.includes(crateName(name))) ? null : failed;
}

/**
 * Whether `said`, a path a runner printed, is the mutated file: `abs`, or `rel` in the copy of the
 * tree a host's wrapper ran the test in, whose path is the copy's own.
 */
const isMutated = (said, abs, rel) => said === abs || Boolean(rel && said.endsWith(`/${rel}`));

function nodeParseFailed(lines, abs, rel) {
  for (let i = 0; i < lines.length; i += 1) {
    const header = /^\s*(?:file:\/\/)?(\/.+):\d+\s*$/.exec(lines[i]);
    if (!header || !isMutated(header[1], abs, rel)) continue;
    for (let j = i + 1; j < Math.min(lines.length, i + 8); j += 1) {
      if (!/^\s*SyntaxError\b/.test(lines[j])) continue;
      const frame = lines.slice(j + 1).find((line) => line.trim().length > 0) || '';
      if (/^\s*at .*\(node:internal\/modules\//.test(frame)) return true;
      break;
    }
  }
  return false;
}

function vitestParseFailed(lines, abs, rel) {
  for (let i = 0; i < lines.length; i += 1) {
    const svelte = /^\s*CompileError: (\/\S+?):\d+:\d+ /.exec(lines[i]);
    if (svelte && isMutated(svelte[1], abs, rel)) return true;
    if (!/Transform failed with \d+ error|Error: Parse failure\b/.test(lines[i])) continue;
    for (let j = i + 1; j < Math.min(lines.length, i + 30); j += 1) {
      if (/^\s*FAIL\s/.test(lines[j])) break;
      const file = /^\s*File: (\S+?)(?::\d+(?::\d+)?)?\s*$/.exec(lines[j]);
      // A root-relative `/src/s.ts` names the same file as its absolute path.
      if (file && file[1].startsWith('/') && (abs.endsWith(file[1]) || isMutated(file[1], abs, rel))) return true;
    }
  }
  return false;
}

/** The line of `text` a missing command's reason names, cut to `LINE_MAX`, or undefined when it holds none. */
function failureLine(text) {
  const lines = text.replace(ANSI, '').split(/[\r\n]+/).map((line) => line.trim()).filter(Boolean);
  const line = lines.slice(-TAIL).reverse().find((one) => NAMES_FAILURE.test(one)) || lines[lines.length - 1];
  return line && line.length > LINE_MAX ? `${line.slice(0, LINE_MAX)}...` : line;
}

/**
 * No verdict for a run that exited 126 or 127, with the reason, `missing` set; null for any other
 * exit. `text` is the run's log.
 */
function commandMissing(run, text) {
  const missing = MISSING[run.code];
  if (!missing) return null;
  const line = failureLine(text);
  return {
    caught: null,
    why: `the test's command ${missing.said} (exit ${run.code})${line ? `: ${line}` : ', and its log holds no line'}; the tree the test ran in ` +
      `${missing.tree}, and the host prepares that tree in the command mutate.run names or in mutate.session.open`,
    missing: true,
  };
}

/**
 * The test file node --test's spec report fails as a whole, without a failing test in it and without
 * the error that ended it, or null. That is what a killed test file leaves there, since that report
 * drops the signal. A file that crashed printed node's closing line, or the error that came after
 * its last test.
 */
function endedUnsaid(text) {
  const at = text.lastIndexOf('failing tests:');
  if (at === -1 || /^Node\.js v\d|generated asynchronous activity/m.test(text.slice(0, at))) return null;
  const whole = /^test at (.+):1:1\n✖ (.+?)(?: \([\d.]+ms\))?\n[ \t]+'test failed'[ \t]*$/gm;
  // Node 24 names the file by its path in the tree on both lines, node 20 by its full path on the second.
  const found = [...text.slice(at).matchAll(whole)].find(([, file, name]) => file.endsWith(name) || name.endsWith(`/${file}`));
  return found ? found[1] : null;
}

/** Why a red run in which something was killed gives no verdict, as its log tells it, or null. */
function killedInside(text) {
  for (const line of RUNNER_SIGNAL) {
    const said = line.exec(text);
    if (said) return `killed (${said[1]})`;
  }
  const file = endedUnsaid(text);
  return file ? `${file} ended without a failing test and without an error, as a killed test file does; ${TAP_HOW}` : null;
}

/**
 * The verdict of one run: `caught` true or false, or null with `why`, and with `unrun` when the host
 * never ran the test, so the entry stays owed (run-mutant-runs.cjs). `abs` is the mutated file;
 * without it only a build failure and a kill are read. `rel` is its path in the tree. `files` are
 * the mutated files a failed build is held to (`abs` alone by default), `test` the command as the
 * reviewer wrote it, and `checks` the host's checks, each `{match, finding}` as regexes, `check`
 * true when the test is a plain check, and `config` the host's config, whose
 * `verification.refused` marks a run the wrapper refused. `empty` marks a green run that selected no test.
 */
function verdictOf(run, text, abs, { rel = null, files = abs ? [abs] : [], test = null, checks = [], check: plain = false, config = {} } = {}) {
  if (run.signal) return { caught: null, why: `ended on ${run.signal}` };
  if (run.code === 0) return !plain && selectsNone(text, config) ? { caught: null, why: NO_TEST, empty: true } : { caught: false };
  if (KILLED.has(run.code)) return { caught: null, why: `killed (exit ${run.code}${run.code === 124 ? ', past its time limit' : ''})` };
  const refused = refusal(config, run.code, run.log, 0);
  if (refused) return { caught: null, why: `refused by the host's wrapper (exit ${run.code}): ${refused}`, unrun: true };
  if (run.oom) return { caught: null, why: `killed (the kernel ended ${run.oom} process${run.oom === 1 ? '' : 'es'} of this machine for want of memory while it ran)` };
  const clean = String(text || '').replace(ANSI, '');
  const signal = /\(signal: \d+, (SIG[A-Z]+)/.exec(clean);
  if (signal && KILL_SIGNALS.has(signal[1])) return { caught: null, why: `killed (${signal[1]})` };
  const inside = plain ? null : killedInside(clean);
  if (inside) return { caught: null, why: inside };
  if (rustBuildFailed(clean)) {
    const compiler = compilerKilled(clean);
    if (compiler) return { caught: null, why: `killed (${compiler})` };
    const others = othersFailed(clean, files);
    if (others) {
      return { caught: null, why: `the build of ${others.join(', ')} failed, and no mutated file belongs to ${others.length === 1 ? 'that crate' : 'those crates'}` };
    }
    return { caught: null, why: 'did not build' };
  }
  // node --test's TAP report prints what the test file wrote behind `# `.
  const lines = clean.split('\n').map((line) => line.replace(/^\s*# /, ''));
  if (abs && (nodeParseFailed(lines, abs, rel) || vitestParseFailed(lines, abs, rel))) return { caught: null, why: 'did not parse' };
  if (plain) return { caught: true };
  const missing = commandMissing(run, clean);
  const check = test === null ? null : checks.find((entry) => entry.finding && entry.match.test(test));
  if (check && check.finding.test(clean)) return { caught: true };
  if (!CARGO_SUMMARY.test(withoutCargo(clean)) && !FAILED_SUMMARY.some((summary) => summary.test(clean))) {
    if (missing) return missing;
    const why = `no test summary reports a failure (exit ${run.code})`;
    if (test === null || check || NAMED_RUNNER.test(test)) return { caught: null, why };
    return { caught: null, why: `${why}: ${runsScript(test) ? SCRIPT_HINT : CHECK_HINT}` };
  }
  return { caught: true };
}

/** A run's log, or nothing when it cannot be read. */
function readLog(file) {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch (error) {
    return '';
  }
}

module.exports = { KILLED, LINE_MAX, LISTS_SCRIPT, NO_TEST, TAIL, commandMissing, readLog, rustBuildFailed, runsScript, selectsNone, startsRunner, verdictOf, withoutCargo };
