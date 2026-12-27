'use strict';

/**
 * Where a test went that ran before an item and is gone by its title (run-test-gone.cjs), beside a test the item puts back
 * under a skip (run-test-put-back.cjs). It may be that one in other words, so it counts against it but where one of these holds:
 *
 *   it runs on           one test that runs now as surely as it did, in the same file and under a title no test file of the item
 *                        had, holds more than half of its steps, and came by this item or by the commit that took the old title out
 *   another item's loss  every commit that took its title out of the file since it last came there names other items alone in
 *                        its `Item:` trailers, so the loss is told where those are proven. One without a trailer tells nobody
 *
 * Neither holds where it left a step: one that no running test holds any more and that stands in a test under a skip, or in a
 * helper such a test may call, on a line of its own or with another. A step is a piece of a body that calls, sets, awaits,
 * returns or throws something. One that was taken out and put nowhere is told by nothing here.
 *
 * Node builtins only: the scripts run inside projects with no node_modules.
 */

const { bodiesIn, bodyOf } = require('./run-test-bodies.cjs');
const { bareAt } = require('./run-test-calls.cjs');
const { isTestFile } = require('./run-test-files.cjs');
const { namedIn } = require('./run-test-gone.cjs');
const { blobAt } = require('./run-test-moves.cjs');
const { FUNCTION, lastSaid } = require('./run-test-rows.cjs');

/** What makes a piece of code a step, and no name or value by itself. */
const STEP = /[\w$\])]\(|[\w$\])]=(?![=>])|^(?:await|return|throw)/;
/** What stands before a brace that opens a block, and no object. */
const BLOCK = /(?:=>|[);{}]|\b(?:else|try|finally|do))\s*$/;
/** A piece of a body that ends its test there and then. */
const LEAVES = /(?:^|\))return(?:null|undefined)?$/;
/** A piece of a body on which it hangs whether what follows runs, or whether that may fail the test. */
const HANGS = /^(?:else)?(?:if|for|while|switch|catch)(?![\w$])/;
/** What stands before the bracket of a condition or a loop. */
const ASKS = /\b(?:if|while|for|switch)\s*(?:await\s*)?$/;
/** A word before a bracket that calls nothing. */
const KEYWORD = /^(?:if|for|while|switch|catch|function)$/;
/** What stands before code that runs on what was said before it, or not. */
const MAYBE = /(?:&&|\|\||\?|:|\belse)$/;

/** What a step gives a name to: `const card = pay()` is the step `pay()`. */
const GIVES = /^(?:const|let|var)?(?:[\w$]+|\{[^{}]*\}|\[[^[\]]*\])?=(?![=>])/;

/** Bare code without what it waits for or hands back: `await pay()`, `return pay()` and `pay()` are one step. */
const plain = (code) => code.replace(/(?<![\w$])(?:return|await)+/g, '');
const keyOf = (step) => [plain(step).replace(GIVES, ''), plain(step), step].find((said) => STEP.test(said));
/** Bare code to look a step up in. */
const wordsOf = (code) => `${code}\n${plain(code)}`;
/** A text that is not read as code, bare of what a formatter changes. */
const flat = (text) => text.replace(/[\s;]+/g, '').replace(/["`]/g, '\'').replace(/,(?=[)\]}])/g, '').replace(/\(([\w$]+)\)=>/g, '$1=>');
const often = (text, said) => text.split(said).length - 1;
/** How often a text says `title` between quotes. */
const quoted = (text, title) => ['\'', '"', '`'].reduce((sum, quote) => sum + often(text.replace(/\\(['"`])/g, '$1'), `${quote}${title}${quote}`), 0);

/** The whole statements of `[from, to]` of a file, each over all its lines and with the objects it hands on, up to a block in it. */
function statementsIn({ text, close }, [from, to]) {
  const found = [];
  let start = from;
  for (let at = from; at <= to; at += 1) {
    const end = close.get(at);
    if (at === to || ';\n}'.includes(text[at]) || (text[at] === '{' && BLOCK.test(text.slice(Math.max(0, at - 12), at)))) {
      found.push([start, at]);
      start = at + 1;
    } else if (end < to && !FUNCTION.test(text.slice(at, end))) at = end;
  }
  return found;
}

/**
 * What a test says in its own bodies, none where a body stands elsewhere: `parts`, its steps, each up to a `;`, a brace or the
 * end of its line, `all`, those and each statement whole, `leaves`, how often it ends before its end, and `hangs`, the conditions
 * and loops in it. What stands under a skip of its own, as a step of it may, is none of it.
 */
function saidIn({ read, call }) {
  read.saidBy ??= new Map();
  if (read.saidBy.has(call.open)) return read.saidBy.get(call.open);
  const own = bodiesIn(read).filter(({ open }) => open === call.open);
  const bodies = own.some(({ made }) => made) ? [] : own.map(({ from, to }) => bodyOf(read, [from, to]));
  const bare = (pieces) => pieces.filter(([from]) => read.state[from] <= read.state[call.open]).map((piece) => bareAt(read, piece));
  const pieces = bare(bodies.flatMap(([from, to]) => [...read.text.slice(from, to).matchAll(/[^;{}\n]+/g)].map(({ 0: step, index }) => [from + index, from + index + step.length])));
  const steps = (codes) => codes.filter((code) => STEP.test(code)).map(keyOf);
  const parts = new Set(steps(pieces));
  const said = { parts, all: new Set([...parts, ...steps(bare(bodies.flatMap((body) => statementsIn(read, body))))]), leaves: pieces.filter((piece) => LEAVES.test(piece)).length, hangs: pieces.filter((piece) => HANGS.test(piece)) };
  read.saidBy.set(call.open, said);
  return said;
}

/** Whether a test holds `step`, or the statement that goes on behind it. */
const holds = (one, step) => saidIn(one).all.has(step) || (/[([,]$/.test(step) && [...saidIn(one).all].some((said) => said.includes(step)));

/**
 * What must hold, or be called, before the test of `call` runs, beside the tests and groups by their own names around it: each
 * condition and loop, each call by a name of the host's own, and each function that is handed to none.
 */
function runsOnlyIn(read, { open: place }) {
  const { text, open: opens, inside, calls, tests } = read;
  read.onlyIn ??= new Map();
  if (read.onlyIn.has(place)) return read.onlyIn.get(place);
  const found = new Set();
  read.onlyIn.set(place, found);
  /** What the code at `at` waits for that stands before it. */
  const before = (at) => {
    const end = lastSaid(text, at) + 1;
    const from = text[end - 1] === ')' ? opens.get(end - 1) : undefined;
    const lead = from === undefined ? '' : text.slice(Math.max(0, from - 80), from);
    if (ASKS.test(lead)) found.add(bareAt(read, [from, end]));
    else if (/\bfunction\b[\s*]+[\w$]+\s*$|=\s*(?:async\s+)?function\b[\s*]*$/.test(lead)) found.add(/[\w$]+\s*$/.exec(lead)[0].trim());
    else if (MAYBE.test(text.slice(Math.max(0, end - 5), end))) found.add('else');
    else if (text.slice(0, end).endsWith('=>')) {
      const params = lastSaid(text, end - 2);
      if (/(?<![=!<>])=\s*(?:async\s*)?$/.test(text.slice(0, opens.get(params) ?? params).slice(-80))) found.add('=>');
    }
  };
  for (let at = place; at >= 0; at = inside[at]) {
    const call = calls.get(at);
    if (call && !(tests.get(at) && tests.get(at).own)) found.add(call.names.join('.'));
    before(call ? call.start : at);
  }
  return found;
}

/** The tests of a file that surely run: no skip stands over them, and they wait for nothing but what is in `asked`, as `runsOnlyIn` gives it. */
function liveIn(read, asked) {
  const key = [...asked].sort().join('\n');
  read.live ??= new Map();
  if (!read.live.has(key)) read.live.set(key, namedIn(read).all.filter((one) => !one.group && read.state[one.call.open] === 0 && [...runsOnlyIn(read, one.call)].every((each) => asked.has(each))));
  return read.live.get(key);
}

/** How many of the tests that surely run in a file hold `step`. */
function heldIn(read, asked, step) {
  const live = liveIn(read, asked);
  read.heldBy ??= new Map();
  if (!read.heldBy.has(live)) read.heldBy.set(live, new Map());
  const held = read.heldBy.get(live);
  if (!held.has(step)) held.set(step, live.filter((one) => holds(one, step)).length);
  return held.get(step);
}

/**
 * What a file says beside the tests that surely run, to look a step up in: `all` of it, and `muted`, what of it a test holds that
 * may not run.
 */
function besideIn(read, asked) {
  const live = read.whole ? liveIn(read, asked) : [];
  read.beside ??= new Map();
  if (!read.beside.has(live)) {
    const [all, said] = [[], (pieces) => wordsOf(pieces.map((piece) => bareAt(read, piece)).join('\n'))];
    let at = 0;
    for (const { call } of live) {
      if (call.start < at) continue;
      all.push([at, call.start]);
      at = call.end + 1;
    }
    const muted = [...read.skips.filter(({ state }) => state !== 0).map(({ from, to }) => [from, to + 1]),
      ...namedIn(read).all.filter((one) => !one.group && read.state[one.call.open] === 0 && !live.includes(one)).map(({ call }) => [call.start, call.end + 1])];
    read.beside.set(live, { all: said([...all, [at, read.text.length], ...muted]), muted: said(muted) });
  }
  return read.beside.get(live);
}

/**
 * Tells of a test that ran and is gone, as `gone` of run-test-gone.cjs gives it, and of `own`, the file the item puts one back in,
 * whether the first went elsewhere, as the head of this file says. `item` holds `at` of `codeOver` (run-test-changes.cjs), `from`,
 * the item's start, `ran`, `git`, which reads the tree, `files`, those the item changed, and `items`, the ids the proof is of.
 */
function wentOver({ at, from, ran, git, files, items }) {
  const [logs, heads, helpers, since, paths, told] = Array.from({ length: 6 }, () => new Map());
  /** The commits since the item's start that changed `file`, the newest first: each the `items` it names, the lines it put in, `came`, and took out, `went`. */
  const commitsOf = (file) => {
    if (!logs.has(file)) {
      logs.set(file, git(['log', '-p', '-U0', '--topo-order', '--no-merges', '--no-follow', '--no-renames', '--no-color', '--no-ext-diff', '--no-textconv', '--no-show-signature',
        '--format=%x01%H %(trailers:key=Item,valueonly,separator=%x20)', `${from}..HEAD`, '--', `:(literal)${file}`]).split(/^(?=\x01)/m).filter(Boolean).map((said) => {
        const [head, ...lines] = said.slice(1).split('\n');
        const [sha, ...named] = head.split(/\s+/).filter(Boolean);
        lines.splice(0, lines.findIndex((line) => line.startsWith('@@')));
        return { sha, items: named, ...Object.fromEntries([['came', '+'], ['went', '-']].map(([way, sign]) => [way, lines.filter((line) => line.startsWith(sign)).join('\n')])) };
      }));
    }
    return logs.get(file);
  };
  const others = (commit) => commit.items.length > 0 && !commit.items.some((id) => items.includes(id));
  /** The last commit that put `title` in `file`, `came`, and those that took it out since, `outs`. */
  const handsOf = (file, title) => {
    const outs = [];
    for (const commit of title === null ? [] : commitsOf(file)) {
      const more = quoted(commit.came, title) - quoted(commit.went, title);
      if (more > 0) return { outs, came: commit };
      if (more < 0) outs.push(commit);
    }
    return { outs, came: null };
  };
  const inHead = (file, title) => {
    if (!heads.has(file)) heads.set(file, blobAt(git, 'HEAD', file));
    return quoted(heads.get(file), title) > 0;
  };

  /** What the item's own files that hold no test gained since `state`, all of them or one, to look a step up in. */
  const gained = (state, paths) => {
    const key = JSON.stringify([state, paths]);
    if (!helpers.has(key)) {
      const patch = paths.length === 0 ? '' : git(['diff', '--cached', '-U0', '--no-renames', '--no-color', '--no-ext-diff', '--no-textconv', state, '--', ...paths.map((path) => `:(literal)${path}`)]);
      helpers.set(key, wordsOf(flat(patch.split('\n').filter((line) => /^\+(?!\+\+ )/.test(line)).map((line) => line.slice(1)).join('\n'))));
    }
    return helpers.get(key);
  };
  const plainFiles = files.filter((file) => !ran.every.includes(file) && !isTestFile(file));
  /** Whether `said`, code of the file `read`, may call something of `path`, by a name that gives one there or by the name it takes the file by. */
  const mayCall = (read, said, path) => {
    const text = blobAt(git, ':0', path);
    const base = path.split('/').pop().replace(/\.\w+$/, '').replace(/[^\w]/g, '\\$&');
    const taken = [...read.raw.matchAll(new RegExp(`([\\w$]+)\\s*(?:=\\s*(?:await\\s+)?(?:require|import)\\(\\s*|\\s+from\\s+)['"\`][^'"\`\\n]*${base}(?:\\.\\w+)?['"\`]`, 'g'))].map((match) => match[1]);
    const called = new Set([...said.matchAll(/([\w$]+)(?:\.(?:skip|fixme|todo|only))?\(/g)].map((match) => match[1]).filter((name) => !KEYWORD.test(name)));
    return [...called].some((name) => {
      const word = name.replaceAll('$', '\\$');
      return taken.includes(name) || new RegExp(`(?:\\b(?:function\\s*\\*?|const|let|var|class)\\s+|\\bexports\\.)${word}(?![\\w$]|\\s*=\\s*require\\()|(?<![\\w$.])${word}\\s*(?:\\([^()]*\\)\\s*\\{|:|=(?!=|\\s*require\\())`).test(text);
    });
  };

  /**
   * Where the item put `step` since `state`: `muted`, whether that is under a skip of a test file, or in what a test under one may
   * call there, and `files`, those that gained it, where what is put back may call it.
   */
  const putSince = (step, asked, state) => {
    const key = JSON.stringify([step, state, [...asked]]);
    if (!since.has(key)) {
      const beside = (file, of = '') => besideIn(at(of, file), asked);
      const more = (file, how) => beside(file)[how].includes(step) && often(beside(file)[how], step) > often(beside(file, state)[how], step);
      const tests = ran.every.filter((file) => more(file, 'all'));
      since.set(key, {
        muted: tests.some((file) => more(file, 'muted') || mayCall(at('', file), beside(file).muted, file)),
        files: [...tests, ...(gained(state, plainFiles).includes(step) ? plainFiles.filter((path) => gained(state, [path]).includes(step)) : [])],
      });
    }
    return since.get(key);
  };

  /**
   * Whether a test that ran where `asked` tells left a step: one of `missing`, those no running test holds any more, in the file `own`
   * of what is put back, or since `state` where a test under a skip gets it from.
   */
  const leftSome = (missing, asked, own, state) => {
    const beside = besideIn(at('', own), asked).all;
    return missing.some((step) => {
      if (beside.includes(step)) return true;
      const { muted, files: put } = putSince(step, asked, state);
      return muted || put.some((path) => mayCall(at('', own), beside, path));
    });
  };

  /**
   * What tells of the test `one` whatever is put back: `asked`, what it ran in, `theirs`, the last commit that took its title out
   * where every one that did is another item's, `missing`, the steps of it no running test of its file holds any more, null where it does
   * not run on there, and `fewer`, those that fewer hold than did.
   */
  const pathOf = (one) => {
    const [now, asked, said] = [at('', one.file), runsOnlyIn(one.read, one.call), saidIn(one)];
    const parts = [...said.parts];
    const outs = () => handsOf(one.file, one.title).outs;
    const asSure = ({ leaves, hangs }) => leaves <= said.leaves && hangs.every((each) => said.hangs.includes(each));
    /** Whether this item brought the test `title` in, or the one that took this one out. */
    const byIt = ({ title }) => {
      if (!inHead(one.file, title)) return true;
      const { came } = handsOf(one.file, title);
      return came !== null && (came.items.some((id) => items.includes(id)) || outs().includes(came));
    };
    const runsOn = now.whole && liveIn(now, asked).some((other) => other.title !== null && !ran.stood(other.title) && asSure(saidIn(other))
      && parts.filter((step) => holds(other, step)).length * 2 > parts.length && byIt(other));
    // What HEAD still has, this item took out itself, whoever named the title last.
    const theirs = one.title !== null && !inHead(one.file, one.title) && outs().length > 0 && outs().every(others) ? outs()[0].sha : null;
    return { asked, parts, all: [...said.all], theirs, fewer: parts.filter((step) => heldIn(now, asked, step) < heldIn(one.read, asked, step)),
      missing: runsOn ? [...said.all].filter((step) => heldIn(now, asked, step) === 0) : null };
  };

  const elsewhere = (one, own) => {
    if (!paths.has(one)) paths.set(one, pathOf(one));
    const { asked, parts, all, theirs, fewer, missing } = paths.get(one);
    if (parts.length === 0) return false;
    const [mine, its] = [own, one.file].map((file) => at('', file));
    // Where fewer tests hold its steps than did, more than half of them beside the running ones are a test like it that is muted.
    if (fewer.filter((step) => besideIn(mine, asked).all.includes(step) || (missing && besideIn(its, asked).all.includes(step))).length * 2 > parts.length) return false;
    return (theirs !== null && !leftSome(all.filter((step) => heldIn(mine, asked, step) === 0), asked, own, theirs)) || (missing !== null && !leftSome(missing, asked, own, from));
  };
  return (one, own) => {
    if (!one.read.whole) return false;
    if (!told.has(one)) told.set(one, new Map());
    if (!told.get(one).has(own)) told.get(one).set(own, elsewhere(one, own));
    return told.get(one).get(own);
  };
}

module.exports = { wentOver };
