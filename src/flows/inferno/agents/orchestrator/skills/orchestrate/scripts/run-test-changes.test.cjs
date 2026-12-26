'use strict';

// What verify-item says of a line that switches a test off (run-test-changes.cjs), driven through
// run.cjs as the orchestrator does. A computed skip on a test the base did not hold is a guard: it is
// listed and printed, and fails nothing. A skip that is no guard fails the item, on a new test too, and a
// computed one fails it on a test the base held, unless the base held that test under the same condition.
// A line that rewords a literal skip of the base is listed beside the guards and fails nothing: what may
// not pass as one is in run-test-changes-reworded.test.cjs.
// How a line is told apart by itself: run-test-files.test.cjs.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { fixture } = require('./run-attribution-fixture.cjs');

const JS = 'web/cart.test.js';
const lines = (...rows) => `${rows.join('\n')}\n`;

/** Item `a`, owning `web/` and `src/`, with `held`, a file to its text, landed before its dispatch. */
function host(t, held = {}) {
  const f = fixture(t, { a: { editable: ['web/', 'src/'], check: 'node -e "0"' } });
  for (const [file, body] of Object.entries(held)) f.write(file, body);
  if (Object.keys(held).length > 0) f.land(...Object.keys(held));
  return f;
}

/** One builder's turn of item `a` that writes `files` and commits them, then verify-item. */
function built(f, files) {
  const dispatch = f.start('--item', 'a');
  for (const [file, body] of Object.entries(files)) f.write(file, body);
  f.accepted(dispatch, Object.keys(files));
  f.land(...Object.keys(files));
  return f.verify('a');
}

const at = (entries) => entries.map(({ file, line }) => `${file}:${line}`);

/** The item passes, and the lines it lists as guards are `guards`. */
function passes(result, guards = []) {
  assert.equal(result.code, 0, result.out);
  assert.deepEqual([at(result.data.tests_changed.guarded), result.data.tests_changed.switched_off], [guards, []]);
}

/** The item fails over the lines `off`, and lists `guards` beside them. */
function refused(result, off, guards = []) {
  assert.equal(result.code, 2, result.out);
  assert.deepEqual([at(result.data.tests_changed.switched_off), at(result.data.tests_changed.guarded)], [off, guards]);
}

const HELD = "test('held', async () => {});\n";
const GUARD = "test('new', { skip: await noDisplay('gl') }, async () => {});";

test('a computed skip on a new test is listed and printed as a guard, and fails nothing', (t) => {
  const f = host(t);
  passes(built(f, { [JS]: lines("test('plain', () => {});", GUARD) }), [`${JS}:2`]);
  const human = f.human('verify-item', 'a', '--tree', f.root);
  assert.equal(human.code, 0, human.out);
  assert.match(human.out, new RegExp(`^guard: ${JS}:2: test\\('new', \\{ skip: await noDisplay\\('gl'\\) \\}, async \\(\\) => \\{\\}\\);$`, 'm'));
  assert.doesNotMatch(human.out, /switched off/);
});

test('a new test in a file the base held is guarded as one in a new file is', (t) => {
  passes(built(host(t, { [JS]: HELD }), { [JS]: `${HELD}${GUARD}\n` }), [`${JS}:2`]);
});

test('the same skip on a test the base held fails the item, and leaves a guard on the line above it one', (t) => {
  refused(built(host(t, { [JS]: HELD }), { [JS]: lines(GUARD, GUARD.replace('new', 'held')) }), [`${JS}:2`], [`${JS}:1`]);
});

test('a literal skip fails the item on a new test too', (t) => {
  refused(built(host(t), { [JS]: lines("test('new', { skip: true }, async () => {});", GUARD.replace('new', 'newer')) }), [`${JS}:1`], [`${JS}:2`]);
});

for (const [what, line] of [
  ['Playwright\'s guard', "test.skip(!isLocale('nl'), 'Dutch is switched off');"],
  ['an if around t.skip', "if (!isLocale('nl')) return t.skip('Dutch is switched off');"],
]) {
  test(`${what} in a test's body belongs to the test around it: a guard on a new one, a switch-off on a held one`, (t) => {
    const body = (title) => [`test('${title}', async (t) => {`, `  ${line}`, '  await open();', '});'];
    const held = lines(...body('held')).replace(`  ${line}\n`, '');
    passes(built(host(t, { [JS]: held }), { [JS]: held + lines(...body('in Dutch')) }), [`${JS}:5`]);
    refused(built(host(t, { [JS]: held }), { [JS]: lines(...body('held'), ...body('in Dutch')) }), [`${JS}:2`], [`${JS}:6`]);
  });
}

for (const [how, line] of [
  ['a conditional callee', "(hasGl ? test : test.skip)('held', async () => {});"],
  ['a conditional callee, turned', "(isMobile ? test.skip : test)('held', async () => {});"],
  ['a conditional callee over a table', "(hasGl ? test : test.skip).each([1, 2])('held', async () => {});"],
  ['vitest\'s skipIf', "test.skipIf(isMobile)('held', async () => {});"],
  ['vitest\'s runIf', "test.runIf(hasGl)('held', async () => {});"],
]) {
  test(`${how} mutes a test the base held, and guards a new one`, (t) => {
    const f = host(t, { [JS]: HELD });
    refused(built(f, { [JS]: `${line}\n` }), [`${JS}:1`]);
    passes(built(f, { [JS]: `${HELD}${line.replace('held', 'new')}\n` }), [`${JS}:2`]);
  });
}

test('test.fixme and a literal conditional mute a held test', (t) => {
  refused(built(host(t, { [JS]: HELD }), { [JS]: "test.fixme('held', async () => {});\n" }), [`${JS}:1`]);
  refused(built(host(t, { [JS]: HELD }), { [JS]: "(false ? test : test.skip)('held', async () => {});\n" }), [`${JS}:1`]);
});

test('a title on a line of its own under a guard is read', (t) => {
  const over = (title) => lines("test.skipIf(isMobile || !hasGl)(", `  '${title}',`, '  async () => {', '    await open();', '  },', ');');
  refused(built(host(t, { [JS]: HELD }), { [JS]: over('held') }), [`${JS}:1`]);
  passes(built(host(t, { [JS]: HELD }), { [JS]: HELD + over('new') }), [`${JS}:2`]);
  passes(built(host(t, { [JS]: HELD }), { [JS]: HELD + lines('test.skipIf(', '  isMobile,', ")('new', async () => {});") }), [`${JS}:2`]);
  // The base's own title on a line of its own, under a guard of its own spelling now.
  const held = lines('test(', "  \"held, isn't it\",", '  async () => {},', ');');
  refused(built(host(t, { [JS]: held }), { [JS]: "test('held, isn\\'t it', { skip: isMobile }, async () => {});\n" }), [`${JS}:1`]);
});

for (const [how, rows, at] of [
  ['an option', ['test(', "  'held',", '  { skip: !till },', '  async () => {},', ');'], 3],
  ['an option among others', ['test(', "  'held',", '  {', '    timeout: 50,', '    skip: !till,', '  },', '  async () => {},', ');'], 5],
  ['its condition', ['test(', "  'held',", '  {', '    skip:', "      !till && 'no till here',", '  },', '  async () => {},', ');'], 4],
  ['a chained callee', ['test', '  .skipIf(!till)(', "    'held',", '    async () => {},', '  );'], 2],
  ['a conditional callee', ['(till', '  ? test', "  : test.skip)('held', async () => {});"], 3],
  ['a name that is its condition', ["test('held', { skip }, async () => {});"], 1],
]) {
  test(`${how} on a line below its call mutes a test the base held, guards a new one, and is held where the base had it`, (t) => {
    const f = host(t, { [JS]: HELD });
    const named = (title) => rows.map((row) => row.replace('held', title));
    refused(built(f, { [JS]: lines(...rows) }), [`${JS}:${at}`]);
    passes(built(f, { [JS]: HELD + lines(...named('new')) }), [`${JS}:${at + 1}`]);
    // Its own condition, on the line it had or on one, is no new mute.
    const own = host(t, { [JS]: lines(...rows) });
    passes(built(own, { [JS]: lines(...rows.map((row) => row.replace(/till\b|skip(?= \})/, '$& '))) }));
    if (at > 1 && /skip: /.test(rows.join(' '))) passes(built(own, { [JS]: lines(rows.map((row) => row.trim()).join(' ').replace(', )', ')')) }));
  });
}

test('a test skipped below its call keeps that in a file the item moves, and another one there is new', (t) => {
  const NEW = 'web/purse.test.js';
  const over = (title) => ['test(', `  '${title}',`, "  { skip: 'by hand' },", '  async () => {},', ');'];
  const rest = Array.from({ length: 8 }, (_, n) => `test('keeps card ${n}', () => {});`);
  const f = host(t, { [JS]: lines(...rest, ...over('sells')) });
  const move = (text) => {
    const dispatch = f.start('--item', 'a');
    if (fs.existsSync(path.join(f.root, JS))) f.git('mv', JS, NEW);
    f.write(NEW, text);
    f.accepted(dispatch, [JS, NEW]);
    return f.verify('a');
  };
  passes(move(lines(...rest, 'open();', ...over('sells'))));
  refused(move(lines(...rest, 'open();', ...over('sells'), ...over('returns'))), [`${NEW}:17`]);
});

test('a marker in a fixture\'s string fails nothing and is not listed', (t) => {
  passes(built(host(t, { [JS]: HELD }), { [JS]: `${HELD}const planted = "test.todo('later');";\n` }));
});

test('an edit of a held guard\'s line, or another spelling of its condition, is no new mute', (t) => {
  const held = "test('held', { skip: await noDisplay('gl') }, async () => {});\n";
  passes(built(host(t, { [JS]: held }), { [JS]: held.replace('});', '}); // edited') }));
  passes(built(host(t, { [JS]: held }), { [JS]: "test.skipIf(await noDisplay('gl'))('held', async () => {});\n" }));
  refused(built(host(t, { [JS]: held }), { [JS]: held.replace("'gl'", "'pixman'") }), [`${JS}:1`]);
  refused(built(host(t, { [JS]: held }), { [JS]: "test.runIf(await noDisplay('gl'))('held', async () => {});\n" }), [`${JS}:1`]);
  // Turned into a literal skip it mutes on every machine.
  refused(built(host(t, { [JS]: held }), { [JS]: held.replace("await noDisplay('gl')", 'true') }), [`${JS}:1`]);
});

test('a guard the base held on one of two tests of a title covers the other one not', (t) => {
  const group = (name, skip) => [`describe('${name}', () => {`, `  test('held', ${skip ? '{ skip: isMobile }, ' : ''}() => {});`, '});'];
  const [held, both] = [false, true].map((desk) => lines(...group('phone', true), ...group('desk', desk)));
  refused(built(host(t, { [JS]: held }), { [JS]: both }), [`${JS}:5`]);
  // Nor once a fold of the base changed the file elsewhere: that fold brought in no guard of its own.
  const f = host(t);
  const folds = (text) => { f.moveBase(JS, text); f.git('merge', '-q', '--no-edit', 'main'); };
  folds(held);
  passes(built(f, { 'src/a.js': 'one\n' }));
  folds(`${held}test('card', () => {});\n`);
  refused(built(f, { [JS]: `${both}test('card', () => {});\n` }), [`${JS}:5`]);
});

test('a guard outside any test covers the file, so it is one only in a file the base did not hold', (t) => {
  const guard = "test.skip(isMobile, 'draws too small');";
  const own = lines("test('one', () => {", '  open();', '});', guard);
  passes(built(host(t, { 'web/other.test.js': HELD }), { [JS]: own }), [`${JS}:4`]);
  refused(built(host(t, { [JS]: HELD }), { [JS]: `${HELD}${guard}\n` }), [`${JS}:2`]);
  // A test closed before it on its own line does not hold it.
  refused(built(host(t, { [JS]: HELD }), { [JS]: `${HELD}test('new', () => {}); ${guard}\n` }), [`${JS}:2`]);
  // The base's own whole-file guard, its reason reworded; in another group it covers other tests.
  const grouped = (name, reason) => [`describe('${name}', () => {`, `  test.skip(isMobile, '${reason}');`, `  test('${name} one', () => {});`, '});'];
  const base = lines(...grouped('phone', 'too small'), "describe('desk', () => {", "  test('desk one', () => {});", '});');
  passes(built(host(t, { [JS]: base }), { [JS]: base.replace('too small', 'draws too small') }));
  refused(built(host(t, { [JS]: base }), { [JS]: base.replace("describe('desk', () => {\n", "describe('desk', () => {\n  test.skip(isMobile, 'too small');\n") }), [`${JS}:6`]);
});

test('a guard on a new group mutes a held test the item puts in it, and guards a new one', (t) => {
  const group = (title) => lines("describe('phone', { skip: noPhone }, () => {", `  test('${title}', async () => {});`, '});');
  refused(built(host(t, { [JS]: HELD }), { [JS]: group('held') }), [`${JS}:1`]);
  passes(built(host(t, { [JS]: HELD }), { [JS]: HELD + group('new') }), [`${JS}:2`]);
});

test('a guard whose title is no literal may stand on any test, so it is one only in a new file', (t) => {
  const each = lines('for (const name of names) {', '  test(name, { skip: noGl }, () => {});', '}');
  passes(built(host(t), { [JS]: each }), [`${JS}:2`]);
  refused(built(host(t, { [JS]: HELD }), { [JS]: HELD + each }), [`${JS}:3`]);
});

test('a held test in a file the item moves is held there too, with its own guard', (t) => {
  const NEW = 'web/purse.test.js';
  const rest = Array.from({ length: 8 }, (_, n) => `test('keeps card ${n}', () => {});`);
  const base = lines(...rest, "test('held', { skip: noGl }, () => {});", "test('open', () => {});");
  const move = (text) => {
    const f = host(t, { [JS]: base });
    const dispatch = f.start('--item', 'a');
    f.git('mv', JS, NEW);
    f.write(NEW, text);
    f.accepted(dispatch, [JS, NEW]);
    return f.verify('a');
  };
  passes(move(base.replace("noGl }, () => {}", 'noGl }, () => { open(); }')));
  refused(move(base.replace("test('open', ", "test('open', { skip: noGl }, ")), [`${NEW}:10`]);
});

test('a test a fold of the base brought in is the base\'s: guarding it mutes it', (t) => {
  const f = host(t);
  f.moveBase(JS, HELD);
  passes(built(f, { 'src/a.js': 'one\n' }));
  f.git('merge', '-q', '--no-edit', 'main');
  refused(built(f, { [JS]: HELD.replace('async', '{ skip: noGl }, async') }), [`${JS}:1`]);
});

test('a guard a fold of the base brought in is held, so an edit of its line lists nothing', (t) => {
  const f = host(t);
  const guarded = HELD.replace('async', '{ skip: noGl }, async');
  f.moveBase(JS, guarded);
  passes(built(f, { 'src/a.js': 'one\n' }));
  f.git('merge', '-q', '--no-edit', 'main');
  passes(built(f, { [JS]: guarded.replace('});', '}); // edited') }));
});

const HAND = (title, reason = 'run by hand') => `test('${title}', { skip: '${reason}' }, () => {});`;
const LIVE = "test('pays', () => {});";

for (const [what, base, now, off, reworded] of [
  ['a skipped test renamed', [HAND('sells a card')], [HAND('sells a gift card')], [], [1]],
  ['its reason reworded', [HAND('sells a card')], [HAND('sells a card', 'needs a till')], [], [1]],
  ['a live test skipped', [LIVE], [HAND('pays')], [1], []],
  ['a live test renamed and skipped', [LIVE], [HAND('pays by card')], [1], []],
  ['a skipped test out, the live one beside it renamed and skipped', [HAND('sells a card'), LIVE], [HAND('pays by card')], [1], []],
  ['a skipped test out, the live one beside it skipped under its own title', [HAND('sells a card'), LIVE], [HAND('pays')], [1], []],
  ['a computed skip made a literal one', ["test('sells a card', { skip: noTill }, () => {});"], [HAND('sells a card')], [1], []],
  ['one skipped test becomes two', [HAND('sells a card')], [HAND('sells a gift card'), HAND('sells a wallet')], [1, 2], []],
  ['a skipped test under a long title renamed, its reason reworded, and put over several lines', [HAND('sells a card at the till of the shop on the corner', 'run by hand, since it needs a till')],
    ['test(', "  'sells a gift card at the till of the shop on the corner',", "  { skip: 'run by hand, since it needs a till with a drawer' },", '  () => {},', ');'], [], [3]],
  ['a new skipped test elsewhere', [HAND('sells a card'), LIVE], [HAND('sells a card'), LIVE, HAND('sells a wallet')], [3], []],
]) {
  test(`${what}: ${off.length > 0 ? 'the item fails' : 'the item passes, and its line is listed'}`, (t) => {
    const [reds, listed] = [off, reworded].map((at) => at.map((line) => `${JS}:${line}`));
    const result = built(host(t, { [JS]: lines(...base) }), { [JS]: lines(...now) });
    if (reds.length > 0) refused(result, reds, listed);
    else passes(result, listed);
  });
}

test('a reworded skip is printed as one the base had, with its words of then, and as no guard', (t) => {
  const f = host(t, { [JS]: lines(HAND('sells a card'), 'open();') });
  const { data } = built(f, { [JS]: lines(HAND('sells a gift card'), 'open();', GUARD) });
  assert.deepEqual(data.tests_changed.guarded, [
    { file: JS, line: 1, text: HAND('sells a gift card'), was: HAND('sells a card') },
    { file: JS, line: 3, text: GUARD },
  ]);
  const { out } = f.human('verify-item', 'a', '--tree', f.root);
  assert.ok(out.includes(`\nalready off: ${JS}:1: ${HAND('sells a gift card')}, before the item: ${HAND('sells a card')}\nguard: ${JS}:3: ${GUARD}\n`), out);
  assert.doesNotMatch(out, /switched off/);
});

test('twice as many reworded skips in a file cost at most twice the function calls', (t) => {
  const many = (count, words) => lines(...Array.from({ length: count }, (_, n) => [`test('${words} ${n}', { skip: 'by hand' }, async () => {`, `  await sell(${n});`, '});', `test('pays ${n}', () => pay(${n}));`]).flat());
  const [some, twice] = [100, 200].map((count) => {
    const f = host(t, { [JS]: many(count, 'sells a card') });
    const dispatch = f.start('--item', 'a');
    f.write(JS, many(count, 'sells a gift card'));
    f.accepted(dispatch, [JS]);
    const result = f.verifyCounted('a');
    assert.equal(result.data.tests_changed.guarded.length, count, result.out);
    return result.calls;
  });
  assert.ok(some > 0, 'verify-item left no call count');
  assert.ok(twice <= 2 * some, `verify-item made ${some} function calls over 100 reworded skips and ${twice} over 200`);
});

// A list of data among the tests, a table whose rows a test runs, and tests that skip in their body, each of `count` rows.
for (const [what, file, many] of [
  ['rows of a list with a todo each', 'test/todos.js', (count, done) => lines('module.exports = [', ...Array.from({ length: count }, (_, n) => `  { id: ${n}, todo: 'milk ${n}', done: ${done} },`), '];')],
  ['rows of a JSON list with a todo each', 'test/todos.json', (count, done) => lines(JSON.stringify(Array.from({ length: count }, (_, n) => ({ id: n, todo: `milk ${n}`, skip: true, done })), null, 1))],
  ['rows of a table with a skip each', JS, (count, done) => lines('for (const { title, skip, run } of [', ...Array.from({ length: count }, (_, n) => `  { title: 'pays ${n}', skip: ${n % 2 === 0}, run: () => pays(${n}, ${n % 2 === 0 ? done : 1}) },`), ']) test(title, { skip }, run);')],
  ['tests that skip in their body', JS, (count, done) => lines(...Array.from({ length: count }, (_, n) => `test('pays ${n}', (t) => { if (noTill) return t.skip(); pays(${n}); });`), `const paid = ${done};`)],
]) {
  test(`twice as many ${what} cost at most twice the function calls`, (t) => {
    const [some, twice] = [300, 600].map((count) => {
      const f = fixture(t, { a: { editable: ['web/', 'test/'], check: 'node -e "0"' } });
      f.write(file, many(count, false));
      f.land(file);
      const dispatch = f.start('--item', 'a');
      f.write(file, many(count, true));
      f.accepted(dispatch, [file]);
      const result = f.verifyCounted('a');
      assert.deepEqual(result.data.tests_changed.switched_off, [], result.out);
      return result.calls;
    });
    assert.ok(some > 0, 'verify-item left no call count');
    assert.ok(twice <= 2 * some, `verify-item made ${some} function calls over 300 ${what} and ${twice} over 600`);
  });
}

const RUST = (mark) => lines('pub fn one() -> u8 { 1 }', '#[cfg(test)]', 'mod tests {', '    #[test]', ...(mark ? ['    #[ignore]'] : []), '    fn held() {}', '}');

test('an #[ignore] is read in every Rust file, and a source file that holds tests is listed neither modified nor deleted', (t) => {
  const f = host(t, { 'src/one.rs': RUST(false), 'src/gone.rs': RUST(true) });
  const dispatch = f.start('--item', 'a');
  f.write('src/one.rs', RUST(true));
  f.git('rm', '-q', 'src/gone.rs');
  f.accepted(dispatch, ['src/one.rs', 'src/gone.rs']);
  const result = f.verify('a');
  refused(result, ['src/one.rs:5']);
  assert.deepEqual([result.data.tests_changed.modified, result.data.tests_changed.deleted], [[], []]);
});

test('an #[ignore] on a new test stays refused', (t) => {
  refused(built(host(t), { 'src/one_tests.rs': lines('#[test]', '#[ignore = "captures the record once"]', 'fn capture() {}') }), ['src/one_tests.rs:2']);
});
