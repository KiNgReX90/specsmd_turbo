'use strict';

/**
 * What the files of an item hold in a state of its tree, a commit or, for '', the tree as the item leaves it (run-test-went.cjs asks):
 * the tests and their steps (run-test-steps.cjs), what a file gives a name and takes of others, and what it says, whether it reads as
 * code or not. Each is read once, when it is first asked for, and what is read adds to the weight of `load`, which has a bound.
 *
 * Node builtins only: the scripts run inside projects with no node_modules.
 */

const path = require('node:path');

const { readCode } = require('./run-test-calls.cjs');
const { holdsTests } = require('./run-test-files.cjs');
const { blobAt, keepBlob } = require('./run-test-moves.cjs');
const { SKIPPED, counts, statementsOf, stepsIn, stepsOfFile, valuesOf, weigh } = require('./run-test-steps.cjs');
const { WORD, codeOf, isBlock, namesIn, saidIn, tokensIn, wordsIn } = require('./run-test-tokens.cjs');

/** The words of what a step or a statement says. */
const wordsOf = ({ calls, names }) => [...calls.map(({ name }) => name), ...names];
/** What `map` holds for `key`, which `make` gives where it holds none. */
function held(map, key, make) {
  if (!map.has(key)) map.set(key, make());
  return map.get(key);
}
/** Those of a list by what `keyOf` gives of each. */
function groupBy(some, keyOf) {
  const by = new Map();
  for (const each of some) held(by, keyOf(each), () => []).push(each);
  return by;
}
/** As many commits as a file is read in by one call. */
const MANY = 50;
/** What only runs with the tests, and says nothing where they are named. */
const HOOK = /^(?:before|after)(?:Each|All)?$/;
const wholes = new WeakMap();
/** The steps of a test, those of its hooks first. */
const stepsOf = (one) => held(wholes, one, () => [...one.hooks, ...one.steps]);

/** The same for `file` in a state, which is asked for time and again. */
const heldIn = (map, state, file, make) => held(held(map, file, () => new Map()), state, make);

/** Whether a statement or a step only lists what its file hands on: it calls nothing. */
const hands = ({ key }) => /^(?:export|module \. exports =) \{[\w$\s,]*\}$/.test(key);

const NAMED = /^(?:(?:export|default|async) )*(?:const|let|var) [\w$]+ = /;
const HEAD = /^(?:(?:export|default|async) )*(?:function |class |\(|[\w$]+ =>).*\}$/;
/** The names that a step gives something by itself, as a function does what it is given, `on = true`, and that none of the steps `now` gives the same. */
const givesOf = ({ key }, now) => [...key.replace(NAMED, '').matchAll(/ ([\w$]+) = [^,)]*/g)].filter(([text]) => !now.some((step) => step.key.includes(text))).map(([, name]) => name);
/** Whether a step is only the head of a function or a class, which does nothing, and what it gives by itself is given so in one of the steps `now`. */
const opens = (step, now) => HEAD.test(step.key.replace(NAMED, '')) && givesOf(step, now).length === 0;

/** Whether a step gives `name` a value, and no function. */
const isValue = ({ gives, key }, name) => gives.includes(name) && !/^(?:async )?(?:\([^()]*\) =>|[\w$]+ =>|function )/.test(key);

/** Whether a step is only the head of a loop or a condition, which calls nothing: what is done there is a step of its own. */
const idles = ({ key, calls }) => calls.length === 0 && /^(?:for(?: await)?|while|if) \(.*\) \{ \}$/.test(key);

/** What the statement `part` of a file says, step by step, beside the one name it gives something. What it takes of others is one. */
function saidBy(read, { tokens, names, taken, from, to }) {
  if (taken) return [{ ...saidIn(tokens), said: tokens, gives: [], key: tokens.join(' '), from }];
  const steps = stepsIn(read, from, to);
  return names.length === 1 ? steps.map((step) => ({ ...step, names: [...step.names].filter((name) => name !== names[0]) })) : steps;
}

/**
 * What the text of a file says, whether it reads as code or not: `read`, that code, `words`, all its names, `lineOf`, and, each read when it is asked for,
 * `says`, each step, `takes`, what it takes of others, and `made`, the steps of what it gives a name, by that, with those of all
 * else by ''. What is read so adds to the weight of `load`.
 */
function sayingOf(raw, load) {
  const read = { ...readCode(raw), calls: new Map(), tests: new Map(), enders: new Set(), most: load.most };
  const found = new Map();
  const parts = () => held(found, 'parts', () => {
    weigh(load, raw.length);
    const all = statementsOf(read);
    read.values = valuesOf(all);
    return all;
  });
  return {
    read,
    words: wordsIn(read.text),
    lineOf: read.lineOf,
    says: () => held(found, 'says', () => parts().filter((part) => !hands(part)).flatMap((part) => saidBy(read, part))),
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
    for (const name of names) made.set(name, [...(made.get(name) || []), ...steps.map((step) => ({ ...step, head: step.waits[0], waits: step.waits.slice(1) }))]);
    if (names.length === 0) made.set('', [...(made.get('') || []), ...steps]);
  }
  return made;
}

/** A path without the ending of a file that code or data stands in. */
const endless = (file) => file.replace(/\.(?:[cm]?[jt]sx?|svelte|vue|astro|json)$/, '');
const bareName = (file) => path.posix.basename(file).replace(/\.\w+$/, '');
/** What the last name in a path begins with, up to its first dot, which stays whatever ending it is said with: `cart` of `lib/cart.svelte.ts`. */
const stemOf = (file) => file.slice(file.lastIndexOf('/') + 1).replace(/\..*$/s, '');
/** Finds files among `some` by what a file says of them. A tree has thousands, so a path is held only against those of its name and the indexes of a folder of that name. What it is held against counts for `load`. */
function pathsOver(some, load) {
  const [stems, folders] = [new Map(), new Map()];
  some.forEach((file, at) => {
    held(stems, stemOf(file), () => []).push(at);
    if (stemOf(file) === 'index') for (const folder of new Set(path.posix.dirname(file).split('/'))) held(folders, folder, () => []).push(at);
  });
  /** Those at the places `all` that are what `same` tells, in the order of the tree. */
  const among = (all, same) => {
    const places = [...new Set(all)].sort((one, two) => one - two);
    counts(load, 1 + places.length);
    return places.map((at) => some[at]).filter(same);
  };
  const [byStem, byFolder] = [stems, folders].map((by) => (name) => by.get(name) || []);
  /** The files that stand at the path which `spec` names in the file `by`, or at the end of one where it begins with a name for a folder, `$lib/cart`: that very file, or else one with another ending, or the index of that folder. */
  const filesAt = (spec, by) => {
    const near = /^\.{1,2}(?:\/|$)/.test(spec);
    if (!near && !/^[@~#$]\w*\//.test(spec)) return [];
    const is = (file, named) => (near ? file === named : `/${file}`.endsWith(`/${named}`));
    for (const named of near ? [path.posix.join(path.posix.dirname(by), spec)] : [spec.slice(1), spec.replace(/^[^/]*\//, '')]) {
      const own = byStem(stemOf(named));
      for (const [all, same] of [[own, (file) => is(file, named)], [own, (file) => is(endless(file), endless(named))],
        [byFolder(named.slice(named.lastIndexOf('/') + 1)), (file) => path.posix.basename(endless(file)) === 'index' && is(path.posix.dirname(file), named)]]) {
        const there = among(all, same);
        if (there.length > 0) return there;
      }
    }
    return [];
  };
  /** The files that `spec` may name in the file `by`: those at its path, or where none is there each by the last name in it, whatever its folder, and the index of a folder of that name. */
  const filesOf = (spec, by) => {
    const there = filesAt(spec, by);
    if (there.length > 0) return there;
    const last = path.posix.basename(path.posix.join(path.posix.dirname(by), spec)).replace(/^[@~#]/, '');
    const names = [last, bareName(last)];
    return among([...byStem(stemOf(last)), ...names.flatMap(byFolder)], (file) => names.includes(bareName(file)) || (bareName(file) === 'index' && file.split('/').some((folder) => names.includes(folder))));
  };
  return { filesAt, filesOf };
}

/** The paths in what a `package.json` says that it hands on under a path of it, `''` for itself: one, each under a condition, or `./src/*.js` for any. */
const pathsIn = (said) => (typeof said === 'string' ? [said] : Object.values(said ?? {}).flatMap(pathsIn));
const handedOn = (said, rest) => {
  const ways = Object.entries(Object(said)).filter(([way]) => way.startsWith('.'));
  if (ways.length === 0) return rest === '' ? pathsIn(said) : [];
  return ways.flatMap(([way, to]) => {
    const [start, end] = way.replace(/^\.\/?/, '').split('*');
    if (end === undefined) return start === rest ? pathsIn(to) : [];
    return rest.length >= start.length + end.length && rest.startsWith(start) && rest.endsWith(end) ? pathsIn(to).map((path) => path.replaceAll('*', rest.slice(start.length, rest.length - end.length))) : [];
  });
};

/** A file that is there for the tests, by its path, a test file with them. */
const HELPS = /(?:^|[/._-])(?:tests?|specs?|e2e|setup|support|helpers?|fixtures?|mocks?|stubs?|fakes?|harness)(?=[/._A-Z-]|$)|(?:Tests?|Specs?|Helpers?|Fixtures?|Mocks?|Stubs?|Fakes?|Harness)(?=[/._A-Z-]|$)/;
/** Where git looks for what the files of a tree take of each other: in those that `holdsTests` knows by their ending. */
const SCRIPTS = ['js', 'cjs', 'mjs', 'jsx', 'ts', 'cts', 'mts', 'tsx', 'svelte', 'vue', 'astro'].map((end) => `:(icase)*.${end}`);

/** Reads the states of an item's tree through `git` and `at` of `codeOver` (run-test-changes.cjs): `files` are those the item changed, `every` the test files among them, and `helps` tells a file that the config names as one that drives the real app for the tests. */
function statesOver({ at, git, files, every, helps = () => false }) {
  const [units, stepped, owns, mades, taken, wholly, indexes, saids, texts, sayings, named, takers, same, once, ends] = Array.from({ length: 15 }, () => new Map());
  const givers = new WeakMap();
  // How much was read, `weight`.
  const load = {};
  // With those the item took out.
  const tracked = () => held(once, 'tracked', () => [...new Set([...git(['ls-files', '-z']).split('\0'), ...files])].filter((file) => holdsTests(file) || file.endsWith('.json')));
  const paths = () => held(once, 'paths', () => pathsOver(tracked(), load));
  /** What the `package.json` files of the tree say: `asked`, the packages from elsewhere, and `own`, each that is a folder of the tree, by its name with the files that say so and what those hand on. */
  const packages = () => held(once, 'packages', () => {
    const [asked, own] = [new Set(), new Map()];
    for (const file of tracked().filter((each) => path.posix.basename(each) === 'package.json')) {
      try {
        const { name, main, exports, dependencies, devDependencies, peerDependencies, optionalDependencies } = JSON.parse(textAt('', file));
        if (name) held(own, name, () => []).push({ file, main, exports });
        for (const [each, from] of Object.entries({ ...dependencies, ...devDependencies, ...peerDependencies, ...optionalDependencies })) if (!/^(?:workspace|file|link):/.test(from)) asked.add(each);
      } catch (error) {
        // One that cannot be read tells of none.
      }
    }
    return { asked, own };
  });
  /** The files that `spec` names in the file `by`: a package, `svelte/server`, or one of node's own names none, but one that is a folder of the tree, whatever asks for it, those that it hands on, or at its path there or in the `src` of it. */
  const filesBy = (spec, by) => held(named, `${by}\n${spec}`, () => {
    if (spec.startsWith('node:')) return [];
    const [name, rest] = [spec.split('/').slice(0, spec.startsWith('@') ? 2 : 1).join('/'), spec.split('/').slice(spec.startsWith('@') ? 2 : 1).join('/')];
    const { asked, own } = packages();
    for (const { file, main, exports } of own.get(name) ?? []) {
      const ways = [handedOn(exports, rest), rest === '' && main ? [main] : []];
      // `./dist/desk.js` is built from `src/desk.ts`.
      for (const some of [...ways.flatMap((way) => [way, way.map((at) => at.replace(/^(?:\.\/)?[^/]+\//, 'src/'))]), [rest], [path.posix.join('src', rest)]]) {
        const there = some.flatMap((at) => paths().filesAt(`./${path.posix.join('.', at)}`.replace(/\/$/, ''), file));
        if (there.length > 0) return [...new Set(there)];
      }
    }
    return asked.has(name) && !own.has(name) ? [] : paths().filesOf(spec, by);
  });
  /** What a grep of the tree for `pattern` gives in the files that hold code, `how` it lists that. */
  const grepped = (pattern, ...how) => {
    try {
      return git(['grep', '--cached', '--no-color', '--full-name', '-z', '-I', ...how, '-E', '-e', pattern, '--', ...SCRIPTS]);
    } catch (error) {
      // No file says it.
      return '';
    }
  };
  /**
   * The files that say a text in quotes which ends as a path does, by the last name in it, with its ending and without: a tree is read once for all of them.
   * Each line is given from its first quote to the last such end, and every end in that is one: `doesn't/won't` and `'a'/2/'./b'` tell no quote that opens from one that ends.
   */
  const sayers = () => held(once, 'sayers', () => {
    const by = new Map();
    for (const line of grepped(`['"].*[/@~#][^'"/@~#[:space:]]+['"]`, '-o').split('\n').filter(Boolean)) {
      const [file, text] = line.split('\0');
      for (const [, last] of text.matchAll(/[/@~#]([^'"/@~#\s]+)(?=['"])/g)) for (const name of [last, last.replace(/\.[a-z]+$/, '')]) held(by, name, () => new Set()).add(file);
    }
    return by;
  });
  /** The files of the tree that say the name of `file` as one they take something of, but the test that is named for it, `cart.test.ts` of `cart.ts`. */
  const takersOf = (file) => held(takers, file, () => {
    const last = bareName(file) === 'index' ? path.posix.basename(path.posix.dirname(file)) : bareName(file);
    // A text with a space in it is most often no path, and a quote or a sign for a folder ends a name, so one with such in it is asked for by itself.
    const said = /[\s'"@~#]/.test(last) ? grepped(`['"][^'"]*[/@~#]${last.replace(/[^\w-]/g, '.')}(\\.[a-z]+)?['"]`, '-l').split('\0') : [...(sayers().get(last) || [])];
    // What a package of the tree hands on by itself is taken by the name of that.
    const names = [...packages().own.keys()].filter((name) => filesBy(name, file).includes(file));
    for (const name of names) said.push(...grepped(`['"]${name.replace(/[^\w@/-]/g, '.')}['"]`, '-l').split('\0'));
    // `./pages/index.js` takes an index as `./pages` does, and one that a package hands on is where its product begins.
    const leads = (by) => [...textAt('', by).matchAll(/(?<=['"])[^'"\n]*[/@~#]index(?:\.[a-z]+)?(?=['"])/g)].some(([spec]) => paths().filesAt(spec, by).includes(file));
    if (bareName(file) === 'index' && names.length === 0) said.push(...[...(sayers().get('index') || [])].filter(leads));
    return said.filter((each) => each !== file && holdsTests(each) && bareName(each).replace(/[-_.](?:test|spec)$/, '') !== last);
  });
  /** Those of the `takersOf` a file that name that very one, and not another of its name in some other folder. */
  const ownTakersOf = (file) => held(takers, `own ${file}`, () => {
    const last = bareName(file);
    if (last === 'index' || !tracked().some((each) => each !== file && bareName(each) === last)) return takersOf(file);
    const fresh = takersOf(file).filter((by) => !texts.has(`:${by}`));
    if (fresh.length > 1) readAll(fresh);
    return takersOf(file).filter((by) => [...textAt('', by).matchAll(/(?<=['"])[^'"\n]*[/@~#][^'"\n]+(?=['"])/g)].some(([spec]) => bareName(spec) === last && filesBy(spec, by).includes(file)));
  });
  /**
   * Whether `file` is the product's and not there for the tests: its path says nothing of those, and another such file takes something
   * of it, but one that tests alone take something of, or nobody does: there the product begins. `by` gives what takes a file.
   */
  const productBy = (by) => (file) => {
    const alone = (each) => by(each).length > 0 && by(each).every((one) => HELPS.test(one));
    return !HELPS.test(file) && (by(file).length === 0 || by(file).some((one) => !HELPS.test(one) && !alone(one)));
  };
  /** The same, by whatever takes a file of that name, and by what takes that very one, which has to be read for that: none of what `helps`. */
  const [isProduct, isOwn] = [productBy(takersOf), productBy(ownTakersOf)];
  const isOwnProduct = (file) => !helps(file) && isOwn(file);
  /** Whether what a test does ends at `file`, which is the product's: what `helps` it goes on there, though a script takes something of that as well. */
  const endsAt = (file) => held(ends, file, () => !helps(file) && isProduct(file));
  // The commits that a file is read in at once, by an answer, which asks for most files in each.
  const [revs, asked] = [[], new Set()];
  const textAt = (state, file) => held(texts, `${state}:${file}`, () => {
    if (revs.includes(state) && !asked.has(file)) {
      asked.add(file);
      for (let at = 0; at < revs.length; at += MANY) readAll([file], revs.slice(at, at + MANY));
    }
    return blobAt(git, state || ':0', file);
  });
  /** Reads the files `some` in one call, as the tree holds them or as each of the commits `revs` does: an item may change many. One that this does not show is read by itself. */
  const readAll = (some, revs = []) => {
    let shown = '';
    try {
      shown = git(['grep', ...(revs.length > 0 ? [] : ['--cached']), '-I', '-z', '--full-name', '--no-color', '--no-line-number', '--no-column', '-e', '', ...revs, '--', ...some.map((file) => `:(literal)${file}`)]);
    } catch (error) {
      return;
    }
    const rows = new Map();
    for (const line of shown.split('\n')) {
      const [place, ...said] = line.split('\0');
      if (said.length === 1) held(rows, place, () => []).push(said[0]);
    }
    for (const [cut, said] of rows) {
      // A name cut out of what git gave would keep all of that alive.
      const place = Buffer.from(cut).toString();
      const [at, read] = [place.indexOf(':'), `${said.join('\n')}\n`];
      const text = held(same, read, () => read);
      // What a commit holds stays so, and what the tree does not.
      if (revs.length === 0) texts.set(`:${place}`, text);
      else keepBlob(git, place.slice(0, at), place.slice(at + 1), text);
    }
  };
  // A text that many states hold is read once.
  const sayingAt = (state, file) => held(sayings, textAt(state, file), () => sayingOf(textAt(state, file), load));

  /** What `file` holds in a state of the tree: `tests`, each with that `file`, `parts`, all else, with their `keys`, and `by`, the tests by their paths. */
  const fileAt = (state, file) => heldIn(units, state, file, () => {
    const read = at(state, file);
    const home = { read, tests: [], parts: [], keys: new Set(), by: new Map() };
    if (!read.whole) return home;
    // One text at `at` is one `read`, and it is the same in all states but the last, where what it takes may be another.
    const { tests, parts } = held(held(stepped, read, () => new Map()), state === '', () => {
      const told = stepsOfFile(read, (spec) => {
        const by = filesBy(spec, file);
        const skips = by.filter((each) => SKIPPED.test(textAt('', each)));
        return { skips: skips.length > 0, hooks: skips.some((each) => /(?:before|after)(?:Each|All)?\s*\(/.test(textAt('', each))), now: state === '' && by.some((each) => files.includes(each)) ? ' changed' : '' };
      });
      weigh(load, told.weight);
      return told;
    });
    for (const one of tests) {
      home.tests.push({ ...one, file });
      held(home.by, one.path, () => []).push(home.tests[home.tests.length - 1]);
    }
    return Object.assign(home, { parts, keys: new Set(parts.map(({ key }) => key)) });
  });
  /** The steps by each name that a file itself gives something in a state, a test file beside its tests, and by '' what it runs. */
  const ownAt = (state, file) => heldIn(owns, state, file, () => (every.includes(file) ? (({ read, parts }) => held(givers, parts, () => madeOf(read, parts)))(fileAt(state, file)) : sayingAt(state, file).made()));
  /** What a file takes of others in a state, by the name it has here, '' where it has none: each the `spec` of the other and the name it has there, `own`. */
  const takesAt = (state, file) => heldIn(taken, state, file, () => {
    const by = new Map();
    for (const { spec, locals, aliases } of every.includes(file) ? fileAt(state, file).parts.flatMap((part) => part.taken || []) : sayingAt(state, file).takes()) {
      const own = new Map(aliases);
      for (const local of locals.length > 0 ? locals : ['']) held(by, local, () => []).push({ spec, own: own.get(local) ?? local });
    }
    return by;
  });
  /** The names that stand for all of what a file takes of another in a state, `import * as desk` and `const desk = require('./desk')`, or for its default. */
  const wholesAt = (state, file) => heldIn(wholly, state, file, () => new Set((every.includes(file) ? fileAt(state, file).parts.flatMap((part) => part.taken || []) : sayingAt(state, file).takes()).flatMap(({ wholes = [] }) => wholes)));
  /** The steps by each name that what a file makes, or takes of another file, gives it in a state. */
  const madeAt = (state, file) => heldIn(mades, state, file, () => {
    const made = new Map(ownAt(state, file));
    const add = (name, steps) => made.set(name, [...(made.get(name) || []), ...steps]);
    for (const { taken: from } of fileAt(state, file).parts) {
      for (const each of from ? filesBy(from.spec, file) : []) {
        const theirs = ownAt(state, each);
        const own = new Map(from.aliases);
        // What the file gives by itself has no name there.
        for (const local of from.locals) if (!theirs.has(local)) add(local, theirs.get(own.get(local)) || theirs.get('') || []);
        for (const [name, steps] of theirs) add(name, steps);
      }
    }
    return made;
  });
  /**
   * What the titles of `ones`, a test of `file` and the groups around it, mean in a state, as one text: all that the file says of each name in them, and of
   * each name in that, where the test can see it and beside what its tests and hooks do, and what another file says of one that it takes there.
   */
  const meant = (state, file, ones) => {
    const said = new Map();
    const reading = (by) => (every.includes(by) ? at(state, by) : sayingAt(state, by).read);
    /** All that a file says, and each that it takes something of. */
    const whole = (by) => {
      if (said.has(by)) return;
      said.set(by, [textAt(state, by)]);
      for (const { taken: from } of statementsOf(reading(by))) if (from) filesBy(from.spec, by).forEach(whole);
    };
    /** The same of `name` in the blocks of a file that open at each of `around`, the inner one first, the last of which ends for this at `to`. */
    const tell = (by, name, around, to) => {
      const read = reading(by);
      const found = held(said, `${by}\n${name}`, () => []);
      if (found.length > 0) return found;
      around.forEach((bracket, inner) => {
        for (const { from, to: end, taken: other } of statementsOf(read, bracket)) {
          const holds = [inner === 0 ? to : around[inner - 1] + 1, ...read.tests.keys()].filter((place) => from < place && place < end);
          const tokens = tokensIn(read, from, Math.min(end, ...holds));
          if (HOOK.test(tokens[0]) || !namesIn(codeOf(tokens)).includes(name)) continue;
          found.push(tokens.join(' '));
          const own = other && (new Map(other.aliases).get(name) ?? name);
          for (const each of other ? filesBy(other.spec, by) : []) if (tell(each, own, [-1]).length === 0) whole(each);
          for (const more of other ? [] : namesIn(codeOf(tokens))) if (!WORD.test(more) && !said.has(`${by}\n${more}`)) tell(by, more, around, to);
        }
      });
      return found;
    };
    const read = at(state, file);
    const around = [];
    for (let open = read.inside[ones[0].call.start]; open >= 0; open = read.inside[open]) if (read.text[open] === '{' && isBlock(read.text, open)) around.push(open);
    for (const { call } of ones) for (const name of namesIn(codeOf(tokensIn(read, ...call.parts[0])))) tell(file, name, [...around, -1], ones[0].call.start);
    return JSON.stringify([...said.values()]);
  };
  const testsAt = (state) => held(once, state, () => every.flatMap((file) => fileAt(state, file).tests));
  /** The steps of the tests of a state, or of those of its file `file` alone, by their keys, each with the test, `one`, that has it. */
  const indexAt = (state, file = '') => heldIn(indexes, state, file, () => {
    const index = new Map();
    for (const one of file === '' ? testsAt(state) : fileAt(state, file).tests) for (const step of stepsOf(one)) held(index, step.key, () => []).push({ one, step });
    return index;
  });
  /** The steps of the tests a file has now by each name they say, `names`, and each call, `texts`, each with the test, `one`, that has it. */
  const saidAt = (file) => held(saids, file, () => {
    const [names, calls] = [new Map(), new Map()];
    for (const one of fileAt('', file).tests) {
      for (const step of stepsOf(one)) {
        for (const word of wordsOf(step)) held(names, word, () => []).push({ one, step });
        for (const { text } of step.calls) held(calls, text, () => []).push({ one, step });
      }
    }
    return { names, texts: calls };
  });
  return { load, readAll, readOver: (some) => revs.push(...some), filesBy, isProduct, isOwnProduct, endsAt, meant, textAt, sayingAt, fileAt, ownAt, takesAt, wholesAt, madeAt, testsAt, indexAt, saidAt };
}

module.exports = { givesOf, groupBy, hands, held, heldIn, idles, isValue, opens, pathsOver, saidBy, statesOver, stepsOf, wordsOf };
