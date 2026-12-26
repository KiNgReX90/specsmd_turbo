/**
 * No file the INFERNO installer copies holds a long literal under a name that begins with "secret".
 * A host that sweeps its tracked files for such a line turns red on a file it may not edit, and the
 * flow ships its own tests, fixtures included. So the flow is installed into a sandbox on both hosts
 * and every text file is read as a host gets it. A fixture that needs such a value joins it at run time.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'fs';
import { openSandbox, readLock, snapshot, write } from '../installer/sandbox';

const { installFlow } = require('../../../lib/installer');

/** A name that begins with "secret", an = or a :, and sixteen or more characters without a space between quotes. */
const RULE = /\bsecret[\w-]*["'`]?\s*[:=]\s*(["'`])(?:(?!\1)\S){16,}\1/i;

/** Where a line matches the rule, as file:line. The value itself is never printed. */
const found = (files: Record<string, string>) => Object.entries(files).flatMap(([file, text]) =>
  text.split('\n').flatMap((line, at) => (RULE.test(line) ? [`${file}:${at + 1}`] : [])));

// Joined at run time, so no line of this file matches the rule.
const example = (name: string, sign: string, size: number, quote = "'") => [name, sign, quote, 'x'.repeat(size), quote].join('');

describe.sequential('inferno shipped literals', { timeout: 30_000 }, () => {
  let box: ReturnType<typeof openSandbox>;

  beforeEach(() => {
    box = openSandbox('specsmd-shipped-literals-');
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
    box.close();
  });

  it('no installed file holds a long literal under a name that begins with "secret"', async () => {
    await installFlow('inferno', ['claude', 'codex']);
    const files = snapshot(box.root);
    // Every file the lock records was read, so an empty list below never comes from reading none.
    const installed = Object.keys(readLock().files);
    expect(installed.length).toBeGreaterThan(600);
    expect(installed.filter((file) => !(file in files))).toEqual([]);
    expect(found(files)).toEqual([]);
  });

  it('names the file and the line of such a literal, in every form a host sweeps for', () => {
    const forms = [
      example('const secret', ' = ', 16),
      example('SECRET_KEY', '=', 16, '"'),
      example('  secretValue', ': ', 40, '`'),
      example('{"secret-name"', ': ', 16, '"'),
      example('options.Secret', ' = ', 16),
    ];
    write('scripts/planted.cjs', ['// planted', ...forms, ''].join('\n'));
    expect(found(snapshot(box.root))).toEqual(forms.map((_, at) => `scripts/planted.cjs:${at + 2}`));
  });

  it('leaves a short value, a value with a space, another name and its own source alone', () => {
    const harmless = [
      example('const secret', ' = ', 15),
      [example('const secret', '=', 12), example('', '', 12)].join('+'),
      example('const secret', ' = ', 12).replace('xx', 'two words of a sentence'),
      example('const secret', ' = [', 16),
      example('const value', ' = ', 40),
      example('nosecret', ' = ', 40),
    ];
    write('scripts/planted.cjs', harmless.join('\n'));
    write('scripts/shipped-literals.test.ts', readFileSync(__filename, 'utf8'));
    expect(found(snapshot(box.root))).toEqual([]);
  });
});
