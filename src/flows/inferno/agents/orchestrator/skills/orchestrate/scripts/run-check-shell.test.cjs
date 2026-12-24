'use strict';

// The words of a shell line as bash hands them to each command (run-check-shell.cjs). A misread line
// refuses a plan that is right, so a line or a word the reader cannot know is said to be unknown.

const assert = require('node:assert/strict');
const test = require('node:test');

const { commandsOf } = require('./run-check-shell.cjs');

/** The commands of `line`, a word that is not sure behind a `~` and one the shell may expand behind a `*`. */
const read = (line) => {
  const commands = commandsOf(line);
  return commands && commands.map((words) => words.map((word) => `${word.sure ? '' : '~'}${word.glob ? '*' : ''}${word.text}`));
};
const reads = (cases) => cases.forEach(([line, ...commands]) => assert.deepEqual(read(line), commands, line));

test('quotes and escapes go from a word, and what they hold is part of it', () => {
  reads([
    ["grep -nE 'a|b && c' src", ['grep', '-nE', 'a|b && c', 'src']],
    ['grep "a \\"b\\" \\$c \\`d\\` \\n" x\\ y', ['grep', 'a "b" $c `d` \\n', 'x y']],
    ["grep 'it'\\''s' \"\" a\"b\"'c'", ['grep', "it's", '', 'abc']],
    ['grep "Old$" Old$ -- "$|x"', ['grep', 'Old$', 'Old$', '--', '$|x']],
    ['grep a\\\nb "a\\\nb" "a\nb" "\\\\\n"', ['grep', 'ab', 'ab', 'a\nb', '\\\n']],
  ]);
});

test('each operator ends a command, and a redirection and a comment are no words', () => {
  reads([
    ['a b && c | d || e; f & g |& h\ni', ['a', 'b'], ['c'], ['d'], ['e'], ['f'], ['g'], ['h'], ['i']],
    ['a>x b 2>/dev/null c >>x 2>&1 <in &>all &>> all', ['a', 'b', 'c']],
    ['a 2 >x b2>x <<<word c', ['a', '2', 'b2', 'c']],
    ['a "2">x', ['a', '2']],
    ['a 2&>x b', ['a', '2', 'b']],
    ['a 2>&1 b <&3 c >|x d', ['a', 'b', 'c', 'd']],
    ['a b#c # d; e\nf', ['a', 'b#c'], ['f']],
  ]);
});

test('what stands in front of a command is no word of it, but a variable that turns git elsewhere', () => {
  reads([
    ['! a b', ['a', 'b']],
    ['if ! a; then b; else c; fi', ['a'], ['b'], ['c'], ['fi']],
    ['while a; do { time b; }; done', ['a'], ['b'], ['}'], ['done']],
    ['CI=1 X="$Y" npm run lint', ['npm', 'run', 'lint']],
    ['X=1'],
    ['GIT_DIR=../x git grep a', ['GIT_DIR=../x', 'git', 'grep', 'a']],
    ["'!' a", ['!', 'a']],
    ['a X=1 ! if', ['a', 'X=1', '!', 'if']],
  ]);
});

test('a command inside a substitution, backticks or a subshell is one of the line, and its word is not known', () => {
  reads([
    ['test $(git grep a | wc -l) -eq 0', ['git', 'grep', 'a'], ['wc', '-l'], ['test', '~', '-eq', '0']],
    ['test "x$(a "b c")" = `d \\`e\\``', ['a', 'b c'], ['e'], ['d', '~'], ['test', '~x', '=', '~']],
    ['(cd a && ! (b)) >x; c', ['cd', 'a'], ['b'], ['c']],
  ]);
});

test('a word with a variable, a brace or a tilde the shell expands is not sure, and one with a bare wildcard may be files', () => {
  reads([
    ['a $x "$x" ${x} "a${x:-b}c" $1 $? $$', ['a', '~', '~', '~', '~ac', '~', '~', '~']],
    ["a {b,c} src/{b,c}.ts '{b,c}' ~/x a~ '~'", ['a', '~{b,c}', '~src/{b,c}.ts', '{b,c}', '~~/x', 'a~', '~']],
    ["a src/*.ts b? [ab]c 'src/*.ts' \\*", ['a', '*src/*.ts', '*b?', '*[ab]c', 'src/*.ts', '*']],
  ]);
  assert.deepEqual(commandsOf("a '~' \\* '*'").flat().map((word) => [word.sure, word.glob]), [[true, false], [true, false], [true, false], [true, false]]);
});

test('a line with a construct the reader does not read, or that bash cannot read, is null', () => {
  for (const line of [
    'cat <<EOF\ngit grep a\nEOF', 'diff <(a) <(b)', 'case x in a) b;; esac', 'f() { a; }', 'x=(a b)', 'test $((1 + 1)) -eq 2', '((x))', "a $'b'", 'a $"b"',
    'a "${x:-"$(b)"}"', "a 'b", 'a "b', 'a `b', 'a $(b', '(a', 'a)', 'a b(c)', 'a (b)', '[[ (a) ]]',
  ]) assert.equal(commandsOf(line), null, line);
});
