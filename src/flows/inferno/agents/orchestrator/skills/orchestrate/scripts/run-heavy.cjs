'use strict';

/**
 * Whether a command is heavy work, which the machine's build wrapper queues when one is installed.
 *
 * What counts is what it runs: its program, the script or the tool an interpreter or a launcher starts, the subcommand, and the name
 * of an option, as in `node --test`. The value of an option and a later path count for nothing: a file or an intent may be named after
 * a test, and the wrapper ends what it took for a build at its cap.
 *
 * Where a word may be either it counts, as it always did: a bare word behind an option of a tool, since only the tool knows whether it
 * is the subcommand (`npm --silent test`), every word of a test runner that HEAVY does not name, and the whole of a line that
 * run-check-shell.cjs does not read.
 */

const path = require('path');

const { commandsOf } = require('./run-check-shell.cjs');

const HEAVY = /\b(build|test|tests|cargo|playwright|vitest|verify[:-]integration)\b/i;
/** What runs the next word that is no option, and what reads that word as its script. */
const LAUNCHER = new Set(['npx', 'bunx', 'dlx', 'exec', 'run', 'env', 'command', 'nice', 'nohup', 'stdbuf', 'sudo', 'timeout', 'xvfb-run', 'c8', 'nyc']);
const INTERPRETER = new Set(['node', 'deno', 'bun', 'tsx', 'ts-node', 'python', 'python3', 'ruby', 'perl', 'php', 'pwsh', 'bash', 'sh', 'zsh', 'dash', 'source', '.']);
/** The options of an interpreter that take the next word, which is not its script. */
const LOADS = /^(?:-r|--require|--import|--loader|--experimental-loader)$/;
/** The option of a shell whose value is the command itself, as in `bash -lc "npm test"`. */
const CODE = /^-[a-z]*c$/;
const RUNNER = /^(?:jest|mocha|ava|tap|karma|cypress|pytest|unittest|tox|phpunit|rspec|bats)$/;
/** The shell's own probes, as in `test -f x`. What a substitution among their words runs is a command of its own. */
const PROBE = new Set(['test', '[', '[[']);
const PROBES = /(^|[;&|(]\s*)test\s+(!\s+)?-[a-zA-Z]\b[^;&|)]*/g;
const FILE = /[\\/]|\.(?:[cm]?[jt]sx?|json|ya?ml|toml|md|txt|log|html?|css|sh|py|rb|php|rs|go|java|kt|cs)$/i;
const COUNT = /^\d[\d.]*[smhd]?$/;
/** A worktree carries the name of its intent, which says nothing of a script in it. */
const IN_WORKTREE = /^.*\/\.worktrees\/[^/]+\//;

const nameOf = (word) => path.posix.basename(word);

/** The words of one simple command that say what it runs. */
function says(words) {
  const said = [];
  let starts = true; // the next word that is no option names what runs
  let reads = false; // an interpreter stands in front of it
  let script = false; // its script was named, so a bare word behind an option is the value of that option
  let option = null; // the option right before this word
  for (const word of words) {
    if (word === '--') {
      starts = starts || script;
      option = null;
    } else if (/^-./.test(word)) {
      said.push(word.split('=')[0]);
      option = word.includes('=') ? null : word;
    } else {
      const own = starts ? !COUNT.test(word) && !(reads && LOADS.test(option)) : !(script && option && !CODE.test(option)) && !FILE.test(word);
      option = null;
      if (!own) continue;
      const name = nameOf(word);
      if (starts && RUNNER.test(name.replace(/\.\w+$/, ''))) return words;
      said.push(/\s/.test(word) ? (isHeavy(word) ? word : '') : word.replace(IN_WORKTREE, ''));
      const before = starts;
      const interpreter = INTERPRETER.has(name);
      if (script && !before) continue;
      starts = interpreter || LAUNCHER.has(name);
      script = before && reads && !starts;
      reads = interpreter || (reads && starts);
    }
  }
  return said;
}

/** Whether the machine's build wrapper should queue `command`. */
function isHeavy(command) {
  const commands = commandsOf(command);
  if (commands === null) return HEAVY.test(command.replace(PROBES, '$1'));
  return commands.map((words) => words.map(({ text }) => text)).filter(([program]) => !PROBE.has(program)).some((words) => says(words).some((word) => HEAVY.test(word)));
}

module.exports = { isHeavy };
