'use strict';

/** Cuts the text of a rule file into tokens. A number carries its unit; `#` starts a comment. */

/** An error in a rule file, with the place it is at. */
class RuleError extends Error {
  constructor(code, message, at = null) {
    super(at ? `${at.line}:${at.column} ${message}` : message);
    this.code = code;
  }
}

const TOKEN = /(?<space>[ \t\r]+|#[^\n]*)|(?<line>\n)|(?<number>\d+)(?<unit>[a-z]*)|(?<name>[a-z][a-z0-9_]*)|(?<symbol><=|>=|==|!=|[<>+\-(){};=])/y;

function tokenize(source) {
  const tokens = [];
  let line = 1;
  let start = 0;
  TOKEN.lastIndex = 0;
  while (TOKEN.lastIndex < source.length) {
    const from = TOKEN.lastIndex;
    const at = { line, column: from - start + 1 };
    const found = TOKEN.exec(source)?.groups;
    if (!found) throw new RuleError('SYNTAX', `${JSON.stringify(source[from])} has no meaning here`, at);
    if (found.line) {
      line += 1;
      start = TOKEN.lastIndex;
    } else if (found.number) {
      tokens.push({ kind: 'number', text: found.number + found.unit, value: Number(found.number), unit: found.unit, at });
    } else if (found.name) {
      tokens.push({ kind: 'name', text: found.name, at });
    } else if (found.symbol) {
      tokens.push({ kind: 'symbol', text: found.symbol, at });
    }
  }
  tokens.push({ kind: 'end', text: 'the end of the file', at: { line, column: source.length - start + 1 } });
  return tokens;
}

module.exports = { RuleError, tokenize };
