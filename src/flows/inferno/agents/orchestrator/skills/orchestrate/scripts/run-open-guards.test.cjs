'use strict';

/** Which guards read as a list of what may not be read or shown (run-open-guards.cjs), and which do not. */

const assert = require('node:assert/strict');
const test = require('node:test');

const { openGuards } = require('./run-open-guards.cjs');

test('a list of what may not be read or shown is found, in each way a test writes one', () => {
  for (const text of [
    "const FORBIDDEN = ['note', 'door'];",
    "const forbiddenColumns = new Set(['note', 'door']);",
    'const FORBIDDEN: &[&str] = &["note", "door"];',
    'BANNED_NAMES = ("note", "door")',
    "export const NOT_ALLOWED: string[] = [\n  'note',\n];",
    'const MUST_NOT = /note|door/;',
    'private static final Set<String> FORBIDDEN = Set.of("note", "door");',
    'val forbidden = listOf("note", "door")',
    'assert.doesNotMatch(source, /note|door/);',
    'assert.doesNotMatch(source, /^(?:note)|door/, `a name`);',
    'expect(source).not.toMatch(/\\b(note|door)\\b/);',
    "for (const name of ['note', 'door']) expect(source).not.toContain(name);",
    'for (const name of NAMES) {\n  assert.ok(!source.includes(name), name);\n}',
    'for (const name of NAMES) assert.doesNotMatch(source, new RegExp(name));',
    'for name in NAMES:\n    assert name not in source',
    "['note', 'door'].forEach((name) => expect(source).not.toContain(name));",
    'assert.ok(NAMES.every((name) => !source.includes(name)));',
    "assert.ok(!['note', 'door'].some((name) => source.includes(name)));",
    'assert.ok(!NAMES.some((name) => source.includes(name)));',
    "it.each(['note', 'door'])('%s is not read', (name) => {\n  expect(source).not.toContain(name);\n});",
    "assert.doesNotMatch(\n  source,\n  /note|door/,\n);",
    'for (const name of NAMES) {\n  assert.equal(source.includes(name), false);\n}',
    'for (const name of NAMES) expect(source.includes(name)).toBe(false);',
  ]) assert.deepEqual(openGuards(`// one line before\n${text}\n`), [2], text);
});

test('a closed list, a single name and a walk over files are no such guard', () => {
  for (const text of [
    "const ALLOWED = ['order.paid', 'parcel.status'];\nassert.deepEqual([...reads].filter((name) => !ALLOWED.includes(name)), []);",
    'assert.doesNotMatch(page, /unpaid/);',
    "expect(page).not.toContain('unpaid');",
    'for (const file of files) assert.doesNotMatch(read(file), /unpaid/);',
    'for (const name of ALLOWED) assert.ok(source.includes(name));',
    'assert.match(page, /paid|sent/);',
    "if (forbidden === true) throw new Error('no');",
    'const isBanned = await ask(name);\n\nconst rows = [1, 2];',
    'for (const name of reads) {\n  if (!MAY.has(name)) throw new Error(name);\n}',
    'reads.forEach((name) => { if (!MAY.includes(name)) assert.fail(name); });',
    'for name in reads:\n    if name not in ALLOWED:\n        raise AssertionError(name)',
    'const notAllowed = [...reads].filter((name) => !ALLOWED.includes(name));',
    'for (const id of ids) if (!seen.has(id)) seen.add(id);',
    "const forbidden = (message) => ({ status: 403, message });\nconst forbidden2 = { status: 403 };\nlet banned = [];\n<Row isBanned={user.banned} />",
    'expect(page).not.toMatch(/unpaid/)\nexpect(page).toMatch(/paid|sent/)',
  ]) assert.deepEqual(openGuards(text), [], text);
});

test('a guard is named by its own line, and a line no person wrote is not read', () => {
  const list = "const FORBIDDEN = ['note', 'door'];";
  assert.deepEqual(openGuards(`describe('the page', () => {\n  ${list}\n});`), [2]);
  assert.deepEqual(openGuards(`${list}${'x();'.repeat(300)}\n${list}`), [2]);
});

test('a file no person wrote ends in no time', () => {
  const long = 200000;
  const texts = [`for${' '.repeat(long)}`, `for${'\n'.repeat(long)}`, '_'.repeat(long), `forbidden = set${' '.repeat(long)}`, 'if(!e[t]){n(t)}'.repeat(long / 15), '!e[t'.repeat(long / 4),
    ...['_', '!e[t', 'for ', 'doesNotMatch(', 'a|'].map((one) => `${one.repeat(Math.floor(990 / one.length))}\n`.repeat(200))];
  for (const text of texts) {
    const start = process.hrtime.bigint();
    openGuards(text);
    const ms = Number(process.hrtime.bigint() - start) / 1e6;
    assert.ok(ms < 2000, `${text.slice(0, 20)} took ${ms} ms`);
  }
});
