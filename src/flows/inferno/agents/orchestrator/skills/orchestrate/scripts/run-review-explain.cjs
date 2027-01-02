'use strict';

/**
 * A finding explained to the owner, on a host that sets `review.explain` (run-config-gates.cjs).
 *
 * `evidence` and `fix` are written for the builder, who knows the code. The owner does not, and the
 * reviewer has just read it. So with the key set each review dispatch asks for `explain:` under a new
 * finding, five short texts in the owner's language (`explainLines`), and its record moves them out of
 * the review file into `found/<item>.yaml` of the intent, or `found/intent.yaml` for the intent review.
 * Without the key none of this runs: no line, no file, and `explain:` is a key the schema refuses.
 *
 * They leave the pending file before anything reads it (`takeExplained`), so the recorded file holds
 * the bytes it would hold without them, and the builder, the delta and the ladder read what they always
 * did. What was taken stays in the machine's run cache, one note per review file, until the next round
 * replaces it: a record that is refused or cut off after that finds it there, and only a finding its
 * reviewer adds or changes needs a new one.
 *
 * Which findings are new is what the delta rule says (`heldIn` in run-review-delta.cjs): one the review
 * on record does not hold. Each owes all five texts, and gets one entry in the found file, in the
 * commit of its record (`keepExplained`); the entries of one round share `at` and `commit`. A survivor
 * the runner writes itself goes in under `lens: runner` without them.
 *
 * A reader's file: no check reads it and no dispatch names it, so what it says never opens, closes or
 * weighs a finding, and one nobody can read stops no record. It is only ever added to.
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const { bad, isMap, readDoc, reads, sameMutant } = require('./run-review-file.cjs');
const { SAME_INTENT, SAME_ITEM, heldIn, previousReview, sameFinding } = require('./run-review-delta.cjs');
const { SAME_BREAKER } = require('./run-review-breaker.cjs');
const { FOLDERS } = require('./run-review-lenses.cjs');
const { SAME_QUALITY } = require('./run-review-quality.cjs');
const { dump } = require('./run-mutant-runs.cjs');
const { reviewExplain } = require('./run-config-gates.cjs');
const { atomicWrite } = require('./state-store.cjs');
const { nowIso } = require('./state-ledger.cjs');

const { RunError } = lib;

/** The kinds a finding may be of, each with what it means. */
const KINDS = new Map([
  ['app', 'when the product misbehaves'],
  ['test', 'when a test is wrong or misses a fault'],
  ['docs', 'when a comment or document is false'],
  ['code', 'for duplication, cost or structure'],
]);
/** The keys of an explanation, each with what it holds, as the dispatch asks for it and a refusal names it. */
const TEXTS = new Map([
  ['kind', [...KINDS].map(([kind, when]) => `${kind} ${when}`).join(', ')],
  ['title', 'what goes wrong, as a plain sentence of about 70 characters'],
  ['wrong', 'two to four short sentences: what should happen, what happens instead, then the cause'],
  ['effect', 'one sentence: what a user or the team notices'],
  ['solution', 'one sentence: the repair'],
]);
const TEXT_KEYS = [...TEXTS.keys()];
const EVERY_TEXT = [...TEXTS].map(([key, holds]) => `${key} (${holds})`).join(', ');

/** The keys of a finding its entry holds, of either lens and of the intent review, in the order they are written. */
const FINDING_KEYS = ['id', 'check', 'rule', 'target', 'criterion', 'file', 'line', 'severity', 'owner', 'evidence', 'fix'];
/** The keys that make two entries of a found file one. */
const SAME_ENTRY = ['lens', 'criterion', 'file', 'evidence', 'fix'];
const SAME = { contract: SAME_ITEM, quality: SAME_QUALITY, breaker: SAME_BREAKER, intent: SAME_INTENT };
/** The place of a review file: its intent's folder, the folder of its lens, and its item. */
const PLACE = new RegExp(`^(.*/intents/[^/]+)/(?:review|reviews/(?:(${FOLDERS.join('|')})/)?([^/]+))\\.yaml$`);

const maps = (value) => (Array.isArray(value) ? value.filter(isMap) : []);
const isPending = (tree, rel) => fs.existsSync(path.join(tree, rel)) && lib.gitLines(tree, ['status', '--porcelain', '--', rel]).length > 0;
const inWords = ({ language, rules }) => `in ${language}${rules === undefined ? '' : `, by ${rules}`}`;

/** The intent folder of the review file `rel`, the item it is of, null for the intent review, and the lens that wrote it. */
function placeOf(rel) {
  const [, dir, folder = 'contract', item = null] = PLACE.exec(rel.split(path.sep).join('/'));
  return { dir, item, lens: item === null ? 'intent' : folder };
}

/**
 * The line of a review dispatch that asks for the explanations, none without the key. A reviewer reads
 * its copy of HEAD (run-review-copy.cjs), so the host's writing rules have to be a file HEAD holds.
 */
function explainLines(tree, config) {
  const asked = reviewExplain(config);
  if (!asked) return [];
  if (asked.rules !== undefined && lib.git(tree, ['cat-file', '-t', `HEAD:${asked.rules}`], { tolerate: true }) !== 'blob') {
    throw new RunError(`review.explain.rules names ${asked.rules}, which is no file the tree holds at HEAD: write and commit it, a path relative to the tree, or drop rules.`, 'BAD_CONFIG');
  }
  return [`  explain ${inWords(asked)}: write explain: under each new finding, a map of five one-line texts for an owner who does not know this code: ${EVERY_TEXT}. ` +
    'Write these last, when the verdict, the findings and the mutants stand, and add no fact that evidence and fix do not hold. The record takes them off the file ' +
    'and keeps them, so a file sent back to you needs one only under a finding you add or change'];
}

/** Where the explanations taken off the review file `rel` stay until its next round. */
const noteOf = (tree, rel) => path.join(lib.cacheDir(tree), 'review-explained', `${rel}.json`);

function readNote(tree, rel) {
  const file = noteOf(tree, rel);
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : [];
}

/** Refuse the explanation `told` of the finding at `index` unless it holds the five texts and nothing else. */
function holdTexts(rel, index, told, asked) {
  const at = `findings entry ${index + 1} explain`;
  if (!isMap(told)) throw bad(rel, `${at} reads ${reads(told)}; under a new finding it must be a map of five texts ${inWords(asked)}: ${EVERY_TEXT}`);
  const stray = Object.keys(told).find((key) => !TEXTS.has(key));
  if (stray) throw bad(rel, `unknown key ${stray} in ${at}: it holds ${TEXT_KEYS.join(', ')} only`);
  const good = (key) => typeof told[key] === 'string' && told[key].trim() !== '' && (key !== 'kind' || KINDS.has(told[key]));
  const missing = TEXT_KEYS.find((key) => !good(key));
  if (missing) throw bad(rel, `${at} ${missing} reads ${reads(told[missing])}; it must be ${TEXTS.get(missing)}${missing === 'kind' ? '' : `, ${inWords(asked)}`}`);
}

/** The explanations of the pending review file `rel`: what it holds, and what an earlier try of this record took off it. A new finding without one is refused. */
function toldIn(tree, rel, asked) {
  const same = SAME[placeOf(rel).lens];
  const standing = heldIn(previousReview(tree, rel), same);
  const noted = readNote(tree, rel);
  const doc = readDoc(tree, rel);
  // What is no list of maps is left to the schema, which refuses it.
  return (isMap(doc) && Array.isArray(doc.findings) ? doc.findings : []).flatMap((finding, index) => {
    if (!isMap(finding)) return [];
    const before = noted.find((one) => sameFinding(same)(one, finding));
    if (finding.explain === undefined && before) return [before];
    if (finding.explain === undefined && (finding.mutant !== undefined || standing(finding))) return [];
    holdTexts(rel, index, finding.explain, asked);
    return [{ ...Object.fromEntries(same.map((key) => [key, finding[key]])), explain: finding.explain }];
  });
}

/**
 * `text`, a review file, without the `explain` block of each finding, and every other byte as it was.
 * A finding's keys stand two columns past its dash, and all that belongs to a key stands deeper.
 */
function withoutExplain(text) {
  const lines = text.split('\n');
  const passed = (line) => /^\s*(?:#|$)/.test(line);
  const indent = (line) => /^ */.exec(line)[0].length;
  const nextFrom = (index) => {
    const next = lines.findIndex((line, at) => at >= index && !passed(line));
    return next === -1 ? lines.length : next;
  };
  const top = indent(lines[nextFrom(0)] || '');
  const head = lines.findIndex((line) => indent(line) === top && /^ *(["']?)findings\1 *:/.test(line));
  const first = head === -1 ? lines.length : nextFrom(head + 1);
  if (!/^ *- /.test(lines[first] || '')) return text;
  const dash = indent(lines[first]);
  const own = new RegExp(`^ {${dash}}(?:- +| {2})(["']?)explain\\1 *:`);
  const out = lines.slice(0, first);
  let at = first;
  while (at < lines.length && (passed(lines[at]) || indent(lines[at]) >= dash)) {
    let end = at + 1;
    if (own.test(lines[at])) {
      for (let next = end; next < lines.length && (passed(lines[next]) || indent(lines[next]) > dash + 2); next += 1) {
        if (lines[next].trim() !== '' && indent(lines[next]) > dash + 2) end = next + 1;
      }
      const key = nextFrom(end);
      const opens = lines[at][dash] === '-';
      // The finding's next key takes the dash its explanation opened with; an entry without one is the schema's to refuse.
      if (opens && indent(lines[key] || '') === dash + 2) lines[key] = `${' '.repeat(dash)}- ${lines[key].trimStart()}`;
      else if (opens) out.push(...lines.slice(at, end));
    } else out.push(lines[at]);
    at = end;
  }
  return [...out, ...lines.slice(at)].join('\n');
}

/** Take the explanations off every pending review file of `files`, before anything reads one. A refusal leaves each file as its reviewer wrote it. */
function takeExplained(tree, config, files) {
  const asked = reviewExplain(config);
  if (!asked) return;
  const taken = files.filter((rel) => isPending(tree, rel)).map((rel) => [rel, toldIn(tree, rel, asked)]);
  for (const [rel, told] of taken) {
    atomicWrite(noteOf(tree, rel), `${JSON.stringify(told)}\n`);
    const abs = path.join(tree, rel);
    const text = fs.readFileSync(abs, 'utf8');
    const bare = withoutExplain(text);
    // Nothing to take, nothing to write: a record in a process of its own may be reading the file.
    if (bare !== text) fs.writeFileSync(abs, bare);
  }
}

/** The findings of the review file `rel`, as its record leaves it, that the review on record before does not hold. */
function newFindings(tree, rel, same) {
  const [doc, previous] = [readDoc(tree, rel), previousReview(tree, rel) || {}];
  const survived = (review) => maps(review.mutants).filter((mutant) => mutant.caught === 'no');
  const findings = maps(doc.findings);
  const [standing, survivors] = [heldIn(previous, same), survived(doc)];
  // The runner writes a finding per survivor, in their order, and words it by the line, which a correction moves.
  const mutantOf = new Map(findings.filter((one) => one.mutant !== undefined).map((one, index) => [one, survivors[index]]));
  return findings.filter((one) => (mutantOf.has(one) ? !survived(previous).some((mutant) => sameMutant(mutant, mutantOf.get(one))) : !standing(one)));
}

/** The entries of a found file's text, none for one that does not read. */
function entriesIn(text) {
  try {
    return maps(lib.parseYaml(text).found);
  } catch (error) {
    if (error instanceof RunError) return [];
    throw error;
  }
}

/**
 * Add the new findings of `files`, the review files a record signs, to the found file, each entry once,
 * under `commit`, the commit the record stamps. Returns the found file for the record's own commit, also
 * one an earlier try of the record left uncommitted, and none when nothing of it is to be committed.
 */
function keepExplained(tree, config, files, commit) {
  if (!reviewExplain(config)) return [];
  const { dir, item } = placeOf(files[0]);
  const at = nowIso();
  const entries = files.flatMap((rel) => {
    const { lens } = placeOf(rel);
    const noted = readNote(tree, rel);
    return newFindings(tree, rel, SAME[lens]).map((finding) => {
      const told = finding.mutant === undefined && noted.find((one) => sameFinding(SAME[lens])(one, finding));
      // The breaker says what its test showed where a reviewer gives evidence.
      const own = Object.fromEntries(FINDING_KEYS.map((key) => [key, key === 'evidence' && lens === 'breaker' ? finding.shown : finding[key]]));
      return { lens: finding.mutant === undefined ? lens : 'runner', at, commit, ...own, ...(told ? told.explain : {}) };
    });
  });
  const rel = path.join(...dir.split('/'), 'found', `${item || 'intent'}.yaml`);
  const abs = path.join(tree, rel);
  const text = fs.existsSync(abs) ? fs.readFileSync(abs, 'utf8') : '';
  const known = entriesIn(text);
  const added = entries.filter((entry) => {
    if (known.some((one) => sameFinding(SAME_ENTRY)(one, entry))) return false;
    known.push(entry);
    return true;
  });
  if (added.length > 0) {
    const whole = dump({ ...(item === null ? { intent: path.basename(dir) } : { item }), found: added });
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    // A file that is there keeps its bytes: the new entries go under its last one.
    fs.writeFileSync(abs, text === '' ? whole : `${text}${text.endsWith('\n') ? '' : '\n'}${whole.split('\n').slice(2).join('\n')}`);
  }
  return isPending(tree, rel) ? [rel] : [];
}

module.exports = { explainLines, keepExplained, takeExplained, withoutExplain };
