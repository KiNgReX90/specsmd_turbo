'use strict';

/**
 * Whether a step only reads a file that it names, as a text, or asks whether that is there (run-test-moved.cjs): `readFileSync(new URL('./cart.test.js',
 * import.meta.url), 'utf8')` runs nothing of it. Everything else that names a file may run it, `spawn(process.execPath, [file])` or `import(file)`, so a
 * file is only read where each call around its path shows as one of node's own.
 *
 * Node builtins only: the scripts run inside projects with no node_modules.
 */

const { held } = require('./run-test-states.cjs');
const { weigh } = require('./run-test-steps.cjs');
const { NAME, WORD, pairsOf, tokensIn } = require('./run-test-tokens.cjs');

const DOT = /^\??\.$/;
const [DISK, READS] = [/^(?:node:)?fs(?:\/promises)?$/, /^(?:(?:access|exists|l?stat|readFile)(?:Sync)?|createReadStream)$/];
/** What only writes a path another way, and where a file takes it from. */
const [PATHS, WRITES] = [/^(?:node:)?(?:fs|path(?:\/(?:posix|win32))?|url)$/, /^(?:URL|fileURLToPath|join|normalize|pathToFileURL|realpathSync|resolve)$/];

/** The names that a call at the bracket `open` goes by, `fs . promises . readFile (`, or null where it is none, or that of a thing that has no name. */
const calledAt = (tokens, open) => {
  const path = [];
  if (tokens[open] !== '(') return null;
  for (let at = open - 1; NAME.test(tokens[at] || '') && !WORD.test(tokens[at]); at -= 2) {
    path.unshift(tokens[at]);
    if (!DOT.test(tokens[at - 1] || '')) return path;
  }
  return null;
};

/** Gives `isText`, whether a step of `file` only reads the file that it names by `spec`, itself or by the name that it gives that path. */
function textOver({ load, takesAt, sayingAt }) {
  const [files, paired] = [new WeakMap(), new WeakMap()];
  const pairsFor = (tokens) => held(paired, tokens, () => pairsOf(tokens));
  /** All tokens of a file, once for each, and what is asked of a name in it, by that. */
  const wholeOf = (state, file) => held(files, sayingAt(state, file).read, () => {
    const { read } = sayingAt(state, file);
    weigh(load, read.text.length);
    return { all: tokensIn(read, 0, read.text.length), asked: new Map() };
  });
  /** Whether a name is what the file takes it for wherever that says it: said once to take it, `taken` times, and all else calls it or a field of it. */
  const isOne = (state, file, name, taken) => {
    const { all, asked } = wholeOf(state, file);
    return held(asked, `one ${name}`, () => all.filter((token, at) => token === name && !(all[at + 1] === '(' && all[at - 1] !== 'function') && !DOT.test(all[at + 1] || '')).length === taken);
  };
  /** Whether a call by the names `path` is one of those that `own` tells, which the file takes `from` node. */
  const isNodes = (state, file, path, from, own) => {
    const taken = (path && takesAt(state, file).get(path[0])) || [];
    return taken.length === 1 && from.test(taken[0].spec) && own.test(path.length > 1 ? path.at(-1) : taken[0].own) && isOne(state, file, path[0], 1);
  };
  const isPath = (state, file, path) => (path?.length === 1 && path[0] === 'URL' && !takesAt(state, file).has('URL') ? isOne(state, file, 'URL', 0) : isNodes(state, file, path, PATHS, WRITES));
  /**
   * What the path at `at` of `tokens` is handed to, past the calls that only write it another way: whether one that reads it is, `isRead`, or else where the
   * whole of that path is, `from` and `to`.
   */
  const handedAt = (state, file, tokens, at) => {
    const pairs = pairsFor(tokens);
    let [from, to] = [at, at];
    for (let open = at - 1; open >= 0; open -= 1) {
      if (/^[)\]}]$/.test(tokens[open])) open = pairs.get(open) ?? open;
      else if (/^[([{]$/.test(tokens[open])) {
        const path = calledAt(tokens, open);
        if (!pairs.has(open) || !isPath(state, file, path)) return { isRead: pairs.has(open) && isNodes(state, file, path, DISK, READS) };
        [from, to] = [open - path.length * 2 + 1, pairs.get(open)];
        if (tokens[from - 1] === 'new') from -= 1;
      }
    }
    return { isRead: false, from, to };
  };
  /** The places in `tokens` of what `is` the path, each handed on by itself, or null where a text or a template holds it as well. */
  const placesOf = (tokens, is, holds) => (tokens.some((token) => !is(token) && holds(token)) ? null : tokens.flatMap((token, at) => (is(token) ? [at] : [])));
  /** Whether all that a file says of the name of a path reads that. */
  const isNameRead = (state, file, name) => {
    const { all, asked } = wholeOf(state, file);
    return held(asked, `read ${name}`, () => {
      const word = new RegExp(`(?<![\\w$])${name.replace(/\$/g, '\\$')}(?![\\w$])`);
      const places = placesOf(all, (token) => token === name, (token) => token[0] === '`' && word.test(token)) ?? [];
      return places.filter((at) => all[at - 1] === 'const').length === 1 && places.every((at) => all[at - 1] === 'const' || handedAt(state, file, all, at).isRead);
    });
  };
  const isText = (state, file, { said, gives = [] }, spec) => {
    const places = placesOf(said, (token) => token === `'${spec}'`, (token) => token.includes(spec)) ?? [];
    const ways = places.map((at) => handedAt(state, file, said, at));
    if (ways.length === 0) return false;
    if (ways.every(({ isRead }) => isRead)) return true;
    // `const FILE = new URL('./cart.test.js', import.meta.url)`, and nothing beside it.
    const [{ from, to }] = ways;
    return ways.length === 1 && from === 0 && /^(?:\. (?:href|pathname))?$/.test(said.slice(to + 1).join(' ')) && gives.length === 2 && gives[0] === 'const' && isNameRead(state, file, gives[1]);
  };
  return { isText };
}

module.exports = { textOver };
