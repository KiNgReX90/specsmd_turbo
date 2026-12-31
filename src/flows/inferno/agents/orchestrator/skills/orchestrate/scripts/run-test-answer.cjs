'use strict';

/**
 * The answer verify-item takes for a test that an item puts back under the base's skip where the code does not prove that no test
 * was muted by that (run-test-put-back.cjs): `--put-back '<file>: <title>' --because '<what was compared>'`, one pair for each such test.
 *
 * It is taken for a line that is held by tests alone that are gone or that came back, or for its title alone, where that is no plain text: such a
 * test is named by its line and its title as the code writes it, and `code` is set in its answer. It frees that line. The line then stands in
 * `tests_changed.guarded` of the proof with its `answer`: the `test`, the words given, `because`, how the test reads, `read`, and `gone`, every
 * test it was told with, each with where it stood, what stopped it and how that reads. One whose title is no plain text and that runs on as the
 * code writes it is none of those (run-test-weighed.cjs), and is told only by a step of it that came back. It is not taken where a lost step
 * stands under that very skip and not in the base's own test (run-test-under.cjs), nor where that cannot be told.
 *
 * A step there that only may be a lost one refuses nothing. It is told by its place, `may`, to the caller and to both readers of the item's
 * review, with the tests that may have lost it. `rest` is how many tests beside those of `gone` run on and lose nothing, for the proof alone.
 *
 * It lasts from one proof to the next while the test put back reads as it did, and each test that is told as gone is one it was given for
 * that does so too. Else it is asked again. Where those stood, by line and commit, and what is told by place are no part of that.
 *
 * One that could not be weighed is told so, `unanswered`, and one of an earlier proof stands on as it was, `standing`, for the next call to weigh. Where that
 * is for the size, the call that reads on is printed (run-answer-most.cjs).
 *
 * Node builtins only: the scripts run inside projects with no node_modules.
 */

const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const { mostOf, mostUsage, nextMost, readKeys, readsOnLine, refuseMost } = require('./run-answer-most.cjs');
const { RunError } = require('./run-lib.cjs');
const { verifyItemAnswerCall, verifyItemReadsOnCall } = require('./run-call.cjs');
const { readTests } = require('./run-test-calls.cjs');
const { holdsTests } = require('./run-test-files.cjs');
const { namedIn } = require('./run-test-gone.cjs');
const { sizeWords } = require('./run-test-limit.cjs');
const { TOLD, codeOf, eachOf, goneLine, goneLines, nameOf, shown, stoodIn, titled } = require('./run-test-put-back.cjs');

const sha = (read) => createHash('sha256').update(JSON.stringify(read)).digest('hex').slice(0, 16);
/** Whether an option says something, and not the place that a printed call leaves for it. */
const filled = (text) => typeof text === 'string' && text.trim() !== '' && !/^\s*<[^<>]*>\s*$/.test(text);
const misuse = (text) => { throw new RunError(text, 'BAD_ARGS', 1); };

/** The answers a call gives, each the `name` of a test and `because`, in their order. */
function pairsOf({ put_backs: names = [], becauses = [] }) {
  names.forEach((name, at) => {
    if (!filled(name)) misuse('--put-back names no test: give it as \'<file>: <title>\', as the line that is held prints it');
    if (!filled(becauses[at])) misuse(`--put-back ${shown(name, Infinity)} has no --because: say what was compared, one for each --put-back and in their order`);
    if (names.indexOf(name) < at) misuse(`--put-back ${shown(name, Infinity)} is given twice: one answer for each test`);
  });
  if (becauses.length > names.length) misuse(`--because ${shown(becauses[names.length], Infinity)} has no --put-back: name the test it is for`);
  return names.map((name, at) => ({ name, because: becauses[at] }));
}

/** Refuses an answer on any other step, on a call that only waits, and one that is not whole, before anything runs. */
function answerUsage(command, options) {
  mostUsage(command, options);
  if (options.put_backs === undefined && options.becauses === undefined) return;
  if (command !== 'verify-item') misuse(`${command} takes no --put-back and no --because: they answer a line that verify-item holds`);
  if (options.wait) misuse('verify-item takes --put-back on the call that runs the checks, and not with --wait');
  pairsOf(options);
}

/** The flags that carry the answers of a call to the job that runs it, each a name and its value. */
const answerFlags = (options) => pairsOf(options).flatMap(({ name, because }) => [['--put-back', name], ['--because', because]]);

/** The flags of a call that say what verify-item reads, which the call that answers it or runs it again has as well. */
const ownFlags = (options) => [...['since', 'base', 'dispatch_id', 'peers', 'read_most'].filter((key) => options[key] !== undefined).map((key) => [`--${key.replace(/_/g, '-')}`, String(options[key])]), ...(options.no_prove ? [['--no-prove']] : [])];

/** A text with each sign as it is said that ends a line or that a terminal acts on. */
const printed = (text) => shown(text, Infinity).slice(1, -1).replace(/\\(["\\])/g, '$1');
const SIGNS = { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f', v: '\v', 0: '\0' };
/** A title as its runner says it, where its code says a sign by another: `\n`, `\u00eb`. */
const said = (text) => text.replace(/\\(?:u\{([\da-f]+)\}|u([\da-f]{4})|x([\da-f]{2})|([^]))/gi, (all, long, four, two, sign) => (sign ? SIGNS[sign] ?? sign : Number.parseInt(long ?? four ?? two, 16) > 0x10ffff ? all : String.fromCodePoint(Number.parseInt(long ?? four ?? two, 16))));
/** What a test may be named by: its file and its title, or that with its line where the title stands on two. */
const namesOf = (file, line, title) => [title, printed(title), said(title)].flatMap((each) => [`${file}: ${each}`, `${file}:${line}: ${each}`]);

/** What a test may be named by whose title is no plain text, `code`: its file, its line and that on one line. */
const codeNames = (file, line, code) => [code, printed(code)].map((each) => `${file}:${line}: ${each.replace(/\s+/g, ' ').trim()}`);

/** The answers that the last `proofs` of a call's items hold, those that were not weighed as well, each with the `file` of its test. */
const keptIn = (proofs) => proofs.flatMap((proof) => [...(proof?.tests_changed?.guarded ?? []).flatMap(({ file, answer }) => (answer ? [{ file, ...answer }] : [])),
  ...(proof?.tests_changed?.switched_off ?? []).flatMap(({ file, standing = [] }) => standing.map((answer) => ({ file, ...answer })))]);

/** Refuses a limit for no answer, where the call gives none and the last `proofs` of its items `ids` hold none. */
const refuseAlone = (options, ids, proofs) => refuseMost(options, ids, pairsOf(options).length > 0 || keptIn(proofs).length > 0);

/** Refuses an answer that names no test of the `files` an item changed, as they stand in `tree`. */
function refuseUnknown(tree, options, files) {
  for (const { name } of pairsOf(options)) {
    const mine = files.filter((file) => holdsTests(file) && name.startsWith(`${file}:`) && fs.existsSync(path.join(tree, file)));
    const known = mine.some((file) => namedIn(readTests(fs.readFileSync(path.join(tree, file), 'utf8'))).all.some((one) => {
      const line = /^:(\d+): /.exec(name.slice(file.length))?.[1];
      return (one.title === null ? codeNames(file, line, codeOf(one)) : namesOf(file, line, one.title)).includes(name);
    }));
    if (!known) throw new RunError(`--put-back ${shown(name, Infinity)} names ${mine.length === 0 ? 'no test file that the item changed' : `no test of ${mine[0]}`}: give it as the line that is held prints it`, 'PUT_BACK');
  }
}

const NOTHING = 'nothing is held there that an answer is for';
/** Why a line is none an answer is for. */
const NOT = {
  base: 'the base has no such skip of it',
  ran: 'a test by its title ran before the item, and fewer run now',
  many: 'more than one test is written so, in the file or in the base',
  means: 'a name in its title means another text than in the base',
  around: 'it skips what stands around it by a function, and what that skips cannot be told',
};

/** Why the answer is not taken where `weigh` failed by a way it knows: at its limit of `most` million or at that of the heap, or by what failed the read, `why`. */
const failedBy = (failed, most) => `${failed.by === 'size' ? sizeWords(failed, most) : `its files could not be read${failed.why ? `: ${shown(failed.why)}` : ''}`}, so what stands under that skip cannot be told`;

/** Every test an answer is told with: those that are gone, `live`, and those that `came` back, each once with where it stood `at` a commit and how it reads. */
function toldOf(at, live, { came, readsOf }) {
  const own = new Set(live.map((one) => JSON.stringify([one.file, one.path])));
  const more = new Map(came.toReversed().map(({ one, state, step, place }) => [JSON.stringify([one.file, one.path]), { file: one.file, title: one.title, ...stoodIn(at(state, one.file), { ...one, state }), by: 'step', step: step.key, ...(place && { at: place }), path: one.path }]));
  return [...eachOf(live, ({ path: by }) => ({ path: by })), ...[...more].reverse().flatMap(([key, one]) => (own.has(key) ? [] : [one]))]
    .map(({ path: by, ...one }) => ({ ...one, read: sha([one.file, by, readsOf(one.file, by)]) }));
}

/** Why the answer `was` holds no more for a test that reads as `read` and the tests `told`. */
function lapsed(was, read, told) {
  // The version before told no test with its place. It read what a test runs in another way, so what differs may be that alone.
  const old = was.gone.length > 0 && was.gone.every(({ commit }) => commit === undefined) ? ', or the version before that took its answer read it another way' : '';
  if (was.read !== read) return `the test put back reads otherwise than it did${old}`;
  const other = told.find((one) => !was.gone.some((each) => each.read === one.read));
  /** Whether an answer names it. One of the version before says no more of a title that is no plain text. */
  const same = ({ file, title, written = other.written }) => file === other.file && title === other.title && written === other.written;
  return `${nameOf(other)} ${was.gone.some(same) ? `reads otherwise than it did${old}` : 'is told as gone as well now'}`;
}

/** The answers for one call: those of its `options`, and those that `proofs`, the last ones of its items, hold. */
function answersOver(options, proofs) {
  const pairs = pairsOf(options);
  const [kept, most] = [keptIn(proofs), mostOf(options, proofs)];
  const isGiven = pairs.length > 0 || kept.length > 0;
  /** What the read weighed, and what it came to where that was its limit. */
  const read = { load: null, large: null };
  const lines = new Map();
  const at = (file, line) => lines.get(`${file}\n${line}`) ?? {};

  /** What an answer for the line `ask` of `item` comes to: the `answer`, or why it is `unanswered`, with whether it may be `asked` again, or null where none is given. */
  const judge = (item, { said, live, title, coded }, pair) => {
    const old = kept.filter(({ file, test, code = false }) => file === item.file && test === title && code === coded);
    if (!pair && old.length === 0) return null;
    const bases = item.tips.map((tip) => said.flatMap((one) => one.bases.filter(({ state }) => state === tip))).filter((some) => some.length > 0);
    const { went } = item.ran;
    const weighed = went.read(() => {
      const found = went.weigh({ now: said.map(({ now }) => now), bases, live });
      // What the tests it is told with read as is read here, which may come to the limit as well.
      return found.by || found.stands ? found : { ...found, reads: sha(found.read), told: toldOf(item.at, found.gone ?? live, found) };
    });
    if (weighed.by) {
      if (weighed.by === 'size') read.large = weighed;
      const standing = [...new Map(old.map(({ file, ...answer }) => [JSON.stringify(answer), answer])).values()];
      // The line is cut, and the proof has the whole message.
      return { unanswered: failedBy(weighed, most), ...(weighed.why && { why: weighed.why }), ...(standing.length > 0 && { standing }) };
    }
    read.load = weighed.load;
    if (weighed.stands) {
      const { one, step, place, isShut } = weighed.stands;
      return { unanswered: `${shown(step.key)} of ${titled({ ...(one.stood ?? (one.title === null && { written: JSON.parse(one.path).at(-1) })), title: one.title })} ${isShut ? 'stands in that test behind something new that keeps it from running, and' : 'stands'} under that very skip at ${place.file}:${place.line}${isShut ? '' : ", and not in the base's own test"}` };
    }
    const { reads, told: gone, may = [], rest = 0 } = weighed;
    const by = pair ?? old.find((was) => was.read === reads && gone.every((one) => was.gone.some((each) => each.read === one.read)));
    return by ? { answer: { test: title, ...(coded && { code: true }), because: by.because, read: reads, gone, ...(may.length > 0 && { may }), ...(rest > 0 && { rest }) } } : { unanswered: `its answer is asked again: ${lapsed(old[0], reads, gone)}`, asked: true };
  };

  /** The call that lets the read go on, by the call as it was given, of the items `ids`, or null where that came to its end. */
  const goesOn = (tree, ids) => (read.large ? verifyItemReadsOnCall(tree, ids, [...answerFlags(options), ...ownFlags(read.large.heap ? options : { ...options, read_most: undefined })], nextMost(read.large, most)) : null);

  return {
    /** Whether there is one, of this call or of an earlier one, and how many millions are read for it at most. */
    isGiven,
    most,
    /** Takes what is answered of the lines `asks` of one file, each with what `putBack` said of its skips and the tests `live` that hold it, and gives those lines. */
    take(item, asks) {
      const own = asks.flatMap((ask) => ask.said.slice(0, 1).flatMap(({ own: one }) => (one ? [{ ...ask, title: one.title ?? codeOf(one), written: one.title === null, path: one.path }] : [])));
      const names = ({ line, title, written }) => (written ? codeNames : namesOf)(item.file, line, title);
      const named = (name) => own.filter((ask) => names(ask).includes(name));
      for (const pair of pairs) {
        const mine = named(pair.name);
        if (mine.length > 1) pair.refused = `it stands on more than one line: name one as ${mine.map(({ line, title }) => shown(`${item.file}:${line}: ${title}`, Infinity)).join(' or ')}`;
        else if (mine.length === 1) pair.line = mine[0].line;
        // One that skips its group is no test, and goes by the title of that.
        else if (own.some(({ line, said, path: by }) => said[0].no === 'around' && namesOf(item.file, line, JSON.parse(by).at(-2) ?? '').includes(pair.name))) pair.refused = NOT.around;
      }
      return own.filter((ask) => {
        const { line, said, live, title, coded, written } = ask;
        const [first, by] = written ? codeNames(item.file, line, title).toReversed() : namesOf(item.file, line, printed(title));
        const pair = pairs.find((one) => one.line === line && named(one.name).length === 1);
        const no = said.map((one) => one.no).find(Boolean);
        if (no || (live.length === 0 && !coded)) {
          if (pair) pair.refused = NOT[no] ?? NOTHING;
          return false;
        }
        const told = judge(item, ask, pair);
        if (pair) pair.used = true;
        lines.set(`${item.file}\n${line}`, { ...told, name: !told || told.asked ? (named(first).length > 1 ? by : first) : null });
        return Boolean(told?.answer);
      }).map(({ line }) => line);
    },
    /** What the proof says of a line that is switched off beside that: why an answer for it was not taken, and one of an earlier proof that was not weighed. */
    offAt(file, line) {
      const { answer, unanswered, why, standing } = at(file, line);
      return answer ? { unanswered: 'what it does ran before the item under another name, and runs less often now' } : unanswered ? { unanswered, ...(why && { why }), ...(standing && { standing }) } : {};
    },
    /** What the proof says of a line that fails nothing beside that: its answer. */
    freeAt(file, line) {
      const { answer } = at(file, line);
      return answer ? { answer } : {};
    },
    /** A line for each answer of the call that is for nothing. */
    refused: () => pairs.filter(({ used }) => !used).map(({ name, refused }) => `--put-back ${shown(name, Infinity)} is refused: ${refused ?? NOTHING}`),
    /** What the proof says of the read itself, where its limit was set for an answer. */
    readAs: () => (isGiven ? readKeys(most, read.load) : {}),
    /** What a caller that reads no lines gets of a read that came to its limit. */
    readsOn: (tree, ids) => (read.large ? { read_on: goesOn(tree, ids) } : {}),
    /** The line that says how a read that came to its limit goes on, or how the lines `off` are answered, of the items `ids`, by the call as it was given, where one of them may be. */
    howTo(tree, ids, off) {
      if (read.large) return [readsOnLine(read.large, most, goesOn(tree, ids))];
      const names = off.map(({ file, line }) => at(file, line).name).filter(Boolean);
      if (names.length === 0) return [];
      return [`a skip of the base is held below: compare each test told as gone with what stands now, and answer with ${verifyItemAnswerCall(tree, ids, names, ownFlags(options))}`];
    },
  };
}

/** The line verify-item prints of a line that is held though an answer was given for it. */
const unansweredLines = ({ unanswered }) => (unanswered ? [`  not answered: ${unanswered}`] : []);

/** As many of the tests that may have lost one step as a reader of the review is told with: more are read no more. */
const READ = 10;
/** The line of a step that only may be a lost one, that stands there in the `very` words of one, or that is surely `lost`, by its place, with `most` of the tests that may have lost it, by their files, and `where` the others are told. */
function mayLine({ at, step, tests, lost = false, very = false }, most, where = 'told under may in the proof') {
  const names = new Map();
  for (const one of tests) {
    const key = JSON.stringify([one.file, titled(one)]);
    names.set(key, (names.get(key) ?? 0) + 1);
  }
  const [by, told] = [new Map(), [...names].slice(0, most)];
  for (const [key, times] of told) {
    const [file, name] = JSON.parse(key);
    by.set(file, [...(by.get(file) ?? []), `${name}${times > 1 ? ` (${times} of them)` : ''}`]);
  }
  const left = tests.length - told.reduce((sum, [, times]) => sum + times, 0);
  return `  ${lost || very ? 'stands' : 'may stand'} under that skip at ${at.file}:${at.line}: ${shown(step)}, for ${tests.length} ${tests.length === 1 ? 'test' : 'tests'} that ${lost ? `${tests.length === 1 ? 'does' : 'do'} it no more` : 'may have lost it'}: ` +
    `${[...by].map(([file, some]) => `${file}: ${some.join(', ')}`).join('; ')}${left > 0 ? `, and ${left} more, ${where}` : ''}`;
}

/** The lines verify-item prints of a line that is answered. */
function answeredLines({ answer }) {
  if (!answer) return [];
  const { because, gone, may = [] } = answer;
  const left = may.length - TOLD;
  return [`  answered: ${shown(because, Infinity)}, for ${gone.length} ${gone.length === 1 ? 'test' : 'tests'} told as gone`, ...goneLines(gone), ...may.slice(0, TOLD).map((one) => mayLine(one, TOLD)),
    ...(left > 0 ? [`  and ${left} more ${left === 1 ? 'place' : 'places'} where a step may stand, each under may in the proof`] : [])];
}

/** The lines that give the readers of an item's review an answer of its `proof`: each test it was told with, to compare, and then each place where a step of one may stand. */
function readerLines({ answer }, proof) {
  if (!answer) return [];
  const { because, code, gone, may = [] } = answer;
  const listed = (head, some) => (some.length === 0 ? [] : [head, ...some.map((one) => `  ${mayLine(one, READ, `told under may in the proof${proof ? ` ${proof}` : ''}`)}`)]);
  const [none, compare] = [may.length > 0 ? '' : `. No test is told as gone${code ? ': its title is no plain text' : ''}`, '. Compare each test below with what stands now: what it did and nothing does any more is a finding'];
  return [`    not proven but answered: ${shown(because, Infinity)}${gone.length === 0 ? none : compare}`,
    ...gone.map((one) => `  ${goneLine(one, Infinity)}`),
    ...listed("    Each step below is lost by a test that is named with it, though another test does it still or the base's own skipped test says it there too: read these first, and one that no running test does any more is a finding", may.filter(({ lost }) => lost)),
    ...listed('    Each step below stands there in the words of one that a test named with it may have lost: read these next, and one that no running test does any more is a finding', may.filter(({ very }) => very)),
    ...listed('    Each step below only may be one that the tests named with it lost: where it is, and nothing does it any more, that is a finding', may.filter(({ lost, very }) => !lost && !very))];
}

module.exports = { answerFlags, answerUsage, answeredLines, answersOver, mayLine, ownFlags, readerLines, refuseAlone, refuseUnknown, unansweredLines };
