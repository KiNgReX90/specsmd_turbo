# Handoff: a skip that mutes a test which ran passes `verify-item` as a rewording of one the base had

Row 0er, on the build of 0ek (`5acd542e`). Found by a cold review of `12ef5060..c5b8a649` on 2026-12-26, before any host took it. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts`.

**No host installs 0ek as it stands.** On the first host the round that lands now stops at `12ef5060`, which does not hold it.

## What is wrong

`rewordsIn` (`S/run-test-changes.cjs:197`) decides by words: an added skip counts as reworded when some line of its hunk was a skip whose title is free. Which test runs does not follow from that, so a skip can go to a test that ran, and the item passes with an empty `switched_off`.

1. **Two tests of one title.** The skip moves from the one in `phone` to the one in `desk`, and both groups get a new group around them, so all of it is one hunk (`:248`).
2. **A line that is no mute on the base.** `mutes` (`:211`) is true for `{ todo: 'flaky' }`, `test.todo('x', fn)`, `{ skip: '' }`, `(true ? test : test.skip)('x', fn)`, `{ meta: { skip: 'x' } }` and `{ skip: noTill, todo: 'x' }`. Node runs the body of each of them.
3. **A live test renamed and skipped in the place of a skipped one** is not seen when a new live test stands in its old place, when another live test still has its old title, when it came from another file, or when it was a row of a table (`:237`, `:249`).
4. **Calls the reader does not know as tests** stand in the hunk and nothing is said: `smokeTest(`, `specify(`, `test?.(`, `test['serial'](`, `describe.shuffle(` (`:57`).
5. The reviewer is told how to weigh a `guard` line and nothing about an `already off` line (`agents/reviewer/agent.md:23`, `commands/inferno-reviewer.md:25`), so no reader catches what the script lets through.

## Evidence

Three toy repositories, each through `start`, a commit and `verify-item a`, with `node --test` run before and after. Alpha, node 24.14.1, git 2.43.0, 2026-12-26 between 00:03Z and 00:10Z, run twice, by the reviewer and by the author of this file.

| Case | Ran on the base | Runs after | `12ef5060` | `c5b8a649` |
| --- | --- | --- | --- | --- |
| one title in two groups, wrapped in a third | `desk` | `phone` | exit 2, `switched off` | exit 0, `already off` |
| `{ todo: 'flaky' }` made `{ skip: 'flaky' }` | `pays` | nothing | exit 2, `switched off` | exit 0, `already off` |
| a live test renamed and skipped in the place of a skipped one | `pays` | nothing | exit 2, `switched off` | exit 0, `already off` |

The eight rows below, put into `run-test-changes-reworded.test.cjs`, are all red at `c5b8a649`.

## How to fix

A test is its code, and its title a name for it. So decide by the code of the whole call and not by the words of its line.

1. A hunk rewords only when it takes out calls of tests alone and puts in as many. A line outside those calls may hold a test under another name, so nothing is told of that hunk.
2. The call at the same place among them has the same code: all of it but the words of its title and the reason for its skip. An empty reason is code, since it runs.
3. No call that ran on the base had that body, and no text of the base holds the new title.
4. Anything else stays `switched off`, as before 0ek. An `only` is never a rewording.
5. The reviewer text gets a line for `already off`: only the title or the reason changed, so judge whether the new words still name the same test.

Tried on a scratch copy, with the diff below. `run-test-changes.test.cjs` and `run-test-changes-reworded.test.cjs`: every row that must be red is red, the eight below too. Thirteen expectations of the two files no longer hold, and in each of them the new answer is the stricter one: a skipped test renamed together with an edit of its body, a skip made a todo, one line that becomes two or three that become two, a hunk joined by `diff.interHunkContext`, and a renamed test in a hunk with a live one that moved. Give those rows the red answer, or leave them out. The host's own case, a long title of a test that is run by hand, passes: its title reworded, its reason reworded, and both put over several lines. The rest of the suite did not run with it.

The diff reads the calls of each text again for every reworded call. Hold them per text before a file with hundreds of such tests meets it.

The rows that pin it, for the table in `run-test-changes-reworded.test.cjs`:

```js
  // A test that ran on the base, muted under the words of one that did not.
  ['one title in two groups, both wrapped in a third, the skip put on the other', ["describe('phone', () => {", "  it.skip('sells', ring);", '});', "describe('desk', () => {", "  it('sells', pay);", '});'],
    ["describe('till', () => {", "  describe('phone', () => {", "    it('sells', ring);", '  });', "  describe('desk', () => {", "    it.skip('sells', pay);", '  });', '});'], [6], []],
  ['a live test renamed and skipped in the place of a skipped one, a new live one in its own', ["test.skip('sells', ring);", ...FAR, "test('pays', pay);"],
    ["test.skip('pays by card', pay);", ...FAR, "test('returns', back);"], [1], []],
  ...["test('pays', { todo: 'flaky' }, pay);", "test.todo('pays', pay);", "test('pays', { skip: '' }, pay);", "(true ? test : test.skip)('pays', pay);",
    "test('pays', { meta: { skip: 'x' } }, pay);", "test('pays', { skip: noTill, todo: 'x' }, pay);"].map((row) =>
    [`${row} made a plain skip`, [row], ["test('pays', { skip: 'flaky' }, pay);"], [1], []]),
```

```diff
--- a/S/run-test-changes.cjs
+++ b/S/run-test-changes.cjs
@@ -46,24 +46,15 @@
 /** A call of a test, by its name or by a conditional callee. */
 const TEST = /(?<![\w$])(?:it|test|xit|fit|xtest)(?:\.(?:only|skip|fixme|fails?|concurrent|sequential|serial|todo))*(\.(?:each|for|skipIf|runIf))?\s*\(|\?\s*(?:it|test)(?:\.\w+)*\s*:\s*(?:it|test)(?:\.\w+)*\s*\)\s*\(/g;
 
-/** What a callee may carry after its first name and still call a test or a group. */
-const HOW = '(?:\\.(?:only|skip|fixme|fails?|concurrent|sequential|serial|parallel|todo|describe|each|for|skipIf|runIf))*';
-/** A type argument: `test<Till>(`. */
-const TYPED = '(?:<[^()]*>)?';
-/**
- * Every call that may be one of a test or a group: `named`, by its name, a subtest's `t.test` too, by any name that
- * starts like one, and by what a table, a condition or a wrapper gave. Which of the others are one, `isTest` tells.
- */
-const CALL = new RegExp(`(?<named>(?<![\\w$]|(?<!\\bt)\\.)[xf]?(?:it|test|describe|context|suite)${HOW}${TYPED}\\s*\\()|` +
-  `(?<![\\w$])[xf]?(?:it|test|describe|context|suite)\\w*${HOW}${TYPED}\\s*\\(|[)\`]\\s*\\(`, 'g');
-/** A callee that says how its test runs. */
-const MARKED = /\.|^[xf](?:it|test|describe|context|suite)\s*\(/;
+/** A call of a test or a group by its name, whatever stands behind that name. */
+const NAMED = /(?<![\w$.])[xf]?(?:it|test|describe|context|suite)(?:\.\w+)*\s*\(/g;
+/** The reason a test's options give for its skip or its todo, up to the quote it ends on. */
+const REASON = /^(\s*\{[^{}]*?\b(?:skip|todo)\s*:)\s*(['"`])\s*\2/;
+/** A call that mutes every other test, by its name or by its options. */
+const ONLY = /^\w+(?:\.\w+)*\.only\b|^f(?:it|describe)\b|\bonly:/;
 const WORDS = /^\s*(['"`])\s*\1\s*$/;
-const PLAIN = /^\s*(?:(['"`])\s*\1|-?[\d._]+|true|false|null|undefined)\s*$/;
-/** The next call on what a call gave, up to its bracket: `testCase('pays')(...)`, `testCase('pays').run(...)`. */
-const CALLED = /^\s*(?:(?:\?\.|[.!])\s*[\w$]*\s*)*\(/;
-/** A marker under which the test itself runs, or may: a skip in its body can stand behind a return. */
-const RUNS = /\bonly\b|\.fails\b|\bf(?:it|describe)\b|\bt\.(?:skip|todo|fixme)\b/;
+/** A function with an empty body, squeezed. */
+const NOTHING = /^(?:async)?(?:function\w*)?(?:\([\w,]*\)|\w+)(?:=>)?\{\}$/;
 
 /** A test file's text: its lines, all of them as one text, that text blanked line by line, and where each line starts in both. */
 function view(content) {
@@ -157,96 +148,88 @@
   return sorted;
 }
 
-/** Whether a call on what the call closing at `end` gave holds more than plain values, so a body may stand there. */
-function calledOn(text, end) {
-  for (let at = end + 1, next = CALLED.exec(text.slice(at)); next; next = CALLED.exec(text.slice(at))) {
-    const call = bracket(text, at + next[0].length - 1);
-    if (call.parts.some((part) => !PLAIN.test(text.slice(...part)))) return true;
-    at = call.end + 1;
-  }
-  return false;
-}
+const squeezed = (text) => text.replace(/\s+/g, '');
 
 /**
- * Whether a call that CALL finds may run a test: `parts`, its arguments in `text`, and `end`, where it closes. A test
- * has its body behind its title, as an argument, by name too, or in a call on what this one gave. So a literal with
- * nothing but plain values behind it names none, as in `testUser('jane')` or `it('later')`, unless its callee marks a
- * test, as `test.todo('later')` does. A test called by its own name may take its title from anywhere.
+ * The calls of tests and groups in a test file's text `content`, in order, each as its code and its words apart: `code`,
+ * the call with the words of its title and of the reason for its skip left out, `body`, its last argument, `title`, null
+ * when that is no whole literal, `marks`, the lines its name and its reason stand on, `alone`, whether nothing else
+ * stands on those, `off`, whether it is a plain skip, and `own`, the text of its first line. An empty title or reason
+ * stays in the code, since `{ skip: '' }` runs. Null when the text does not read as code.
  */
-function isTest(text, { callee, named: own, parts, end }) {
-  if (parts.length === 0) return false;
-  const all = parts.map((part) => text.slice(...part));
-  const title = all.findIndex((part) => WORDS.test(part));
-  if (title !== -1 && (all.slice(title + 1).some((part) => !PLAIN.test(part)) || calledOn(text, end))) return true;
-  if (MARKED.test(callee) || all.slice(1).some((part) => /=>|\bfunction\b/.test(part))) return true;
-  return !PLAIN.test(all[0]) && (own || /^\s*['"`]/.test(all[0]));
-}
-
-/**
- * A test file's text `content`, read as `file`: `words`, how often its code holds each literal, and `calls`, those of
- * tests and groups, in order: `line`, 1-based, and `own`, its text, `title`, null when that is no whole literal,
- * `mutes`, whether the line switches off that one test by a literal, and `holds`, null for a test that holds no other,
- * else all that stands after its title, spaces and the reason of its skip left out. Null when it does not read as code.
- */
-function callsOf(content, file) {
+function callsOf(content) {
   const { lines, starts, raw } = view(content);
-  const code = codeOf(raw);
-  if (code === null) return null;
-  const { text, words } = code;
-  let line = 1;
-  const found = [...text.matchAll(CALL)].map((match) => {
-    while (starts[line] <= match.index) line += 1;
-    const open = match.index + match[0].length - 1;
-    return { line, open, callee: match[0], named: Boolean(match.groups.named), ...bracket(text, open) };
-  }).filter((call) => isTest(text, call));
-  const calls = found.map(({ line: at, callee, parts: [first], end }, index) => {
-    const literal = WORDS.test(text.slice(...first)) ? unquoted(raw.slice(...first).trim()) : null;
-    const title = literal !== null && literal.includes('${') ? null : literal;
-    const alone = [found[index - 1], found[index + 1]].every((other) => !other || other.line !== at);
-    // A template that goes on over the line has one quote here, which is no literal to a reader of lines.
-    const said = text.slice(starts[at - 1], starts[at]);
-    const own = said.split('`').length % 2 === 0 ? said.replaceAll('`', ' ') : said;
-    const parent = /describe|context|suite/.test(callee) || (found[index + 1] && found[index + 1].open < end);
-    const holds = parent ? raw.slice(first[1], end).replace(/\s+/g, '').replace(/\b(skip|todo):(['"`])(?:[^\\]|\\.)*?\2/, '$1') : null;
-    return { line: at, own: lines[at - 1].trim(), title, mutes: alone && title !== null && isSwitchOff(own, file) && !isGuard(own, file) && !RUNS.test(own), holds };
+  const read = codeOf(raw);
+  if (read === null) return null;
+  const { text } = read;
+  const lineOf = (offset) => starts.findLastIndex((start) => start <= offset) + 1;
+  const words = ([from, to]) => {
+    const literal = raw.slice(from, to).trim();
+    return /^(['"`])[^]*\S[^]*\1$/.test(literal) && WORDS.test(text.slice(from, to)) && !literal.includes('${') ? unquoted(literal) : null;
+  };
+  return [...text.matchAll(NAMED)].map((match) => {
+    const start = match.index;
+    const { parts, end } = bracket(text, start + match[0].length - 1);
+    const title = parts.length > 0 ? words(parts[0]) : null;
+    const given = parts.length > 1 ? REASON.exec(text.slice(...parts[1])) : null;
+    const at = given ? [parts[1][0] + given[1].length, parts[1][0] + given[0].length] : null;
+    const reason = at ? words(at) : null;
+    const said = parts.map((part, index) => {
+      if (index === 0 && title !== null) return '';
+      return index === 1 && reason !== null ? raw.slice(part[0], at[0]) + raw.slice(at[1], part[1]) : raw.slice(...part);
+    });
+    const marks = [lineOf(start), ...(at ? [lineOf(at[0])] : [])];
+    const beside = text.slice(starts[marks[0] - 1], start) + text.slice(end + 1, starts[lineOf(end)] ?? text.length);
+    return {
+      title, marks, last: lineOf(end), code: squeezed([match[0], ...said].join(',')), body: parts.length > 0 ? squeezed(raw.slice(...parts[parts.length - 1])) : '',
+      alone: /^\s*(?:await\s+|return\s+)?[;,)\s]*$/.test(beside), own: lines[marks[0] - 1].trim(),
+      off: /^x|\.skip\s*\($/.test(match[0]) || (reason !== null && /\bskip\s*:$/.test(given[1])),
+    };
   });
-  return { words, calls };
 }
 
 /** Whether one of `texts`, bare of the escapes of their quotes, holds the literal `title`. */
 const stands = (texts, title) => texts.some((text) => ['\'', '"', '`'].some((quote) => text.includes(`${quote}${title}${quote}`)));
 
 /**
+ * Whether one of `texts` holds a call with the code `body` as its last argument that may run a test: any but a plain skip,
+ * and where that body is empty only one of a test's own name, since many a call takes an empty function.
+ */
+function ranIn(texts, body) {
+  return texts.some((content) => {
+    const calls = callsOf(content);
+    if (calls === null || calls.some((call) => !call.off && call.body === body)) return true;
+    if (NOTHING.test(body)) return false;
+    return squeezed(content).split(body).length - 1 > calls.filter((call) => call.off && call.body === body).length;
+  });
+}
+
+/**
  * The added lines of a test file that reword a line of the base, by their number, each with that line. `now` is the file
  * and `base` one state of the base of it, both as `callsOf` reads them, `patch` the diff between the two without context,
  * and `elsewhere` gives every text that state has of the test files the item changed.
  *
- * Each line of the base answers for one, first for the one that kept its title. That title must stand in the file as
- * often as it did, or another test of it went. A new title must stand in no text of `elsewhere`, and the hunk must take
- * out no test that ran: no line tells then which of the two was renamed. Nor does one where a test that ran went from
- * the file with none in its place, since git may pair the lines of two tests alike the other way round. A group, or a
- * test that holds others, must hold what it held.
+ * A test is its code, and its title a name for it. So a hunk that takes out calls alone, and puts in as many, rewords the
+ * one that stands at the same place among them with the same code: what runs is then what ran. It does not where a test that ran
+ * had that code too, or another one the new title: no line tells then which of the two went.
  */
 function rewordsIn(now, base, patch, elsewhere) {
   const found = new Map();
   if (now === null || base === null) return found;
-  const within = (from, count = 1) => ({ line }) => line >= Number(from) && line < Number(from) + Number(count);
-  const hunks = [...patch.matchAll(/^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/gm)]
-    .map(([, from, removed, to, added]) => ({ gone: base.calls.filter(within(from, removed)), came: now.calls.filter(within(to, added)) }));
-  const [then, since] = [base, now].map(({ calls }) => new Set(calls.map(({ title }) => title)));
-  const ranOnlyIn = (some, other) => some.filter(({ mutes, title }) => !mutes && (title === null || !other.has(title))).length;
-  const lost = hunks.some(({ gone, came }) => ranOnlyIn(gone, since) > ranOnlyIn(came, then));
-  const often = ({ words }, title) => words.get(title) || 0;
-  for (const { gone, came } of hunks) {
-    const was = gone.filter(({ mutes }) => mutes);
-    const renames = !lost && was.length === gone.length;
-    const pair = (call, fits) => {
-      const at = was.findIndex((one) => (call.holds === null || call.holds === one.holds) && fits(one));
-      if (at !== -1) found.set(call.line, was.splice(at, 1)[0].own);
-    };
-    const muted = came.filter(({ mutes }) => mutes);
-    for (const call of muted) if (often(now, call.title) >= often(base, call.title)) pair(call, ({ title }) => title === call.title);
-    for (const call of muted) if (renames && !found.has(call.line) && !stands(elsewhere(), call.title)) pair(call, () => true);
+  const within = (from, count = 1) => ({ marks }) => marks.some((line) => line >= Number(from) && line < Number(from) + Number(count));
+  // A line of the hunk outside those calls may hold a test under another name, so nothing is told of it.
+  const covered = (calls, from, count = 1) => Array.from({ length: Number(count) }, (_, index) => Number(from) + index)
+    .every((line) => calls.some((call) => call.marks[0] <= line && line <= call.last));
+  for (const [, from, removed, to, added] of patch.matchAll(/^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/gm)) {
+    const gone = base.filter(within(from, removed));
+    const came = now.filter(within(to, added));
+    if (gone.length !== came.length || !covered(gone, from, removed) || !covered(came, to, added)) continue;
+    came.forEach((call, index) => {
+      const was = gone[index];
+      if (call.code !== was.code || !call.alone || !was.alone || ONLY.test(call.code)) return;
+      if ((call.title !== was.title && stands(elsewhere(), call.title)) || ranIn(elsewhere(), was.body)) return;
+      for (const line of call.marks) found.set(line, was.own);
+    });
   }
   return found;
 }
@@ -259,14 +242,14 @@
 function reworded(git, diff, from, file, now, ranges, changed) {
   if (!switchOffMarkers(file).includes(SWITCH_OFF_BY_LANGUAGE.js[0])) return new Map();
   const folds = ranges.filter(({ held, tip }) => blobAt(git, held, file) !== blobAt(git, tip, file));
-  const read = callsOf(now, file);
+  const read = callsOf(now);
   const [first, ...since] = [from, ...folds.map(({ tip }) => tip)].map((state) => {
     let texts = null;
     const elsewhere = () => {
       texts ??= changed.map((path) => blobAt(git, state, path).replace(/\\(['"`])/g, '$1'));
       return texts;
     };
-    return rewordsIn(read, callsOf(blobAt(git, state, file), file), git([...diff, '-U0', '--inter-hunk-context=0', state, '--', literal(file)]), elsewhere);
+    return rewordsIn(read, callsOf(blobAt(git, state, file)), git([...diff, '-U0', '--inter-hunk-context=0', state, '--', literal(file)]), elsewhere);
   });
   return new Map([...first].filter(([line]) => since.every((lines) => lines.has(line))));
 }
```
