'use strict';

/**
 * Whether a command is heavy work, which the machine's build wrapper queues when one is installed.
 *
 * HEAVY holds the words that say so, and they are read in the whole command, but for the arguments of three forms in which this
 * reader knows for certain which word names what runs: a script file an interpreter reads, a script file that is the program itself,
 * and an npm script behind `run`. Behind that word the value of an option and a path count for nothing, since a file, a lane or an
 * intent may be named after a test, and the wrapper ends what it took for a build at its cap. The name of an option, a program the
 * script may start and any other word still count: `node scripts/shop.mjs test`.
 *
 * In every other form, as behind a tool or a wrapper of the host, nobody but that program knows an argument from what it runs, and
 * heavy work that reads light would pass the machine's queue. So such a command is judged whole, and the line itself is where the
 * shell fills in a word or run-check-shell.cjs does not read it.
 */

const path = require('path');

const { commandsOf } = require('./run-check-shell.cjs');

const HEAVY = /\b(build|test|tests|cargo|playwright|vitest|verify[:-]integration)\b/i;
/** The shell's own commands that do no work: its probes, as in `test -f x`, and a step into a folder. What a substitution among their words runs is a command of its own. */
const LIGHT = new Set(['test', '[', '[[', 'cd', 'mkdir', 'export']);
const PROBES = /(^|[;&|(]\s*)test\s+(!\s+)?-[a-zA-Z]\b[^;&|)]*/g;
const INTERPRETER = /^(?:node|deno|bun|tsx|ts-node|python|ruby|perl|php|pwsh|(?:ba|z|da|k)?sh)[\d.]*$/;
const SHELL = /^(?:ba|z|da|k)?sh$/;
const SCRIPT = /^\S*\.(?:[cm]?[jt]s|sh|py|rb|pl|php|ps1)$/i;
/** The options of an interpreter that read a file ahead of its script, and the one that runs a module in the place of one. */
const LOADS = /^(?:-r|--require|--import|--loader|--experimental-loader)$/;
const MODULE = '-m';
const MANAGER = new Set(['npm', 'pnpm', 'yarn', 'bun']);
const RUN = new Set(['run', 'run-script']);
/** A test runner that HEAVY does not name: where one runs, the files it is given say that it runs tests, so the whole command counts. */
const RUNNER = /\b(?:jest|mocha|ava|tap|karma|cypress|pytest|unittest|tox|phpunit|pest|rspec|bats|behave)\b/i;
/** What lies in a folder of programs. */
const PROGRAM = /(?:^|\/)\.?bin\//;
const FILE = /[\\/]|\.(?:[cm]?[jt]sx?|json|ya?ml|toml|md|txt|log|html?|css|sh|py|rb|php|rs|go|java|kt|cs)$/i;
/** The option of a shell whose value is the command itself, as in `bash -lc "npm test"`. */
const CODE = /^-[a-z]*c$/;
/** The options that take no value anywhere, so the word behind one is no value. */
const SWITCH = /^(?:-[qsvy]|-j\d+|--(?:quiet|silent|verbose|yes|debug|ci|no-[\w-]+))$/;
/** A worktree carries the name of its intent, which says nothing of a script in it. */
const IN_WORKTREE = /^.*\/\.worktrees\/[^/]+\//;

/** Whether the text of a command, without the probes in it, holds a word of HEAVY. */
const holds = (text) => HEAVY.test(text.replace(PROBES, '$1'));
const isOption = (text) => /^-./.test(text || '');
/** Whether the word at `at` may be the value of the option before it. */
const isValue = (texts, at) => isOption(texts[at - 1]) && texts[at - 1] !== '--' && !texts[at - 1].includes('=') && !SWITCH.test(texts[at - 1]);

/** Whether only options, with what may be their values, stand in `texts` between the places `from` and `to`. */
const onlyOptions = (texts, from, to) => texts.slice(from + 1, to).every((text, index) => isOption(text) || isValue(texts, from + 1 + index));

/** Where the word stands that names what a command runs, or -1 for a form nobody knows here. */
function named(texts) {
  if (SCRIPT.test(texts[0])) return 0;
  const reader = texts.findIndex((text) => INTERPRETER.test(path.posix.basename(text)));
  const at = reader < 0 ? -1 : texts.findIndex((text, index) => index > reader && SCRIPT.test(text) && !LOADS.test(texts[index - 1]));
  if (at > 0 && onlyOptions(texts, reader, at) && !texts.slice(reader, at).includes(MODULE)) return at;
  const manager = texts.findIndex((text) => MANAGER.has(text));
  const run = manager < 0 ? -1 : texts.findIndex((text, index) => index > manager && RUN.has(text));
  return run > 0 && onlyOptions(texts, manager, run) && !isOption(texts[run + 1]) ? run + 1 : -1;
}

/** Whether the simple command `words` of `line` is heavy. */
function judge(words, line) {
  const texts = words.map(({ text }) => text);
  const sure = (from, to) => words.slice(from, to).every((word) => word.sure);
  if (words[0].sure && LIGHT.has(texts[0])) return false;
  const shell = texts.findIndex((text, index) => CODE.test(text) && texts.slice(0, index).some((one) => SHELL.test(path.posix.basename(one))));
  const code = shell >= 0 && texts[shell + 1];
  if (code && sure(0, words.length)) return isHeavy(code) || holds([...texts.slice(0, shell), ...texts.slice(shell + 2)].join(' '));
  const at = named(texts);
  if (at < 0) return holds(sure(0, words.length) ? texts.join(' ') : line);
  if (!sure(0, at + 1)) return holds(line);
  // In front of that word a path behind an option is its value, as in `npm --prefix packages/tests run lint`.
  const front = texts.slice(0, at + 1).filter((text, index) => index === at || !(isValue(texts, index) && /\//.test(text))).map((text) => text.replace(IN_WORKTREE, ''));
  const all = texts.join(' ');
  if (front.some((text) => HEAVY.test(RUNNER.test(text) ? all : text))) return true;
  return texts.some((text, index) => {
    if (index <= at) return false;
    if (isOption(text)) return HEAVY.test(text.split('=')[0]);
    // The script may start a program it is given.
    const mayRun = !FILE.test(text) || SCRIPT.test(text) || PROGRAM.test(text);
    return !isValue(texts, index) && mayRun && (words[index].sure ? HEAVY.test(RUNNER.test(text) ? all : text) : holds(line));
  });
}

/** Whether the machine's build wrapper should queue `command`. */
function isHeavy(command) {
  const commands = commandsOf(command);
  if (commands === null) return holds(command);
  return commands.some((words) => judge(words, command));
}

module.exports = { isHeavy };
