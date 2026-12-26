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
 *   - the criterion claims the path as printed: it stands in a code span of its own as the object of a
 *     verb of printing that is the command's, or in the list that verb opens (`claimsPrint`). A list goes
 *     on over the words that stand between its paths and over no others, and it counts only when what
 *     stands behind its last path ends it: "and `src/b.ts` reads it" is a sentence about src/b.ts. A count
 *     of 0 and the test a criterion names as `<path>` :: <case> are no printed files.
 * So both halves know the words of a list, never those of a clause, and a claim in other words is let
 * through: a missed one costs an amend at the intent review, a false one stops a run.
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
const PRINTS = '(?:^\\s*(?:(?:in|on|over|at|from|after|under)\\b(?:(?!\\band\\b)[^,;:])*\\s)?|[,)]\\s*|\\b(?:and|must|should|will|to|still|now|then|only|both|also|it|which)\\s+)' +
  '(?:(?:print|list|show|name|find|return|give|report|yield)s?|outputs)\\b';
/** Any word of absence or denial, but for the 0 a command exits with, and of a condition, another time or another tree. */
const DENIES = /\b(?:no|not|never|nothing|none|neither|without|except|but|instead|rather|unlike|outside|empty|zero|exits [1-9]|if|unless|when|used|base)\b|n't\b|(?<!\bexits? )\b0\b/i;
/** The words that close a list, "and no other", or open it with an exception, "nothing but": they deny none of its paths. */
const CLOSES = /\b(?:no|nothing|none)(?:\s+\w+)?\s+(?:others?|else|but|except)\b/gi;
/** What ends a sentence, and the words that go on with its list in the next one. */
const BREAKS = /\.(?:\s|$)|;\s+(?!(?:and|or)\b)\w/;
const GOES_ON = /\.(?=\s+(?:they|these)\s+are\b)/gi;

/**
 * The words that may stand around the paths of a list. All else says something of a path, or of another
 * thing: a word that is not here ends the list, so a new one is added only when no clause can open with it.
 */
const SPAN = '`_+`';
const REMARK = '\\([^()]*\\)';
const ASIDE = ',\\s*as\\b[^,;:.()]*(?=,)';
const COUNT = '(?:\\d+|one|two|three|four|five|six|seven|eight|nine|ten)';
const NOUN = '(?:files?|paths?|names?|pages?|tests?)';
/** What stands between a verb of printing and the path it has as its object, with nothing else named between them. */
const DIRECT = new RegExp(`${PRINTS}(?:\\s|\\bonly\\b|\\b(?:it|${COUNT})\\s+(?:in|for)\\b)*$`, 'i');
/** What stands between them where a list may begin, and the ways to open one without such a verb: "is", ":", "its output is". */
const OPENS = new RegExp(`${PRINTS}(?:(?:[\\s,:(]|${SPAN}|${REMARK}|\\b(?:only|exactly|the|these|both|than|and|that\\s+\\w+\\s+it|${COUNT}|${NOUN})\\b)*` +
  '|[^,;:.]*\\b(?:they|these)\\s+are\\W*)$|^\\W*(?:is\\b|:)\\W*$|\\bits\\s+(?:list|output)\\s+(?:is|are)\\W*$', 'i');
/** What goes on behind the object of a verb and says nothing of it that could deny it: not a second path, nor how or where the first is found. */
const OBJECT = new RegExp(`^(?:\\s|${REMARK})*(?:[,:]|and\\b(?!\\s+\`)|once\\b)`, 'i');
/** One more path of a list, with what stands before it. */
const NEXT = `(?:[\\s,;]|${REMARK}|${ASIDE}|\\b(?:and|or|then|the|its|${NOUN})\\b)*${SPAN}`;
/** How a list ends for certain behind its last path. */
const ENDS = `(?:\\s|${REMARK})*(?:(?:alone|only)\\b(?:\\s|${REMARK})*)?` +
  '(?:$|[;)]|\\.(?:\\s|$)|,\\s*so\\b|,?\\s*(?:and|but)\\s+(?:exits|nothing|no)\\b|,?\\s*(?:no|nothing)(?:\\s+\\w+)?\\s+(?:others?|else)\\b)';
const LIST = new RegExp(`^(?:${NEXT})*(?=${ENDS})`, 'i');
const ASIDES = new RegExp(`${REMARK}|${ASIDE}`, 'gi');

/** Where the paths of the list that a first path opens begin in `behind`, the text behind it; null when the sentence goes on as no list. */
function listed(behind) {
  const found = LIST.exec(behind);
  if (!found) return null;
  // A path in a remark or an aside is none of the list.
  const own = found[0].replace(ASIDES, (text) => ' '.repeat(text.length));
  return new Set([...own.matchAll(new RegExp(SPAN, 'g'))].map((match) => match.index));
}

/**
 * The paths a command is said for certain to print, by where each begins in the text behind the first, or null when
 * the first is not. `between` stands between the command and that path, `behind` stands behind it.
 */
function claimsPrint(between, behind) {
  const said = between.replace(GOES_ON, '').replace(CLOSES, '');
  const direct = DIRECT.test(said);
  if (DENIES.test(said) || BREAKS.test(said) || (!direct && !OPENS.test(said))) return null;
  return listed(behind) || (direct && OBJECT.test(behind) ? new Set() : null);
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

/** What joins a command to the sentence before it as one with a subject of its own. */
const JOINS = /(?:,|\b(?:and|then|while)\b)\s*$/;

/** The files a criterion names as what its commands print, each once. */
function printedFiles(tree, criterion) {
  const spans = [...criterion.matchAll(/(`+)(.+?)\1/g)].map((match) => ({ text: match[2].trim(), from: match.index, to: match.index + match[0].length }));
  // Each span as a blank of its own length, so a word in one is no word of the sentence.
  const said = criterion.replace(/(`+)(.+?)\1/g, (span) => `\`${'_'.repeat(span.length - 2)}\``);
  const printed = new Set();
  spans.forEach((command, at) => {
    if (!listsFiles(command.text)) return;
    for (const span of spans.slice(at + 1)) {
      if (COMMAND.test(span.text) && JOINS.test(said.slice(0, span.from))) return;
      const file = fileOf(tree, span.text);
      const list = file && claimsPrint(said.slice(command.to, span.from), said.slice(span.to));
      if (!list) continue;
      const others = spans.filter((other) => list.has(other.from - span.to)).map((other) => fileOf(tree, other.text));
      for (const one of [file, ...others]) if (one) printed.add(one);
      return;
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
