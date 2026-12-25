'use strict';

/**
 * The simple commands of a shell line, each as the words bash hands it, read without running it.
 *
 * The rules of an item's own check rest on it (run-check-form.cjs), and a refusal built on a misread
 * line stops a plan that is right. So this reader says what it does not know. A word with a variable,
 * a substitution, or a brace or a tilde the shell expands is not `sure`, and one with a bare `*`, `?`
 * or `[` may stand for the files it matches (`glob`). A line with a construct it does not read, such
 * as a here-document, a `case`, a function or arithmetic, or one bash could not read either, is null.
 *
 * The commands inside a `$(...)`, backticks and a subshell are commands of the line. A string another
 * program runs, as in `bash -c '...'`, stays a word of that program. A redirection and a comment are
 * no words, and neither is what stands in front of a command: `!`, `if`, `then` and their like, and a
 * variable set for it, but one that turns git to another place.
 */

const BEFORE = new Set(['!', 'if', 'then', 'elif', 'else', 'while', 'until', 'do', '{', 'time']);
const ASSIGNED = /^(?!GIT_)[A-Za-z_]\w*\+?=/;
const REDIRECT = /&>|<<<|<<|<>|<&|>>|>&|>\||<|>/y;
const PARAMETER = /\{[^{}"'`$\\]*\}|[A-Za-z_]\w*|[\d?#@*!$-]/y;

/** What ends the reading of a line: it holds something this reader does not know. */
const UNREAD = Symbol('unread');

/** What the sticky `pattern` matches in `text` at `at`, or null. */
function matchAt(pattern, text, at) {
  pattern.lastIndex = at;
  const match = pattern.exec(text);
  return match && match[0];
}

/** The commands of `line`, each a list of `{ text, sure, glob, bare }`, those inside another before it; throws UNREAD. */
function read(line) {
  const commands = [];
  let at = 0;

  /** What stands behind a `$`, into `word`; one that opens nothing is itself, as at the end of a pattern. */
  function dollar(word, quoted) {
    const next = line[at + 1];
    if (next === '(') {
      if (line[at + 2] === '(') throw UNREAD;
      at += 2;
      list(')');
      word.sure = false;
      return;
    }
    const name = matchAt(PARAMETER, line, at + 1);
    if (name) word.sure = false;
    else if (next === '{' || (!quoted && (next === "'" || next === '"'))) throw UNREAD;
    else word.text += '$';
    at += 1 + (name ? name.length : 0);
  }

  function backticks(word) {
    const body = /`((?:\\[\s\S]|[^\\`])*)`/y;
    const whole = matchAt(body, line, at);
    if (whole === null) throw UNREAD;
    commands.push(...read(whole.slice(1, -1).replace(/\\([`\\$])/g, '$1')));
    word.sure = false;
    at += whole.length;
  }

  function doubleQuoted(word) {
    for (at += 1; line[at] !== '"';) {
      if (at >= line.length) throw UNREAD;
      if (line[at] === '$') dollar(word, true);
      else if (line[at] === '`') backticks(word);
      else {
        const escaped = line[at] === '\\' && /["\\$`\n]/.test(line[at + 1] || '');
        if (escaped) at += 1;
        if (!escaped || line[at] !== '\n') word.text += line[at];
        at += 1;
      }
    }
    at += 1;
  }

  /** The commands up to `end`, the `)` that closes them, or the end of the line. */
  function list(end) {
    let words = [];
    let word = null;
    let redirected = false; // the next word is the file of a redirection
    const part = () => (word = word || { text: '', sure: true, glob: false, bare: true });
    const closeWord = () => {
      if (word && !redirected) words.push(word);
      if (word) redirected = false;
      word = null;
    };
    const closeCommand = () => {
      closeWord();
      if (words.length > 0) commands.push(words);
      words = [];
    };
    while (at < line.length) {
      const char = line[at];
      const next = line[at + 1];
      const redirect = matchAt(REDIRECT, line, at);
      if (/[\n;]/.test(char) || (!redirect && /[&|]/.test(char))) {
        closeCommand();
        at += 1;
      } else if (/\s/.test(char)) {
        closeWord();
        at += 1;
      } else if (redirect) {
        if (redirect === '<<') throw UNREAD;
        if (redirect !== '&>' && word && word.bare && /^\d+$/.test(word.text)) word = null; // the descriptor, as in 2>
        closeWord();
        redirected = true;
        at += redirect.length;
      } else if (char === '(') {
        if (word || redirected || next === '(' || words.some((one) => !BEFORE.has(one.text))) throw UNREAD;
        words = [];
        at += 1;
        list(')');
      } else if (char === ')' && end === ')') {
        closeCommand();
        at += 1;
        return;
      } else if (char === ')') {
        throw UNREAD;
      } else if (char === '#' && !word) {
        while (at < line.length && line[at] !== '\n') at += 1;
      } else if (char === '\\') {
        if (next !== '\n') Object.assign(part(), { text: part().text + (next || '\\'), bare: false });
        at += 2;
      } else if (char === "'") {
        const close = line.indexOf("'", at + 1);
        if (close === -1) throw UNREAD;
        Object.assign(part(), { text: part().text + line.slice(at + 1, close), bare: false });
        at = close + 1;
      } else if (char === '"') {
        part().bare = false;
        doubleQuoted(part());
      } else if (char === '$') {
        dollar(part(), false);
      } else if (char === '`') {
        backticks(part());
      } else {
        const alone = !word && (next === undefined || /[\s;&|)]/.test(next));
        if ((char === '~' && !word) || (/[{}]/.test(char) && !alone)) part().sure = false;
        if (/[*?[]/.test(char)) part().glob = true;
        part().text += char;
        at += 1;
      }
    }
    if (end) throw UNREAD;
    closeCommand();
  }

  list(null);
  return commands;
}

/** The commands of a shell line without what stands in front of each, or null for a line this reader does not read. */
function commandsOf(line) {
  try {
    return read(line).map((words) => {
      const named = words.findIndex((word) => !word.bare || !BEFORE.has(word.text));
      const from = words.findIndex((word, at) => at >= named && !ASSIGNED.test(word.text));
      return named === -1 || from === -1 ? [] : words.slice(from);
    }).filter((words) => words.length > 0);
  } catch (error) {
    if (error !== UNREAD) throw error;
    return null;
  }
}

module.exports = { commandsOf };
