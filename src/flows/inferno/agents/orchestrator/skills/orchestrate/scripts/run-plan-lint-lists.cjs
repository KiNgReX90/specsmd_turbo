'use strict';

/**
 * The plan lint's finding on a criterion that lists files a later item of its intent may edit
 * (run-plan-lint.cjs): "`git grep -l X -- src` prints `src/a.ts` and no other" is true until the item
 * behind it takes X out of that file. Its own review reads it on its own commit and finds it true, and
 * the intent review reads it on the last one and finds it false.
 *
 * A finding stops a plan, so it holds to what the line says for certain:
 *   - the command prints the names of files: a `grep -l` or `-c`, `git grep` or not, that is the last
 *     of its pipe. A count that prints a number alone, a quiet or negated grep, one whose output another
 *     command reads, one in another folder and one over a named commit list no file of the tree;
 *   - the criterion claims the path as printed: it stands in a code span of its own behind a verb of
 *     printing that is the command's (`claimsPrint`), up to the end of the list: a new sentence, the next
 *     command, or a word that denies the path or sets it apart. A count of 0, the test a criterion names
 *     as `<path>` :: <case>, and a path the sentence says something else of, are no printed files.
 * A claim it does not know is let through: a missed one costs an amend at the intent review, a false one
 * stops a run. A path in the list's own sentence that is named for another reason reads as printed.
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const { commandsOf } = require('./run-check-shell.cjs');
const { dependencies } = require('./run-manifest-paths.cjs');

/** The options of a grep that take the next word, and a cluster of short ones up to the one that takes a value. */
const LONG_VALUE = /^--(?:regexp|file|include|exclude|exclude-dir|exclude-from|label|max-count|max-depth|threads|(?:after-|before-)?context)$/;
const SHORT = /^-([^ABCDdefm]*)([ABCDdefm]?)(.*)$/s;
const COMMIT = /^[0-9a-f]{7,40}$/;

/** Whether one command, as the words bash hands it, is a grep that prints the names of the files it finds. */
function printsNames(command) {
  const words = command.map((word) => word.text);
  const at = words.indexOf('grep');
  const front = words.slice(0, at);
  if (at < 0 || front.includes('-C')) return false;
  const flags = new Set();
  const operands = [];
  let cut = -1; // how many operands stand in front of the `--`
  for (let i = at + 1; i < words.length; i += 1) {
    if (cut >= 0 || !/^-./.test(words[i])) operands.push(command[i]);
    else if (words[i] === '--') cut = operands.length;
    else if (words[i].startsWith('--')) {
      flags.add(words[i].split('=')[0]);
      if (LONG_VALUE.test(words[i])) i += 1;
    } else {
      const [, cluster, letter, attached] = SHORT.exec(words[i]);
      for (const flag of cluster + letter) flags.add(flag);
      if (letter && !attached) i += 1;
    }
  }
  const has = (...names) => names.some((name) => flags.has(name));
  const pattern = has('e', 'f', '--regexp', '--file') ? 0 : 1;
  const files = operands.slice(pattern);
  const git = front.includes('git');
  const commit = cut < 0 ? files.slice(0, 1).filter((word) => COMMIT.test(word.text)) : operands.slice(pattern, cut).filter((word) => word.text !== 'HEAD');
  if (has('q', '--quiet', '--silent') || (git && commit.length > 0)) return false;
  if (has('l', '--files-with-matches', '--name-only')) return true;
  if (!has('c', '--count') || has('h', '--no-filename')) return false;
  // A plain grep names the file beside its count only when it reads more than one.
  return git || has('r', 'R', 'H', '--recursive', '--dereference-recursive', '--with-filename') || files.length > 1 ||
    files.some((word) => word.glob || !word.sure) || (files.length === 0 && at > 0);
}

/** Whether a code span is a shell line that prints such a list for its reader. */
function listsFiles(span) {
  // Quoted and escaped text is blanked, so each sign that is left is the shell's own.
  const signs = span.replace(/'[^']*'|"(?:\\.|[^"\\])*"|\\./gs, (text) => '_'.repeat(text.length));
  let from = 0;
  const parts = [...signs.matchAll(/&&|\|\|?|;|$/g)].map(({ 0: sign, index }) => {
    const text = span.slice(from, index);
    from = index + sign.length;
    return { text, sign };
  });
  if (parts.some(({ text }) => /^\s*(?:cd|pushd)\s/.test(text))) return false;
  // Of the commands of one part, those of a substitution come first and the one that prints last.
  return parts.some(({ text, sign }) => sign !== '|' && !/^\s*!/.test(text) && printsNames((commandsOf(text) || []).pop() || []));
}

/** A verb of printing whose subject is the command: at the start, behind a comma, an `and` or a `must`, or behind where it ran. */
const PRINTS = new RegExp('(?:^\\s*(?:(?:in|on|over|at|from|after|under)\\b(?:(?!\\band\\b)[^,;:])*\\s)?|[,)]\\s*|\\b(?:and|must|should|will|to|still|now|then|only|both|also|it|which)\\s+)' +
  '(?:(?:print|list|show|name|find|return|give|report|yield)s?|outputs)\\b|(?:\\b(?:is|are)\\b|:)\\W*$', 'i');
/** Any word of absence or denial, but for the 0 a command exits with. */
const DENIES = /\b(?:no|not|never|nothing|none|neither|without|except|but|instead|rather|unlike|outside|empty|zero|exits [1-9])\b|n't\b|(?<!\bexits? )\b0\b/i;
/** The words that close a list, "and no other", or open it with an exception, "nothing but": they deny none of its paths. */
const CLOSES = /\b(?:no|nothing|none)(?:\s+\w+)?\s+(?:others?|else|but|except)\b/gi;
/** What ends a sentence, and the words that go on with its list in the next one. */
const BREAKS = /\.(?:\s|$)|;\s+(?!(?:and|or)\b)\w/;
const GOES_ON = /\.(?=\s+(?:they|these)\s+are\b)/gi;
const EXAMPLE = /\b(?:such as|for example|for instance|like)\b/i;
/** What stands behind a path that is a test's, or of which the sentence says something of its own. */
const OTHERWISE = /^\s*::|^\s+(?:is|has|holds|reads|stays|does|no|not|never)\b/;

/** Whether the text between a command and a path says for certain that the command prints the path. */
function claimsPrint(between) {
  const said = between.replace(/(`+)(.+?)\1/g, '``').replace(GOES_ON, '').replace(CLOSES, '');
  return PRINTS.test(said) && !DENIES.test(said) && !BREAKS.test(said);
}

/** A code span that is a command of its own: an everyday program opens it, or it holds an option. */
const COMMAND = /^(?:git|grep|npm|npx|node|test)\s|\s--?\w/;
const PATH = /^[\w@.()[\]$+-]+(?:\/[\w@.()[\]$+-]+)+\.\w+$/;

/** The file a code span names, or null: a path with a type, or any file the tree holds. One with a count of 0 names none. */
function fileOf(tree, span) {
  if (/:0$/.test(span)) return null;
  const file = path.posix.normalize(span.replace(/:\d+$/, ''));
  if (/\[[^\]]*$/.test(file)) return null;
  const at = path.join(tree, file);
  return PATH.test(file) || (fs.existsSync(at) && fs.statSync(at).isFile()) ? file : null;
}

/** The files a criterion names as what its commands print, each once. */
function printedFiles(tree, criterion) {
  const spans = [...criterion.matchAll(/(`+)(.+?)\1/g)].map((match) => ({ text: match[2].trim(), from: match.index, to: match.index + match[0].length }));
  const printed = new Set();
  spans.forEach((command, at) => {
    if (!listsFiles(command.text)) return;
    let begun = false;
    for (let i = at + 1; i < spans.length; i += 1) {
      const span = spans[i];
      const gap = criterion.slice(spans[i - 1].to, span.from);
      if (begun && (COMMAND.test(span.text) || BREAKS.test(gap) || DENIES.test(gap) || EXAMPLE.test(gap))) return;
      const file = OTHERWISE.test(criterion.slice(span.to)) ? null : fileOf(tree, span.text);
      if (file === null || (!begun && !claimsPrint(criterion.slice(command.to, span.from)))) continue;
      begun = true;
      printed.add(file);
    }
  });
  return [...printed];
}

/**
 * The findings on the criteria of `marked`, the open items no builder took as `{ id, criteria }`, one per
 * criterion and later item. `editable` holds what each open item may edit; `items` are the ledger's.
 */
function listFindings(tree, items, marked, editable) {
  return marked.flatMap(({ id, criteria }) => {
    const later = [...editable].filter(([other]) => dependencies(other, items).has(id));
    return criteria.flatMap((criterion, index) => {
      const printed = printedFiles(tree, criterion);
      return later.flatMap(([other, owned]) => {
        const files = printed.filter((file) => lib.ownedBy(file, owned, tree));
        return files.length === 0 ? [] : [`${id}: acceptance criterion ${index + 1} says its command prints ${files.join(', ')}, which ${other} may edit once ${id} has landed, ` +
          'so the list can be false on the tree that ships: claim what still holds then, such as the same command over paths no later item edits, ' +
          'or move the criterion to the last item that changes the list'];
      });
    });
  });
}

module.exports = { listFindings };
