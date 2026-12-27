'use strict';

/**
 * Whether a test that ran before an item and is gone by its title (run-test-gone.cjs) is accounted for, beside a test the item puts
 * back under a skip (run-test-put-back.cjs). It may be that one in other words, so it counts against it unless the code proves that
 * it is not. That takes one of these:
 *
 *   it runs on           a test of the same file under a title no test of the item's files had, which came by this item or by the
 *                        commit that took the old title out, has more than half of its steps
 *   another item's loss  every commit that took its title out of the file since it last came there names other items alone in its
 *                        `Item:` trailers, so the loss is told where those are proven. One without a trailer tells nobody
 *
 * And it takes that nothing comes back: no step (run-test-steps.cjs) of any test that ran at the item's start, that a fold brought
 * or that a commit brought since, which no test of its file surely runs any more, has a call or a name of its own in code that may
 * not run. That is each test under a skip or behind what the other did not stand behind, what in a running test waits for something,
 * each function those name, and each file the item changed or those take something of, over one file more, that has a word with them.
 * A call a running test makes in the very same words is no sign, nor is what stood in the same place before the item. The steps of
 * what a test names in its file, or in one that takes something of, are its own as well, but where it still does them so. A step in
 * the same words is another one where its names are given by another file now, or by the test itself.
 *
 * What is not read for sure counts as a step that came back, and a test is not proven where that is too much to judge or fails. A step
 * that was put nowhere is told by nothing here.
 *
 * Node builtins only: the scripts run inside projects with no node_modules.
 */

const path = require('node:path');

const { OFF, readCode } = require('./run-test-calls.cjs');
const { holdsTests } = require('./run-test-files.cjs');
const { blobAt } = require('./run-test-moves.cjs');
const { SKIPPED, statementsOf, stepsIn, stepsOfFile, weigh } = require('./run-test-steps.cjs');
const { saidIn, wordsIn } = require('./run-test-tokens.cjs');

/** A text with each quote as it is said. */
const spoken = (text) => text.replace(/\\(['"`])/g, '$1');
/** How often a text, as `spoken` gives it, says `title` between quotes. */
const quoted = (text, title) => ['\'', '"', '`'].reduce((sum, quote) => sum + text.split(`${quote}${title}${quote}`).length - 1, 0);
/** The words of what a step or a statement says. */
const wordsOf = ({ calls, names }) => [...calls.map(({ name }) => name), ...names];
const stepsOf = ({ hooks, steps }) => [...hooks, ...steps];
/** Whether a test that runs does all of a step. */
const sureOf = ({ sure, waits }) => sure && waits.length === 0;
/** What `map` holds for `key`, which `make` gives where it holds none. */
function held(map, key, make) {
  if (!map.has(key)) map.set(key, make());
  return map.get(key);
}

const sets = new WeakMap();
/** Whether each of the list `some` is in the list `all`. */
function within(some, all) {
  const set = held(sets, all, () => new Set(all));
  return some.every((each) => set.has(each));
}
/** Whether `was` is the step `now`, which waits for no more than that did. */
const alike = (was, now) => was.key === now.key && within(now.waits, was.waits);

/** What the statement `part` that gives something a name says beside that name. */
function madeBy({ tokens, names }) {
  const said = saidIn(tokens);
  return names.length === 1 ? { ...said, names: [...said.names].filter((name) => name !== names[0]) } : said;
}

/**
 * What the text of a file says, whether it reads as code or not: `words`, all its names, and, each read when it is asked for, `says`,
 * each statement, `takes`, what it takes of others, and `made`, the steps of what it gives a name, by that, with those of all else by ''.
 * What is read so adds to the weight of `load`.
 */
function sayingOf(raw, load) {
  const read = { ...readCode(raw), calls: new Map(), tests: new Map(), enders: new Set() };
  const found = new Map();
  const parts = () => held(found, 'parts', () => {
    weigh(load, raw.length);
    return statementsOf(read);
  });
  // A list of what it hands on calls nothing.
  const lists = ({ key }) => /^(?:export|module \. exports =) \{[\w$\s,]*\}$/.test(key);
  return {
    words: wordsIn(read.text),
    says: () => held(found, 'says', () => parts().filter((part) => !lists(part)).map(madeBy)),
    takes: () => parts().flatMap(({ taken }) => (taken ? [taken] : [])),
    made: () => held(found, 'made', () => madeOf(read, parts())),
  };
}

/** The steps of the statements `parts` of a file by each name they give something, which wait for no head of that, and by '' where they give none. */
function madeOf(read, parts) {
  const made = new Map();
  for (const { from, to, names, taken } of parts) {
    if (taken) continue;
    const steps = stepsIn(read, from, to);
    for (const name of names) made.set(name, [...(made.get(name) || []), ...steps.map((step) => ({ ...step, waits: step.waits.slice(1) }))]);
    if (names.length === 0) made.set('', [...(made.get('') || []), ...steps]);
  }
  return made;
}

/** What is said in code that may not run: `names`, those a step may be told by there, and `tokens`, all its words and literals. */
class Muted {
  constructor() { Object.assign(this, { names: new Set(), tokens: new Set() }); }

  /** Adds what a step or a statement says, but the calls that `made` tells of by their text. */
  add({ calls, names, tokens }, made = () => false) {
    for (const { name, text } of calls) if (text === null || !made(text)) this.names.add(name);
    for (const name of names) this.names.add(name);
    for (const token of tokens) this.tokens.add(token);
  }

  /** Whether all that a step says is said there, each name its test gives something by itself or as what that is. */
  holds({ tokens, means = tokens }) {
    return [tokens, means].some((said) => said.size > 0 && [...said].every((token) => this.tokens.has(token)));
  }

  /** Whether a step may be among it, where `known` tells of a name whether running tests say it. */
  has(step, known) {
    return step.calls.some(({ name }) => this.names.has(name)) || [...step.names].some((name) => this.names.has(name) && !known(name)) || this.holds(step);
  }
}

/** The files among `some` that `spec` may name in the file `by`: each by the last name in it, whatever its folder, and the index of a folder of that name. */
function filesOf(some, spec, by) {
  const bare = (file) => path.posix.basename(file).replace(/\.\w+$/, '');
  const last = path.posix.basename(path.posix.join(path.posix.dirname(by), spec)).replace(/^[@~#]/, '');
  const names = [last, bare(last)];
  return some.filter((file) => names.includes(bare(file)) || (bare(file) === 'index' && file.split('/').some((folder) => names.includes(folder))));
}

/**
 * Tells of a test that ran and is gone, as `gone` of run-test-gone.cjs gives it, whether it is accounted for, as the head of this
 * file says. `item` holds `at` of `codeOver` (run-test-changes.cjs), `from`, the item's start, `ran`, `git`, which reads the tree,
 * `files`, those the item changed, and `items`, the ids the proof is of.
 */
function wentOver({ at, from, ran, git, files, items }) {
  const [logs, heads, units, mades, sources, indexes, saids, pasts, classes, texts, sayings, named, told, once] = Array.from({ length: 14 }, () => new Map());
  // How much was read, `weight`, and whether that `failed`.
  const load = {};
  const ours = ({ items: ids }) => ids.some((id) => items.includes(id));
  /** The commits since the item's start that changed `file`, the newest first: each the `items` it names, the lines it put in, `came`, and took out, `went`. */
  const commitsOf = (file) => held(logs, file, () => git(['log', '-p', '-U0', '--topo-order', '--no-merges', '--no-follow', '--no-renames', '--no-color', '--no-ext-diff', '--no-textconv', '--no-show-signature',
    '--format=%x01%H %(trailers:key=Item,valueonly,unfold,separator=%x20)', `${from}..HEAD`, '--', `:(literal)${file}`]).split(/^(?=\x01)/m).filter(Boolean).map((said) => {
    const [head, ...lines] = said.slice(1).split('\n');
    const [sha, ...ids] = head.split(/[\s,]+/).filter(Boolean);
    return { sha, items: ids, ...Object.fromEntries([['came', '+'], ['went', '-']].map(([way, sign]) => [way, spoken(lines.filter((line) => line.startsWith(sign)).join('\n'))])) };
  }));
  /** The last commit that put `title` in `file`, `came`, and those that took it out since, `outs`. */
  const handsOf = (file, title) => {
    const outs = [];
    for (const commit of commitsOf(file)) {
      const more = quoted(commit.came, title) - quoted(commit.went, title);
      if (more > 0) return { outs, came: commit };
      if (more < 0) outs.push(commit);
    }
    return { outs, came: null };
  };
  const inHead = (file, title) => quoted(held(heads, file, () => spoken(blobAt(git, 'HEAD', file))), title) > 0;

  // With those the item took out.
  const tracked = () => held(once, 'tracked', () => [...new Set([...git(['ls-files', '-z']).split('\0'), ...files])].filter((file) => holdsTests(file) || file.endsWith('.json')));
  const filesBy = (spec, by) => held(named, `${by}\n${spec}`, () => filesOf(tracked(), spec, by));
  const textAt = (state, file) => held(texts, `${state}:${file}`, () => blobAt(git, state || ':0', file));
  /** Reads the files `some` as the tree holds them in one call: an item may change many. One that this does not show is read by itself. */
  const readAll = (some) => {
    let shown = '';
    try {
      shown = git(['grep', '--cached', '-I', '-z', '--full-name', '--no-color', '--no-line-number', '--no-column', '-e', '', '--', ...some.map((file) => `:(literal)${file}`)]);
    } catch (error) {
      return;
    }
    const rows = new Map();
    for (const line of shown.split('\n')) {
      const [file, ...said] = line.split('\0');
      if (said.length === 1) held(rows, file, () => []).push(said[0]);
    }
    for (const [file, said] of rows) texts.set(`:${file}`, said.join('\n'));
  };
  const sayingAt = (state, file) => held(sayings, `${state}:${file}`, () => sayingOf(textAt(state, file), load));

  /** What `file` holds in a state of the tree: `tests`, each with that `file`, `parts`, all else, with their `keys`, and `by`, the tests by their paths. */
  const fileAt = (state, file) => held(units, `${state}:${file}`, () => {
    const read = at(state, file);
    const home = { read, tests: [], parts: [], keys: new Set(), by: new Map() };
    if (!read.whole) return home;
    const { tests, parts, weight } = stepsOfFile(read, (spec) => {
      const by = filesBy(spec, file);
      const skips = by.filter((each) => SKIPPED.test(textAt('', each)));
      return { skips: skips.length > 0, hooks: skips.some((each) => /(?:before|after)(?:Each|All)?\s*\(/.test(textAt('', each))), now: state === '' && by.some((each) => files.includes(each)) ? ' changed' : '' };
    });
    weigh(load, weight);
    for (const one of tests) {
      home.tests.push({ ...one, file });
      held(home.by, one.path, () => []).push(one);
    }
    return Object.assign(home, { parts, keys: new Set(parts.map(({ key }) => key)) });
  });
  /** What gives each name of a file something in a state: the file itself, or what it takes that of. */
  const sourcesAt = (state, file) => held(sources, `${state}:${file}`, () => {
    const from = new Map();
    for (const { names, taken } of fileAt(state, file).parts) {
      const own = new Map(taken ? taken.aliases : []);
      for (const name of names) if (!taken) from.set(name, '');
      for (const local of taken ? taken.locals : []) from.set(local, `${own.get(local) ?? local} from ${taken.spec}`);
    }
    return from;
  });
  /** The steps by each name that what a file makes, or takes of another file, gives it in a state. */
  const madeAt = (state, file) => held(mades, `${state}:${file}`, () => {
    const { read, parts } = fileAt(state, file);
    const made = madeOf(read, parts);
    const add = (name, steps) => made.set(name, [...(made.get(name) || []), ...steps]);
    for (const { taken } of parts) {
      for (const each of taken ? filesBy(taken.spec, file) : []) {
        const theirs = sayingAt(state, each).made();
        const own = new Map(taken.aliases);
        // What the file gives by itself has no name there.
        for (const local of taken.locals) if (!theirs.has(local)) add(local, theirs.get(own.get(local)) || theirs.get('') || []);
        for (const [name, steps] of theirs) add(name, steps);
      }
    }
    return made;
  });
  const testsAt = (state) => held(once, state, () => ran.every.flatMap((file) => fileAt(state, file).tests));
  /** The steps of the tests of a state, by their keys, each with the test, `one`, that has it. */
  const indexAt = (state) => held(indexes, state, () => {
    const index = new Map();
    for (const one of testsAt(state)) for (const step of stepsOf(one)) held(index, step.key, () => []).push({ one, step });
    return index;
  });
  /** The steps of the tests a file has now by each name they say, `names`, and each call, `texts`, each with the test, `one`, that has it. */
  const saidAt = (file) => held(saids, file, () => {
    const [names, texts] = [new Map(), new Map()];
    for (const one of fileAt('', file).tests) {
      for (const step of stepsOf(one)) {
        for (const word of wordsOf(step)) held(names, word, () => []).push({ one, step });
        for (const { text } of step.calls) held(texts, text, () => []).push({ one, step });
      }
    }
    return { names, texts };
  });
  /** The steps of a test of `file`, its head with them, that one of its path had at the item's start, where that ran no more than this does. */
  const pastOf = (file, one) => held(pasts, one, () => {
    const then = (fileAt(from, file).by.get(one.path) || []).filter((each) => within(one.gates, each.gates)).flatMap((each) => [each.head, ...stepsOf(each)]);
    return new Set([one.head, ...stepsOf(one)].filter((step) => then.some((each) => alike(each, step))));
  });
  /** The tests that ran, or may have, at the item's start, at the tip of a fold, and after each commit since, each with its `state`. */
  const ranBefore = () => {
    const live = (state, tests) => tests.filter((one) => one.state < OFF).map((one) => ({ one, state }));
    return [...[from, ...ran.ranges.map(({ tip }) => tip)].flatMap((state) => live(state, testsAt(state))), ...ran.every.flatMap((file) => commitsOf(file).flatMap(({ sha }) => live(sha, fileAt(sha, file).tests)))];
  };
  /** The names more than one test said at the item's start. */
  const common = () => held(once, 'common', () => {
    const [said, twice] = [new Set(), new Set()];
    for (const one of testsAt(from)) for (const name of new Set(stepsOf(one).flatMap(wordsOf))) (said.has(name) ? twice : said).add(name);
    return twice;
  });
  const near = files.filter((file) => holdsTests(file) && !ran.every.includes(file));

  /** Adds to `muted` what the code that says `words` may reach: what the test files make, `makers`, those they take something of, `taken`, and those the item changed. */
  const reach = (muted, words, makers, taken) => {
    const add = (said) => {
      muted.add(said);
      for (const word of wordsOf(said)) words.add(word);
    };
    const [reached, open, beside] = [new Set(), new Set(makers), new Set(near)];
    const enter = (file, far) => {
      if (reached.has(file)) return;
      reached.add(file);
      const { says, takes } = sayingAt('', file);
      says().forEach(add);
      // One file more, and no further.
      if (!far) taken.push(...takes().map((each) => ({ ...each, by: file, far: true })));
    };
    for (let size = -1; size !== words.size + reached.size + taken.length;) {
      size = words.size + reached.size + taken.length;
      for (const part of open) if (part.names.some((name) => words.has(name)) && open.delete(part)) add(madeBy(part));
      for (const { locals, aliases, spec, by, far } of [...taken]) {
        for (const [local, own] of aliases) if (words.has(local)) add({ calls: [], names: [own], tokens: [own] });
        const used = locals.length === 0 || locals.some((local) => words.has(local));
        for (const file of filesBy(spec, by)) if (used) enter(file, far); else beside.add(file);
      }
      for (const file of beside) if (sayingAt('', file).words.some((word) => words.has(word))) enter(file, false);
    }
  };

  /** What runs now as surely as the test `gone` did, `says`, whether one of its file says a name, and what is said where that is not so. */
  const seenFrom = (gone) => {
    const [sure, counts, stands, spoke, found, waiting] = Array.from({ length: 6 }, () => new Map());
    /** Whether `one` stands behind nothing that `gone` did not stand behind, and each hook around it did what it does before. */
    const runs = (one) => held(sure, one, () => within(one.gates, gone.gates) && one.hooks.every(({ key }) => indexAt(from).has(key) || gone.hooks.some((hook) => hook.key === key)));
    /** How many tests of the file do `step` in a state, behind no more than it waited for. */
    const times = (state, { key, waits }) => held(counts, JSON.stringify([state, key, waits]), () => new Set((indexAt(state).get(key) || [])
      .filter(({ one, step }) => one.file === gone.file && runs(one) && within(step.waits, waits)).map(({ one }) => one)).size);
    /** Whether no more tests do `step`, that of one now, behind no less than it waits for than did so at the item's start. */
    const stoodAt = (step) => held(stands, JSON.stringify([step.key, step.waits]), () => {
      const [then, now] = [from, ''].map((state) => new Set((indexAt(state).get(step.key) || []).filter((each) => runs(each.one) && alike(each.step, step)).map(({ one }) => one)).size);
      return now <= then;
    });
    /** Whether a running test of `file` surely does what `by` of `saidAt` has under `said`. */
    const does = (file, by, said) => (saidAt(file)[by].get(said) || []).some(({ one, step }) => sureOf(step) && runs(one));

    const mutedNow = () => {
      const [muted, words, makers, taken] = [new Muted(), new Set(), [], []];
      for (const file of ran.every) {
        const { read, tests, parts } = fileAt('', file);
        const name = (said) => {
          for (const word of wordsOf(said)) words.add(word);
          // `await import('./helpers')`
          for (const token of said.tokens) if (/^'(?:\.{1,2}|[@~#]\w*)\//.test(token)) taken.push({ spec: token.slice(1, -1), locals: [], aliases: [], by: file });
        };
        if (!read.whole) for (const said of sayingOf(read.raw, load).says()) muted.add(said);
        for (const one of tests) {
          const on = runs(one);
          for (const step of on ? stepsOf(one) : [one.head, ...stepsOf(one)]) {
            const stood = on ? sureOf(step) || stoodAt(step) : pastOf(file, one).has(step);
            if (stood && one.state === 0) continue;
            name(step);
            if (on && step.sure) held(waiting, step.waits.join('\n'), () => ({ waits: step.waits, said: new Muted() })).said.add(step);
            else if (!stood) muted.add(step, (text) => does(file, 'texts', text));
          }
        }
        const before = fileAt(from, file).keys;
        for (const part of parts) {
          if (part.taken) taken.push({ ...part.taken, by: file });
          else if (part.names.length > 0 && (before.has(part.key) || part.names.some((each) => does(file, 'names', each)))) makers.push(part);
          else if (!before.has(part.key)) {
            name(madeBy(part));
            muted.add(madeBy(part));
          }
        }
      }
      reach(muted, words, makers, taken);
      return muted;
    };
    const muted = () => held(found, 'muted', mutedNow);
    // What a running test of the file says, in a step it surely does or did at the item's start, is no name of a step of its own.
    const says = (name) => held(spoke, name, () => (saidAt(gone.file).names.get(name) || []).some(({ one, step }) => runs(one) && (sureOf(step) || stoodAt(step))));
    // Nor is, for one that calls something, what two tests said there.
    const known = ({ calls }) => (calls.length > 0 ? (name) => says(name) || common().has(name) : says);
    /** Whether `step`, which no test surely runs any more, may be in code that may not run. */
    const back = (step) => muted().has(step, known(step)) || [...waiting.values()].some(({ waits, said }) => !within(waits, step.waits) && said.has(step, known(step)));
    return { times, says, back, again: (step) => muted().holds(step) };
  };
  const seen = (one) => held(classes, JSON.stringify([one.file, one.gates, one.hooks.map(({ key }) => key)]), () => seenFrom(one));

  /** Whether the test `other` has more than half of the steps of `one`, and, where `still` is set, waits for each of those that one waited for. */
  const carries = (other, one, still = false) => {
    const by = (steps) => {
      const [keys, made] = [new Set(steps.map(({ key }) => key)), new Set(steps.flatMap(({ calls }) => calls.map(({ text }) => text)))];
      return ({ key, calls }) => keys.has(key) || (calls.length > 0 && calls.every(({ text }) => text !== null && made.has(text)));
    };
    const [any, awaited] = [stepsOf(other), stepsOf(other).filter((step) => step.awaited || step.handed)].map(by);
    return one.steps.filter((step) => (still && step.awaited ? awaited : any)(step)).length * 2 > one.steps.length;
  };
  /** Whether a step that the test `one` of `state` ran comes back where it may not run, its own or one of what it names in its file. */
  const comesBack = ({ one, state }) => {
    const { times, says, back, again } = seen(one);
    const steps = stepsOf(one);
    const lost = (step) => times('', step) === 0 && back(step);
    if (steps.some(lost)) return true;
    // Where fewer tests do its steps than did, more than half of them back are a test like it that is muted, and one is where the test in its place has it no more.
    const fewer = steps.filter((step) => times('', step) < times(state, step));
    if (fewer.filter(again).length * 2 > steps.length) return true;
    const left = fewer.filter(back);
    const heirs = left.length === 0 ? [] : fileAt('', one.file).tests.filter((other) => (other.title === one.title || !ran.stood(other.title)) && carries(other, one));
    if (heirs.length > 0 && left.some(({ key }) => !heirs.some((other) => stepsOf(other).some((step) => step.key === key)))) return true;
    const open = new Set(steps.flatMap(wordsOf));
    for (const name of open) {
      const inner = madeAt(state, one.file).get(name) || [];
      const now = says(name) ? madeAt('', one.file).get(name) || [] : [];
      const gone = inner.filter((step) => !now.some((each) => alike(step, each)));
      // What a name does may stand behind more now, or be done by another of that name.
      if (gone.some((step) => lost(step) || now.some(({ key }) => key === step.key))) return true;
      if ((inner.length === 0 || gone.length > 0) && sourcesAt(state, one.file).get(name) !== sourcesAt('', one.file).get(name) && says(name)) return true;
      for (const word of inner.flatMap(wordsOf)) open.add(word);
    }
    return false;
  };
  /** Whether anything comes back, seen from each test that ran. */
  const anyBack = () => held(once, 'back', () => {
    if (near.length > 1) readAll(near);
    return ranBefore().some(comesBack);
  });

  /** Whether `one` runs on under another title. */
  const runsOn = (one) => {
    /** Whether this item brought the test `title` in, or the commit that took this one out. */
    const byIt = (title) => {
      if (!inHead(one.file, title)) return true;
      const { came } = handsOf(one.file, title);
      return came !== null && (ours(came) || handsOf(one.file, one.title).outs.includes(came));
    };
    return fileAt('', one.file).tests.some((other) => other.title !== null && !ran.stood(other.title) && carries(other, one, true) && byIt(other.title));
  };
  /** Whether other items took the title of `one` out. What HEAD still has, this item took out itself, whoever named the title last. */
  const theirs = ({ file, title }) => {
    const { outs } = handsOf(file, title);
    return !inHead(file, title) && outs.length > 0 && outs.every((commit) => commit.items.length > 0 && !ours(commit));
  };

  return ({ call, file, state }) => held(told, `${state}:${file}:${call.open}`, () => {
    if (load.failed) return false;
    try {
      const one = fileAt(state, file).tests.find(({ open }) => open === call.open);
      return one?.made === false && (runsOn(one) || theirs(one)) && !anyBack();
    } catch (error) {
      // What fails to be judged is not proven, and what else is gone is judged by the same files.
      load.failed = true;
      return false;
    }
  });
}

module.exports = { wentOver };
