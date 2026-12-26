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
 *   - the criterion claims the path as printed. The command is the subject of its own clause (`ISSUES`), and
 *     that clause is a plain claim: the path stands in a code span of its own as the object of the command's
 *     verb of printing, or in the list that verb opens (`claimsPrint`). A list goes on over the words that
 *     stand between its paths and over no others, and it counts only when what stands behind its last path
 *     ends it: "and `src/b.ts` reads it" is a sentence about src/b.ts. A count of 0 and the test a criterion
 *     names as `<path>` :: <case> are no printed files;
 *   - nothing in its sentence takes that back: no condition, time or other tree in front of the command, none
 *     of those and no denial behind the path, and no word of the later item itself.
 * So each part lists the few words that count and no clause of any other form, and a claim in other words is
 * let through: a missed one costs an amend at the intent review, a false one stops a run.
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

/** A code span whose text is blanked, `_` for a path or a name and `x` for a command, and any of the two. */
const SPAN = '`_+`';
const CODE = '`(?:_+|x+)`';
const REMARK = '\\([^()]*\\)';
const ASIDE = ',\\s*as\\b[^,;:.()]*(?=,)';
const COUNT = '(?:[1-9]\\d*|one|two|three|four|five|six|seven|eight|nine|ten)';
const NOUN = '(?:files?|paths?|names?|pages?|tests?)';

/** Where a command runs: in the tree the criterion is read on, over a path, or after another command. */
const PLACE = `(?:run\\s+)?(?:(?:in|on)\\s+(?:the|this)\\s+(?:item's\\s+)?tree|over\\s+${CODE}(?:\\s+and\\s+${CODE})*|after\\s+\`x+\`)`;
/**
 * What may stand right in front of a command that is the subject of its clause, the place it runs in aside: the start of
 * the sentence, one more command, or, as the group, what joins it to a clause that says something plain of a subject of its own.
 */
const ISSUES = new RegExp(`(?:^[^\\w\`]*(?:SC-\\d+:\\s+)?|^\\s*${CODE}\\s+and\\s+|([;:(]\\s*|\\band\\s+|,\\s+by\\s+))(?:(?:the\\s+command|running|${PLACE},?)\\s+)?$`, 'i');
const CLAUSE = new RegExp(`^\\s*(?:${CODE}|(?:the|a|an|each|every|one|two|both|all|only|exactly)\\b)[^]*` +
  '\\b(?:is|are|has|have|stays?|stands?|holds?|shows?|reads?|formats?|imports?|prints?|lists?|exits\\s+0)\\b', 'i');

/** The command's own verb of printing, right behind it but for the place it ran in, its exit and a word like "must". */
const MUST = '(?:(?:must|should|will|both|still|now|then|also|only)\\s+)*';
const RAN = `\\s*(?:,?\\s*${PLACE},?\\s+)?(?:${MUST}(?:exits?\\s+0|runs?)(?:\\s*,|\\s*,?\\s+and)\\s+)?`;
const PRINTS = `^${RAN}${MUST}(?:(?:print|list|show|name|find|return|give|report|yield)s?|outputs)\\b`;
/** What stands between that verb and the path it has as its object, with nothing else named between them. */
const DIRECT = new RegExp(`${PRINTS}(?:\\s|\\bonly\\b|\\b(?:it|${COUNT})\\s+(?:in|for)\\b)*$`, 'i');
/** What stands between them where a list may begin, and the ways to open one without such a verb: "is", ":", "its output is". */
const OPENS = new RegExp(`${PRINTS}(?:[\\s,:(]|${SPAN}|${REMARK}|\\b(?:only|exactly|the|these|both|than|and|that\\s+\\w+\\s+it|${COUNT}|${NOUN})\\b)*` +
  `(?:\\b(?:they|these)\\s+are\\W*)?$|^\\W*(?:is\\b|:)\\W*$|^${RAN}(?:the\\s+files\\s+of\\s+)?its\\s+(?:list|output)\\s+(?:is|are)\\W*$`, 'i');
/** The words that go on with a list in the next sentence, and those that open it with an exception, "nothing but": they deny none of its paths. */
const GOES_ON = /\.(?=\s+(?:they|these)\s+are\b)/gi;
const BUT = /\b(?:no|nothing|none)(?:\s+\w+)?\s+(?:others?|else|but|except)\b/gi;

/** The words that close a list, "and no other", "alone": each is read as one `!`. The item's own landing is no other time. */
const CLOSES = new RegExp(`,?\\s*(?:\\b(?:and|but)\\s+)?\\b(?:(?:no|nothing|none)(?:\\s+\\w+)?\\s+(?:others?|else)\\b|no\\s+${NOUN}\\b(?:\\s+(?:in|of|under|below)\\s+${CODE})?|(?:alone|only)\\b)`, 'gi');
const LANDS = /\bonce\s+(?:the|this)\s+item\s+(?:has\s+landed|lands)\b/gi;
/** One more path of a list, with what stands before it: a word that is not here ends the list, so a new one is added only when no clause can open with it. */
const NEXT = `(?:[\\s,;]|${REMARK}|${ASIDE}|\\b(?:and|or|then|the|its|${NOUN})\\b)*${SPAN}`;
/** How a list ends for certain behind its last path, and how its sentence goes on behind a closed one, or the one path that is a verb's object. */
const STOPS = '$|[;)]|\\.(?:\\s|$)|,\\s*so\\b|,?\\s*(?:and|but)\\s+exits\\s+0\\b';
const MORE = ':|,\\s*(?:and|which)\\b(?!\\s*,)|and\\b(?!\\s*[,`])';
const LIST = new RegExp(`^(?:${NEXT})*(?=(?:\\s|${REMARK})*(?:${STOPS}|!(?:\\s|${REMARK})*(?:${STOPS}|${MORE})))`, 'i');
const OBJECT = new RegExp(`^(?:\\s|${REMARK})*(?:${MORE})`, 'i');
const ASIDES = new RegExp(`${REMARK}|${ASIDE}`, 'gi');

/** Another time or tree than the one the criterion is read on, or a condition: with one in its sentence, a list is no plain claim. */
const TIMES = 'if|unless|when(?:ever)?|while|until|till|once|before|after(?!\\s+`)|later|next|yet|today|then(?!\\s+`)|for\\s+now|so\\s+far|base|ships?|shipped|final|exits\\s+[1-9]\\d*|fails?|red';
const DENIES = 'no|not|never|nothing|none|neither|without|except|but|instead';
const HEDGED = new RegExp(`\\b(?:${TIMES}|where|that|which|whether|back|breaks?|broken)\\b`, 'i');
const DENIED = new RegExp(`\\b(?:${DENIES})\\b|n't\\b`, 'i');
const TAKEN = new RegExp(`\\b(?:${TIMES}|items?|commit|${DENIES})\\b|n't\\b`, 'i');
/** Where a sentence ends, "e.g." aside, and where the text behind a path stops speaking of its list. */
const SENTENCE = /(?<!\.\w)\.[*_)]*\s+/;
const LEAVES = /(?<!\.\w)\.\s+(?!(?:once|after|until|when|later|from|on|in|at|it|this|that)\b)/i;

/** Whether the command behind `front`, the text of its criterion so far, is the subject of its own clause, and the clause no condition or denial. */
function issues(front) {
  const sentence = front.split(SENTENCE).pop();
  const found = ISSUES.exec(sentence);
  return Boolean(found) && (found[1] === undefined || CLAUSE.test(sentence)) && !HEDGED.test(sentence) && !DENIED.test(sentence.split(/;|,?\s+and\s/).pop());
}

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
  const said = between.replace(GOES_ON, '').replace(BUT, '');
  const direct = DIRECT.test(said);
  if (!direct && !OPENS.test(said)) return null;
  const rest = behind.replace(LANDS, (text) => ' '.repeat(text.length)).replace(CLOSES, (text) => '!'.padStart(text.length));
  if (TAKEN.test(rest.split(LEAVES)[0])) return null;
  return listed(rest) || (direct && OBJECT.test(rest) ? new Set() : null);
}

const PATH = /^[\w@.()[\]$+-]+(?:\/[\w@.()[\]$+-]+)+\.\w+$/;

/** The file a code span names, or null: a path with a type, or any file the tree holds. One with a count of 0 names none. */
function fileOf(tree, span) {
  if (/:0$/.test(span)) return null;
  const file = path.posix.normalize(span.replace(/:\d+$/, ''));
  if (/\[[^\]]*$/.test(file)) return null;
  const at = path.join(tree, file);
  return PATH.test(file) || (fs.existsSync(at) && fs.statSync(at).isFile()) ? file : null;
}

const SPANS = /(`+)(.+?)\1/g;

/** The files a criterion names as what its commands print, each once. */
function printedFiles(tree, criterion) {
  const spans = [...criterion.matchAll(SPANS)].map((match) => ({ text: match[2].trim(), from: match.index, to: match.index + match[0].length }));
  // Each span as a blank of its own length, so a word in one is no word of the sentence.
  const said = criterion.replace(SPANS, (span, ticks, text) => `\`${(/\s/.test(text.trim()) ? 'x' : '_').repeat(span.length - 2)}\``);
  const printed = new Set();
  spans.forEach((command, at) => {
    if (!listsFiles(command.text) || !issues(said.slice(0, command.from))) return;
    for (const span of spans.slice(at + 1)) {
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

/** Whether the words of a criterion name an item, in backticks or not: what it says of the list then holds until that item. */
const names = (criterion, id) => criterion.replace(SPANS, (span, ticks, text) => (text.trim() === id ? ` ${id} ` : ' ')).split(/[^\w-]+/).includes(id);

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
        return files.length === 0 || names(criterion, other) ? [] : [`${id}: acceptance criterion ${index + 1} says its command prints ${files.join(', ')}, which ${other} may edit once ${id} has landed, ` +
          'so the list can be false on the tree that ships: claim what still holds then, such as the same command over paths no later item edits, ' +
          'or move the criterion to the last item that changes the list'];
      });
    });
  });
}

module.exports = { listFindings };
