'use strict';

/**
 * A sweep: the stem of the words that carry a claim, held to every tracked line. A claim, a phrase or a name stands in more
 * places than anybody lists, and in other grammatical forms than the one a reader named, so a correction is held to
 * `git grep -n -i <stem>` and never to a list of files (run-correction.cjs).
 *
 * The pattern is text from a plan. It goes to git as one argument, as a basic expression whatever the host sets, and never
 * through a shell. One with a space in it is a sentence, and the sentence is what the other forms of a claim escape. A space
 * has more spellings than anybody lists, so beside the plain ones (`patternProblem`) a pattern is judged by what it matches:
 * words with a space between them, of which it matches no single one (`sentenceProblem`).
 *
 * Every tracked text file counts, the brief, the decisions and the specs of the item's own intent too, since a reader of the plan
 * believes them. What can never come clean does not: the line that holds a sweep, what quotes a fault as it was and nobody
 * rewrites (the ledger, the log of causes, the halt notes, and the reviews, causes, notes, explained findings, evidence and
 * scans of an intent), a closed intent, and the files of the installed flow, which a run may not touch. The plan of another open
 * intent is its own session's to change: the item owes nothing for a line of it, and only its readers are told.
 */

const { spawnSync } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const { shellWord } = require('./run-call.cjs');
const { flowFiles } = require('./flow-lock-rules.cjs');
const { isClosed } = require('./state-ledger.cjs');

const { RunError } = lib;

const CAP = 256 * 1024 * 1024;
const STEM = 'take the stem of the word that carries';
/** A space, in each form an expression writes one: as it is, as a class of its own, or inside a list of signs. */
const SPACE = /\s|\\s|\[\[:(?:space|blank):\]\]/;
/** A pattern that matches no space, whatever text it meets: its words as they are, or several of them with \| between. */
const PLAIN = /^(?:[^\s.[\\]|\\\|)+$/;
/** Under the ledger's folder: what a runner or a reader wrote of a fault as it was. */
const RECORDS = /^(?:state\.yaml|causes\.log|archive\/.*|halt-notes\/.*|intents\/[^/]+\/(?:(?:reviews|causes|notes|found|evidence)\/.*|[^/]+\.ya?ml))$/;

/** How a line names the sweep for `pattern`, as a shell runs it. */
const commandOf = (pattern) => `git grep -n -i ${shellWord(pattern)}`;

/** What is wrong with `pattern`, as the text behind the name of its place, or null. */
function patternProblem(pattern) {
  if (Array.isArray(pattern)) return 'lists several: put \\| between them, in one pattern';
  if (typeof pattern !== 'string' || !/[\p{L}\p{N}]/u.test(pattern)) return `names no word: ${STEM} the claim`;
  if (pattern.startsWith('-')) return `"${pattern}" starts with a dash, which git reads as a flag: leave it out`;
  return SPACE.test(pattern.trim()) ? `"${pattern}" is a sentence, and the same claim stands in other forms: ${STEM} it` : null;
}

/** What the front matter of an item's spec, `text`, says under `sweep:`, as it stands, or null without one. */
function sweepIn(text) {
  const front = /^---\n([\s\S]*?)\n---/.exec(text.replace(/\r\n?/g, '\n'));
  const block = front && /^sweep:.*(?:\n[ \t]+.*)*/m.exec(front[1]);
  const held = block ? lib.parseYaml(block[0]).sweep : null;
  if (Array.isArray(held)) return held.length > 0 ? held : null;
  return held === null || held === undefined || held === '' ? null : String(held);
}

/**
 * What tells where a line stands for an item of the intent `own`, by its file and its text: it `counts`, it is in the plan of
 * another intent, `beside`, or it is neither, null.
 */
function placing(tree, own) {
  const closed = new Set(lib.readLedger(tree).intents.filter((intent) => isClosed(intent.status)).map((intent) => intent.id));
  const prefix = `${lib.SPECS_DIR}/`;
  const flow = flowFiles(tree);
  return ({ file, text }) => {
    if (!lib.inLedger(file)) return flow.has(file) ? null : 'counts';
    const rel = file.slice(prefix.length);
    const [, intent] = /^intents\/([^/]+)\//.exec(rel) || [];
    if (RECORDS.test(rel) || closed.has(intent) || /^\s*sweep:/.test(text)) return null;
    return intent && intent !== own ? 'beside' : 'counts';
  };
}

/**
 * What git greps for `pattern`, each `{ file, line, text }`: in the commit `at`, or without one in the tree as it stands, where a file
 * git does not know yet counts too. With `-o` among `flags` the text is what it matched.
 */
function grepOf(tree, pattern, at, flags = []) {
  const args = ['-c', 'core.quotePath=false', 'grep', '-z', '-n', '-i', '-I', '-G', '--no-color', '--no-column', '--full-name', '--no-recurse-submodules', ...flags,
    ...(at ? [] : ['--untracked']), '-e', pattern, ...(at ? [at] : [])];
  const result = spawnSync('git', args, { cwd: tree, encoding: 'utf8', maxBuffer: CAP });
  // Exit 1 with nothing said is git's word for no line.
  if (result.error || result.status > 1 || result.status === null || (result.status === 1 && result.stderr.trim())) {
    const why = result.error ? result.error.code : (result.stderr || '').trim().split('\n')[0] || result.signal;
    throw new RunError(`git grep does not read "${pattern}" in ${tree}: ${why}`, 'BAD_SWEEP');
  }
  // A `.` stops at a \r and at U+2028, which a line may hold, so the text is every sign to its end.
  return result.stdout.split('\n').map((line) => /^([^\0]*)\0(\d+)[\0:]([^]*)$/.exec(line)).filter(Boolean)
    .map(([, file, line, text]) => ({ file: at ? file.slice(at.length + 1) : file, line: Number(line), text: text.replace(/\r$/, '') }));
}

/**
 * The lines `pattern` hits in the commit `at`, or in the tree as it stands for null, for an item of the intent `own`: `hits`, those
 * that count, and `beside`, those in the plans of other open intents.
 */
function sweepOf(tree, pattern, at, own) {
  const [place, lines] = [placing(tree, own), { counts: [], beside: [] }];
  for (const line of grepOf(tree, pattern, at)) (lines[place(line)] || []).push(line);
  return { hits: lines.counts, beside: lines.beside };
}

/** The lines that count. */
const hitsOf = (tree, pattern, at = null, own = null) => sweepOf(tree, pattern, at, own).hits;

/** What git greps for `pattern` in `text`, by lines of its output, read as a sweep reads a line. */
function grepText(tree, pattern, text, flag) {
  const folder = path.join(lib.cacheDir(tree), 'sweep');
  const file = path.join(folder, `${crypto.randomUUID()}.txt`);
  fs.mkdirSync(folder, { recursive: true });
  try {
    fs.writeFileSync(file, text);
    const args = ['grep', '--no-index', flag, '-h', '-i', '-a', '-G', '--no-color', '--no-column', '-e', pattern, '--', path.basename(file)];
    return (spawnSync('git', args, { cwd: folder, encoding: 'utf8', maxBuffer: CAP }).stdout || '').split('\n').filter(Boolean);
  } finally {
    fs.rmSync(file, { force: true });
  }
}

/** How often `pattern` stands in `text`. */
const timesIn = (tree, pattern, text) => grepText(tree, pattern, text, '-o').length;

/** Those of `texts`, each more than one word, of which `pattern` matches no word by itself. */
function unworded(tree, pattern, texts) {
  const words = [...new Set(texts)].flatMap((text) => text.trim().split(/\s+/).map((word) => ({ text, word })));
  const matched = new Set(grepText(tree, pattern, words.map(({ word }) => `${word}\n`).join(''), '-n').map((line) => words[Number.parseInt(line, 10) - 1].text));
  return new Set(texts.filter((text) => !matched.has(text)));
}

/**
 * What is wrong with a `pattern` that matches a sentence on a line that counts for the intent `own`, in one of the commits `ats` gives,
 * behind the name of its place, or null. A space at the end of a match is none, as of a sign behind the stem, and neither is a part
 * that may be left out: where one word of the match is a match too, the pattern hits that word in every other form.
 */
function sentenceProblem(tree, pattern, own, ats) {
  if (PLAIN.test(pattern)) return null;
  const at = ({ file, line }) => `${file}:${line}`;
  for (const commit of ats()) {
    const wide = grepOf(tree, pattern, commit, ['-o']).filter(({ text }) => /\s/.test(text.trim()));
    const whole = wide.length > 0 ? unworded(tree, pattern, wide.map(({ text }) => text)) : new Set();
    const lines = new Set(whole.size > 0 ? hitsOf(tree, pattern, commit, own).map(at) : []);
    const found = wide.find((match) => whole.has(match.text) && lines.has(at(match)));
    if (found) return `"${pattern}" is a sentence, since it matches "${found.text.replace(/\s+/g, ' ').trim().slice(0, 80)}" in ${at(found)}, and the same claim stands in other forms: ${STEM} it`;
  }
  return null;
}

module.exports = { STEM, commandOf, hitsOf, patternProblem, sentenceProblem, sweepIn, sweepOf, timesIn };
