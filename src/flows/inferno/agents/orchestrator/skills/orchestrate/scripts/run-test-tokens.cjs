'use strict';

/**
 * The statements of JS or TS code that is read as run-test-calls.cjs does, and what each says in tokens (run-test-steps.cjs).
 *
 * Node builtins only: the scripts run inside projects with no node_modules.
 */

const TOKEN = /(['"`])\s*\1|\/\s+\/|[\w$]+|=>|[=!]==?|&&|\|\||\?\?|\?\.|[<>]=|\S/g;
const NAME = /^[A-Za-z_$][\w$]*$/;
/** A word of the language, which names nothing. */
const WORD = /^(?:const|let|var|function|async|await|return|if|else|for|while|do|switch|case|default|break|continue|new|typeof|instanceof|in|of|void|delete|throw|try|catch|finally|class|extends|this|super|null|undefined|true|false|as|satisfies|type|interface|import|from|export|yield|static)$/;
/** What looks at a value and does nothing: with what is called on it, it is no word of a step. */
const LOOKS = /^(?:expect|assert|should|expectTypeOf|assertType)$/;
/** What only waits for the function it is given, or for the call before it. */
const WAITS = /^(?:act|waitFor|then)$/;
/** What a line begins with that goes on, and what one ends with. */
const GOES_ON = /^(?:[.,)\]}?:&|=+\-*/%<>([`]|(?:else|catch|finally|while|instanceof|in|of|as|satisfies)(?![\w$]))/;
const OPEN_END = /(?:[([{,.=:?&|+\-*/%<>!~^]|(?<![\w$.])(?:else|try|catch|finally|do|await|new|typeof|void|delete|const|let|var|function|export|default|import|from|extends|instanceof|in|of))$/;
const HEAD = /(?<![\w$.])(?:if|catch|for|for\s+await|while|with)\s*$/;
const SPACE = /\s*/y;

/** Where what stands at `at` or behind it begins. */
function nextAt(text, at) {
  SPACE.lastIndex = at;
  SPACE.exec(text);
  return SPACE.lastIndex;
}

/** Whether the brace at `at` opens a block of statements, and no object, class or type. */
function isBlock(text, at) {
  let last = at - 1;
  while (last >= 0 && /\s/.test(text[last])) last -= 1;
  const lead = text.slice(Math.max(0, last - 120), last + 1);
  return last < 0 || /(?:=>|[);{}]|(?<![\w$.])(?:else|try|catch|finally|do))$/.test(lead) || /\)\s*:\s*[\w$][\w$<>[\]|&,.\s'"]*$/.test(lead);
}

/** The statements of `[from, to]` of a file, each as [from, to] without the spaces and semicolons around it. */
function statementsIn({ text, close, open }, from, to) {
  const found = [];
  let [start, last] = [-1, -1];
  const end = () => {
    if (start >= 0) found.push([start, last]);
    start = -1;
  };
  /** Whether the statement that says something up to `last` ends with the line that ends at `at`. */
  const lineEnds = (at) => {
    // `return` at the end of a line hands nothing back.
    if (/(?<![\w$.])(?:return|break|continue)$/.test(text.slice(Math.max(0, last - 12), last))) return true;
    const next = nextAt(text, at);
    if (GOES_ON.test(text.slice(next, next + 12)) || OPEN_END.test(text.slice(Math.max(0, last - 12), last))) return false;
    const head = text[last - 1] === ')' ? open.get(last - 1) : undefined;
    return head === undefined || !HEAD.test(text.slice(Math.max(0, head - 20), head));
  };
  for (let at = from; at < to; at += 1) {
    const sign = text[at];
    if (sign === ';') end();
    else if (/\s/.test(sign)) {
      if (sign === '\n' && start >= 0 && lineEnds(at)) end();
    } else {
      if (start < 0) start = at;
      const block = sign === '{' && isBlock(text, at);
      if (close.has(at)) at = close.get(at);
      last = at + 1;
      if (block && !GOES_ON.test(text.slice(nextAt(text, last), nextAt(text, last) + 12))) end();
    }
  }
  end();
  return found;
}

/** The tokens of `[from, to]` of a file: each literal in one kind of quotes, a template with a hole in it in its own, and no last comma. */
function tokensIn({ raw, text }, from, to) {
  const found = [];
  for (const { 0: held, 1: quote, index } of text.slice(from, to).matchAll(TOKEN)) {
    const said = quote || (held[0] === '/' && held.length > 1) ? raw.slice(from + index, from + index + held.length) : held;
    if (/^[)\]}]$/.test(held) && found[found.length - 1] === ',') found.pop();
    found.push(!quote ? said : quote === '`' && said.includes('${') ? said : `'${said.slice(1, -1).replace(/\\(['"`])/g, '$1')}'`);
  }
  return found;
}

/** The other half of each bracket among `tokens`, by its place. */
function pairsOf(tokens) {
  const [pairs, open] = [new Map(), []];
  tokens.forEach((token, at) => {
    if (/^[([{]$/.test(token)) open.push(at);
    else if (/^[)\]}]$/.test(token) && open.length > 0) {
      pairs.set(at, open[open.length - 1]);
      pairs.set(open.pop(), at);
    }
  });
  return pairs;
}

/** Where the types behind the name at `at` end, `<Card>`, or `at` where none show. */
function typesTo(tokens, at) {
  let depth = 0;
  for (let to = at; to < tokens.length; to += 1) {
    if (tokens[to] === '<') depth += 1;
    else if (tokens[to] === '>') depth -= 1;
    if (depth === 0) return to + (to > at || tokens[at] === '<' ? 1 : 0);
  }
  return at;
}

/** Where the arguments of the call by the name at `at` open, a literal behind it as well, or undefined where it is no call. */
function argsAt(tokens, at) {
  let next = at + 1;
  if (/^(?:!|\?\.)$/.test(tokens[next]) && /^[(<]$/.test(tokens[next + 1] || '')) next += 1;
  if (tokens[next] === '<') next = typesTo(tokens, next);
  return tokens[next] === '(' || /^['`]/.test(tokens[next] || '') ? next : undefined;
}

/** What the call by the name at `at`, whose arguments end at `end`, says from the first name of its chain, or null where that does not show. */
function chainOf(tokens, pairs, at, end) {
  let from = at;
  while (tokens[from - 1] === '.' || tokens[from - 1] === '?.') {
    from -= 2;
    if (tokens[from] === '!') from -= 1;
    while (/^[)\]]$/.test(tokens[from])) from = pairs.get(from) - (/^[\w$)\]]+$/.test(tokens[pairs.get(from) - 1] || '') ? 1 : 0);
    if (!NAME.test(tokens[from] || '')) return null;
  }
  return tokens.slice(from, end + 1).join(' ');
}

/** The names among `tokens` that only look at a value, or wait for one, by their place. */
function looksIn(tokens, pairs) {
  const found = new Set();
  tokens.forEach((token, at) => {
    if (WAITS.test(token)) found.add(at);
    if (!LOOKS.test(token)) return;
    found.add(at);
    for (let next = at + 1; next < tokens.length;) {
      if (tokens[next] === '<' && typesTo(tokens, next) > next) next = typesTo(tokens, next);
      else if (tokens[next] === '(') next = pairs.get(next) + 1;
      else if (/^\??\.$/.test(tokens[next]) && NAME.test(tokens[next + 1] || '')) {
        found.add(next + 1);
        next += 2;
      } else break;
    }
  });
  return found;
}

/** Whether the call by a name whose arguments open at `open` is no call but a function of that name: `dutch(land: number): Promise<void> {`. */
function isMade(tokens, pairs, at, open) {
  const end = tokens[open] === '(' ? pairs.get(open) : undefined;
  if (end === undefined) return false;
  let next = end + 1;
  if (tokens[next] === ':') do next += 1; while (/^(?:[\w$]+|[<>[\]|&,.]|'.*')$/.test(tokens[next] || ''));
  return tokens[next] === '{' && next !== end + 2;
}

/** What stands in the holes of a template, `${...}`. */
function holesIn(template) {
  let [said, depth] = ['', 0];
  for (let at = 1; at < template.length; at += 1) {
    if (depth === 0 && template[at] === '\\') {
      at += 1;
    } else if (depth === 0 && template.startsWith('${', at)) {
      [said, depth, at] = [`${said} `, 1, at + 1];
    } else if (depth > 0) {
      depth += { '{': 1, '}': -1 }[template[at]] || 0;
      said += template[at];
    }
  }
  return said;
}

/**
 * What `tokens` say: `calls`, each with its `name`, where it stands, `at`, and `text`, its whole chain up to its last bracket or null, `names`, all other
 * words, and `tokens`, the words, numbers and literals, all without what only looks at a value.
 */
function saidIn(tokens) {
  const pairs = pairsOf(tokens);
  const looks = looksIn(tokens, pairs);
  const said = { calls: [], names: new Set(), tokens: new Set() };
  tokens.forEach((token, at) => {
    if (/^['`]/.test(token) || /^\d/.test(token)) said.tokens.add(token);
    if (token[0] === '`') {
      const holes = holesIn(token);
      const called = wordsIn(holes).filter((name) => new RegExp(`(?<![\\w$])${name.replace(/\$/g, '\\$')}\\s*(?:\\?\\.\\s*)?[(\`]`).test(holes));
      for (const name of wordsIn(holes)) if (called.includes(name)) said.calls.push({ name, text: null, at }); else if (!WORD.test(name)) said.names.add(name);
    }
    // `desk['pays'](one)`
    if (token === '(' && /^[)\]]$/.test(tokens[at - 1])) for (const name of tokens.slice(pairs.get(at - 1), at).flatMap(wordsIn)) said.calls.push({ name, text: null, at });
    if (/^'[A-Za-z_$][\w$]*'$/.test(token)) said.names.add(token.slice(1, -1));
    if (!NAME.test(token) || WORD.test(token) || looks.has(at)) return;
    const open = argsAt(tokens, at);
    if (open !== undefined && isMade(tokens, pairs, at, open)) return;
    said.tokens.add(token);
    if (open === undefined) said.names.add(token);
    else said.calls.push({ name: token, at, text: tokens[open] !== '(' ? null : chainOf(tokens, pairs, at, pairs.get(open)) });
  });
  return said;
}

/** The names in a text, whatever they stand in. */
const wordsIn = (text) => [...new Set(text.match(/(?<![\w$])(?:[A-Za-z_]|\$(?=\w))[\w$]*/g))];
/** What `tokens` say but in a text or a pattern: of a template, what stands in its holes. */
const codeOf = (tokens) => tokens.map((token) => (/^['/]./.test(token) ? "''" : token[0] === '`' ? holesIn(token) : token)).join(' ');
/** The names in a text of tokens that a file or a test may give something: that of no field, `desk.on`, but of `this`. */
const namesIn = (code) => wordsIn(code.replace(/(?<![\w$])this \. /g, '').replace(/(?<!\. ?)\. ?[A-Za-z_$][\w$]*/g, ' '));

module.exports = { LOOKS, WAITS, chainOf, codeOf, isBlock, looksIn, NAME, namesIn, nextAt, pairsOf, saidIn, statementsIn, tokensIn, WORD, wordsIn };
