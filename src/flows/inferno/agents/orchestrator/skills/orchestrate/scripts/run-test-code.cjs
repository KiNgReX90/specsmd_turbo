'use strict';

/**
 * The code of a JS or TS test file, for a reader that counts its brackets and finds its calls (run-test-changes.cjs):
 * one scan over the whole text that knows strings, templates with what stands in their holes, regular expressions
 * and comments, so a bracket or a quote in one of them is none.
 *
 * A slash opens a regular expression only where no value stands before it to divide. Where the scan reads a text
 * wrong, or the text is no plain JS, as words between JSX tags are, a quote closes nowhere or the brackets do not
 * pair, and it gives nothing: the reader takes that as a file it cannot tell about.
 *
 * Node builtins only: the scripts run inside projects with no node_modules.
 */

const TOKEN = /(?<gap>\s+|\/\/[^\n]*|\/\*[\s\S]*?\*\/)|(?<string>'(?:[^'\\\n]|\\[\s\S])*'|"(?:[^"\\\n]|\\[\s\S])*")|[\w$]+|=>|\+\+|--|[\s\S]/y;
const REGEX = /\/(?:\[(?:[^\]\\\n]|\\.)*\]|[^/\\[\n]|\\.)+\//y;
/** A template's text up to its end or its next hole. */
const TEMPLATE = /(?:[^`\\$]|\\[\s\S]|\$(?!\{))*(?:`|\$\{)/y;
/** What stands before a slash that opens a regular expression. */
const NO_VALUE = /^(?:|[(,=:[!&|?{;+~^]|=>|return|typeof|case|in|of|delete|void|throw|new|do|else|await|yield|instanceof)$/;
const CONTROL = /^(?:if|while|for|with)$/;
const CLOSES = { ')': '(', ']': '[', '}': '{' };

const blank = (held) => held.replace(/[^\n]/g, ' ');
const unquoted = (text) => text.slice(1, -1).replace(/\\(['"`])/g, '$1');

/**
 * `raw` as `{ text, words }`, or null when it does not read as code to its end. `text` is as long as `raw`, its lines
 * where they were: what a string, a template or a regular expression holds is spaces between its quotes, and a comment
 * is spaces. `words` counts each literal of the code, a template with a hole in it left out.
 */
function codeOf(raw) {
  const out = [];
  const words = new Map();
  const open = [];
  let templates = 0;
  let before = '';
  let at = 0;
  const step = (pattern) => {
    pattern.lastIndex = at;
    const match = pattern.exec(raw);
    if (match) at = pattern.lastIndex;
    return match;
  };
  const count = (literal) => words.set(unquoted(literal), (words.get(unquoted(literal)) || 0) + 1);
  while (at < raw.length) {
    const from = at;
    const { 0: held, groups } = step(TOKEN);
    const top = open[open.length - 1];
    let kept = held;
    if (groups.gap) {
      out.push(blank(held));
      continue;
    }
    if (groups.string) {
      count(held);
      kept = held[0] + blank(held.slice(1, -1)) + held[0];
    } else if (held === '`' || (held === '}' && top && top.held === '${')) {
      const inner = templates > 0;
      if (held === '`') { open.push({ held }); templates += 1; } else open.pop();
      const part = step(TEMPLATE);
      if (!part) return null;
      const closed = part[0].endsWith('`');
      if (closed) { open.pop(); templates -= 1; } else open.push({ held: '${' });
      if (closed && held === '`') count(raw.slice(from, at));
      // The quotes of the outer template alone stand in the text.
      out.push(inner ? ' ' : held, blank(part[0].slice(0, -1)), closed && templates === 0 ? '`' : ' ');
      before = closed ? held : '(';
      continue;
    } else if (held === '/' && NO_VALUE.test(before)) {
      at = from;
      const regex = step(REGEX);
      if (!regex) return null;
      kept = `/${blank(regex[0].slice(1, -1))}/`;
    } else if (held === '\'' || held === '"') return null;
    else if ('([{'.includes(held)) open.push({ held, control: CONTROL.test(before) });
    else if (')]}'.includes(held)) {
      if (!top || top.held !== CLOSES[held]) return null;
      open.pop();
    }
    out.push(templates > 0 ? blank(kept) : kept);
    before = held === ')' && top.control ? ';' : held;
  }
  return open.length === 0 ? { text: out.join(''), words } : null;
}

module.exports = { codeOf, unquoted };
