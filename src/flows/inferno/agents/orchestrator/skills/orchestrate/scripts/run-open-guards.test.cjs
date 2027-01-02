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
  ]) assert.deepEqual(openGuards(text), [], text);
});
