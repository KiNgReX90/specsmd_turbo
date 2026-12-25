'use strict';

// What a test file is, which added line switches a test off, and which lines a diff adds:
// the rules verify-item reads for tests_changed. Ported from the Turbo flow's rules, plus the
// Rust and node runners the INFERNO scripts run.

const assert = require('node:assert/strict');
const test = require('node:test');

const { fixture } = require('./run-attribution-fixture.cjs');
const { isGuard, isSwitchOff, isTestFile, parseAddedLines } = require('./run-test-files.cjs');

test('a test file is known by its name or its folder, per language', () => {
  for (const file of [
    'src/login.test.ts', 'web/app.spec.tsx', 'src/__tests__/login.ts', 'src/__snapshots__/x.test.ts.snap',
    'src/test/java/com/shop/LoginTest.java', 'core/src/main/java/LoginTests.java', 'core/LoginIT.java',
    'module/src/test/resources/data.xml',
    'test_login.py', 'pkg/login_test.py', 'tests/helpers.py', 'pkg/test/conftest.py',
    'pkg/login_test.go',
    'scripts/run-gate.test.cjs', 'lib/cart.test.mjs', 'lib/cart-test.cjs', 'lib/cart_test.mjs',
    'crate/tests/checkout.rs', 'crate/src/cart/tests.rs', 'crate/src/cart_test.rs', 'crate/src/cart_tests.rs',
    'src\\__tests__\\a.ts', './src/login.test.ts',
  ]) {
    assert.equal(isTestFile(file), true, file);
  }
});

test('a source file that only looks like a test is none', () => {
  for (const file of [
    'src/login.ts', 'src/testing.ts', 'src/latest.js', 'src/main/java/Tester.java', 'src/contest.py',
    'pkg/login.go', 'src/tests.ts', 'attest/x.js', 'e2e/login.ts',
    'scripts/test-write.cjs', 'scripts/run-attribution-fixture.cjs', 'crate/src/testing.rs', 'crate/src/attests.rs',
  ]) {
    assert.equal(isTestFile(file), false, file);
  }
});

test('each runner\'s way of switching a test off is found', () => {
  for (const line of [
    "it.skip('logs in', () => {",
    "  test.only('logs in', async () => {",
    "describe.todo('later')",
    "context.skip('x', () => {})",
    "suite.only('x', () => {})",
    "test.describe.skip('playwright', () => {",
    "it.skip.each([1, 2])('n %i', (n) => {",
    "xit('logs in', () => {",
    "xdescribe('login', () => {",
    "xtest('x', () => {})",
    "fit('focused', () => {",
    "fdescribe('focused', () => {",
    '    @Disabled("flaky")',
    '    @Ignore',
    '@pytest.mark.skip(reason="later")',
    '@pytest.mark.skipif(sys.platform == "win32", reason="x")',
    '@unittest.skip("later")',
    '    pytest.skip("not now")',
    '\tt.Skip("later")',
    '\tt.Skipf("later %d", 1)',
    '@pytest.mark.xfail(reason="bug")',
    '    pytest.xfail("known bug")',
    "it.fails('is red on purpose', () => {",
    "test.fails('is red on purpose', () => {",
    // node --test
    "test('refunds a gift card', { skip: true }, () => {",
    "test('refunds a gift card', { todo: 'after the ledger' }, () => {",
    "describe('cart', { only: true }, () => {",
    "it('pays', { timeout: 50, skip: process.platform === 'win32' }, () => {",
    '  t.skip(\'not on this host\');',
    '  t.todo();',
    // Playwright's other word for a skip, vitest's computed ones, and the marker as a conditional callee
    "test.fixme('logs in', async () => {",
    "test.describe.fixme('login', () => {",
    '  t.fixme();',
    "it.skipIf(process.platform === 'win32')('logs in', () => {",
    "describe.runIf(hasLedger)('the ledger', () => {",
    "(hasGl ? test : test.skip)('draws a card', async () => {",
    "(isMobile ? test.fixme : test)('draws a card', async () => {",
    "(hasGl ? test : test.skip).each([1, 2])('draws card %i', async () => {",
    // cargo test
    '#[ignore]',
    '    #[ignore = "slow"]',
    '#[cfg_attr(windows, ignore)]',
  ]) {
    assert.equal(isSwitchOff(line), true, line);
  }
});

test('a line that only looks like a switch-off is none', () => {
  for (const line of [
    "it('logs in', () => {",
    "test('skip the header', () => {",
    'const items = list.skip(2);',
    'model.fit(data)',
    'outfit(x)',
    '@DisabledOnOs(OS.WINDOWS)',
    '@Ignored',
    '@pytest.mark.parametrize("a", [1])',
    't.Run("x", func(t *testing.T) {',
    'expected_xfail = 1',
    'result.fails(x)',
    "test('pays', { skip: false }, () => {",
    "test('pays', { timeout: 50 }, () => {",
    'assert.deepEqual(plan, { skip: 2, only: 1 });',
    'const skip = true;',
    'cart.skip(1);',
    '#[test]',
    '#[should_panic]',
    '// #[ignore] would hide this test',
    "assert.equal(t.name, 'skip');",
    // What a string, a template or a regex holds is no marker.
    `const planted = "test.todo('x');";`,
    "const planted = 'test.skip(\\'x\\', () => {});';",
    "const planted = `test('x', { skip: true }, () => {});`;",
    "assert.match(out, /'x'|it.skip('x')/);",
  ]) {
    assert.equal(isSwitchOff(line), false, line);
  }
});

test('a marker beside a string is one, and a line whose quotes do not balance is read as it stands', () => {
  for (const line of [
    `const planted = "a card"; test.skip('x', f);`,
    "s.replace(/'/g, ''); test.skip('x', f);",
    "x(/'/); test.skip('held', f); y(/'/);",
    "const planted = `test.todo('x');",
    "test.skip('x', f); // it's too slow",
    "const planted = [\"test.skip('x', f)\", `",
    "if (total / 2 > n) test.skip('half', () => n / 3);",
  ]) {
    assert.equal(isSwitchOff(line, 'web/cart.test.js'), true, line);
    assert.equal(isGuard(line, 'web/cart.test.js'), false, line);
  }
});

test('a computed skip is a guard, however it is spelled', () => {
  for (const line of [
    "test('draws a card', { skip: await noDisplay('gl') }, async (t) => {",
    "it('pays', { timeout: 50, skip: process.platform === 'win32' }, () => {",
    "describe('the ledger', { skip: !hasLedger && 'no ledger here' }, () => {",
    '  test(name, { skip: noLedger }, async () => {',
    '  test.skip(isMobile);',
    "  test.skip(lacks(browser, 'webgl'));",
    "  test.skip(!isLocale('nl'), 'Dutch is switched off');",
    "  test.skip(browserName === 'webkit', `no ${browserName} here`);",
    '  test.skip(isMobile || !hasGl, why);',
    '  test.fixme(isMobile);',
    "  test.fixme(isMobile, 'draws too small');",
    "(hasGl ? test : test.skip)('draws a card', async () => {",
    "(isMobile ? test.skip : test)('draws a card', async () => {",
    "(hasGl && !isMobile ? test : test.fixme)(",
    "(hasGl ? test : test.skip).each([1, 2])('draws card %i', async () => {",
    "it.skipIf(process.platform === 'win32')('logs in', () => {",
    "it.runIf(hasLedger)('books a refund', () => {",
    'describe.skipIf(',
    "  if (error.code === 'EPERM') return t.skip('no symlinks for this user');",
    "  if (!hasGl) t.skip('no GL here');",
    "  if (!hasGl) { log('no GL'); t.skip('no GL here'); }",
    "test('draws a card', { skip: noGl }, (t) => { if (isMobile) t.skip(); });",
  ]) {
    assert.equal(isSwitchOff(line, 'web/cart.test.js'), true, line);
    assert.equal(isGuard(line, 'web/cart.test.js'), true, line);
    assert.equal(isGuard(line), true, line);
  }
});

test('a skip that is not computed is no guard, nor is a line that holds one beside a guard', () => {
  for (const line of [
    "test('x', { skip: true }, () => {",
    "test('x', { skip: 'needs the ledger' }, () => {",
    'test("x", { skip: `needs ${what}` }, () => {',
    "test('x', { skip: 1 }, () => {",
    "test('x', { todo: noLedger }, () => {",
    "test('x', { only: focused }, () => {",
    "test.skip('x', async () => {",
    "test.skip('x', () => {});",
    "test.skip('x', body);",
    'test.skip(name, async () => {',
    'test.skip(name, async () => {});',
    'test.skip(name, body);',
    "test.skip(name, { tag: '@slow' });",
    "test.skip('x');",
    "test.skip('draws ' + name);",
    "test.skip(n > 1 ? 'draws cards' : 'draws a card', async () => {});",
    '  test.skip();',
    '  test.skip(true);',
    "  test.skip(true, 'too slow');",
    "  test.fixme(true, 'too slow');",
    '  test.skip(!hasGl,',
    "test.fixme('x', async () => {",
    'test.describe.skip(noGl);',
    "it.skipIf(true)('x', () => {",
    "(true ? test.skip : test)('x', () => {",
    "(hasGl ? test.skip : test.fixme)('x', () => {",
    "  t.skip('no GL here');",
    "  hasGl || t.skip('no GL here');",
    "  if (true) t.skip('no GL here');",
    "  if (!hasGl) log('no GL'); t.skip('no GL here');",
    "  if (!hasGl) { log('no GL'); } t.skip('no GL here');",
    '  if (!hasGl) t.todo();',
    // One mute on the line, and the line mutes.
    "test('x', { skip: noGl, only: true }, () => {",
    "test('x', { skip: noGl }, (t) => { t.skip(); });",
    "it.skipIf(noGl).only('x', () => {",
    "xit('x', (t) => { if (noGl) t.skip(); });",
    '  if (isMobile) if (noGl) t.skip(); t.todo();',
    '  t.skip(); if (noGl) warn();',
  ]) {
    assert.equal(isSwitchOff(line, 'web/cart.test.js'), true, line);
    assert.equal(isGuard(line, 'web/cart.test.js'), false, line);
  }
});

test('a guard is read only in the files whose runner knows its marker, and a line that switches nothing off is none', () => {
  assert.equal(isGuard("test('x', { skip: noGl }, () => {", 'tests/checkout.feature'), true);
  assert.equal(isGuard("test('x', { skip: noGl }, () => {", 'tests/test_cart.py'), false);
  assert.equal(isGuard('@pytest.mark.skipif(sys.platform == "win32", reason="x")', 'tests/test_cart.py'), false);
  assert.equal(isGuard('#[cfg_attr(windows, ignore)]', 'crate/tests/checkout.rs'), false);
  assert.equal(isGuard('\tif testing.Short() { t.Skip("slow") }', 'pkg/cart_test.go'), false);
  assert.equal(isGuard("test('x', { skip: false }, () => {", 'web/cart.test.js'), false);
  assert.equal(isGuard("test('x', () => {", 'web/cart.test.js'), false);
  assert.equal(isGuard("(isMobile ? it : test)('x', () => {", 'web/cart.test.js'), false);
});

test('a marker is read only in the languages whose runner knows it', () => {
  // [line, file, switches off]
  for (const [line, file, off] of [
    ['    assert_eq!(fit(400, 300), (4_800_000, MAX_HEIGHT_EMU));', 'crate/src/graphics/image_tests.rs', false],
    ['    assert!(fit(0, 300).0 > 0 && fit(400, 0).1 > 0, "never a box of zero");', 'crate/src/graphics/image_tests.rs', false],
    ["fit('focused', () => {", 'src/a.test.ts', true],
    ['#[ignore]', 'crate/src/cart_tests.rs', true],
    ['#[ignore]', 'src/a.test.ts', false],
    // A bare helper call named fit stays refused in a JS or TS test file: lines are read, not syntax.
    ['expect(fit(4, 3)).toEqual([4, 3]);', 'src/box.test.tsx', true],
    ["xit('later', () => {", 'lib/cart.test.mjs', true],
    ["test('pays', { skip: true }, () => {", 'scripts/pay.test.cjs', true],
    ["test.skip('x', () => {})", 'web/app.spec.jsx', true],
    ["it.skip('x', () => {})", 'web/app.spec.js', true],
    ["it.skip('x', () => {})", 'web/app.spec.mts', true],
    ['  // @Ignore the flaky ledger for now', 'src/ledger.test.ts', false],
    ['    @Disabled("flaky")', 'src/test/java/shop/CartTest.java', true],
    ['    @Ignore', 'src/test/kotlin/shop/CartTest.kt', true],
    ["fit('x', () => {})", 'src/test/java/shop/CartTest.java', false],
    ['@pytest.mark.skip(reason="later")', 'tests/test_cart.py', true],
    ['@unittest.skip("later")', 'tests/test_cart.py', true],
    ['    pytest.xfail("known bug")', 'tests/test_cart.py', true],
    ['    @Ignore', 'tests/test_cart.py', false],
    ['\tt.Skip("later")', 'pkg/cart_test.go', true],
    ['\tt.skip(x)', 'pkg/cart_test.go', false],
    ["\tit.skip('x')", 'pkg/cart_test.go', false],
    ['#[cfg_attr(windows, ignore)]', 'crate/tests/checkout.rs', true],
    ['    t.Skip("later")', 'crate/tests/checkout.rs', false],
    ['@pytest.mark.skip', 'crate/tests/checkout.rs', false],
    // An extension no runner here is known by reads every marker, as before.
    ["fit('focused', () => {", 'module/src/test/resources/case.txt', true],
    ['#[ignore]', 'tests/checkout.feature', true],
    ['@Ignore', 'test/Cart.groovy', true],
    ['assert_eq!(fit(4, 3), (4, 3));', 'test/README', true],
  ]) {
    assert.equal(isSwitchOff(line, file), off, `${file}: ${line}`);
  }
});

test('a path with backslashes or a leading ./ is read by its extension too', () => {
  assert.equal(isSwitchOff('assert_eq!(fit(4, 3), (4, 3));', 'crate\\src\\image_tests.rs'), false);
  assert.equal(isSwitchOff('assert_eq!(fit(4, 3), (4, 3));', './crate/src/image_tests.RS'), false);
  assert.equal(isSwitchOff('#[ignore]', './src/A.TEST.TS'), false);
});

test('verify-item reads each added test line against the markers of its own file\'s language', (t) => {
  const files = ['crate/src/image.rs', 'crate/src/image_tests.rs', 'web/box.test.ts'];
  const f = fixture(t, { a: { editable: files, check: 'node -e "0"' } });
  const dispatch = f.start('--item', 'a');
  f.write('crate/src/image.rs', 'pub fn fit(w: u32, h: u32) -> (u32, u32) { (w, h) }\n');
  f.write('crate/src/image_tests.rs', '#[test]\nfn fits() {\n    assert_eq!(fit(400, 300), (400, 300));\n}\n#[ignore]\nfn later() {}\n');
  f.write('web/box.test.ts', "// #[ignore] is cargo's, not vitest's\nconst note = '#[ignore]';\ntest('box', () => {});\n");
  f.accepted(dispatch, files);

  const human = f.human('verify-item', 'a', '--tree', f.root);
  assert.equal(human.code, 2, human.out);
  assert.deepEqual(human.out.split('\n').filter((line) => line.startsWith('switched off:')), [
    'switched off: crate/src/image_tests.rs:5: #[ignore]',
  ]);
});

test('the added lines of a zero-context diff carry their line in the new file', () => {
  const diff = [
    'diff --git a/cart.test.cjs b/cart.test.cjs',
    'index 1111111..2222222 100644',
    '--- a/cart.test.cjs',
    '+++ b/cart.test.cjs',
    '@@ -2 +2 @@ test(\'a\', () => {',
    "-test('b', () => {});",
    "+test.skip('b', () => {});",
    '@@ -5,0 +6,2 @@',
    "+test('c', () => {});",
    "+xit('d', () => {});\r",
    '@@ -9,2 +11,0 @@',
    '-gone',
    '-gone too',
    '@@ -20 +21 @@',
    '++counter;',
  ].join('\n');
  assert.deepEqual(parseAddedLines(diff), [
    { line: 2, text: "test.skip('b', () => {});" },
    { line: 6, text: "test('c', () => {});" },
    { line: 7, text: "xit('d', () => {});" },
    { line: 21, text: '+counter;' },
  ]);
});

test('a new file\'s diff adds every line from the first', () => {
  const diff = ['new file mode 100644', '--- /dev/null', '+++ b/a.test.cjs', '@@ -0,0 +1,2 @@', '+one', '+two', ''].join('\n');
  assert.deepEqual(parseAddedLines(diff), [{ line: 1, text: 'one' }, { line: 2, text: 'two' }]);
  assert.deepEqual(parseAddedLines(''), []);
});
