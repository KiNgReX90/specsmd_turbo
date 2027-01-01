import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { spawnSync } from 'child_process';
import { readFileSync, writeFileSync } from 'fs';
import path from 'path';
import { LOCK, SRC, openSandbox, readLock, write } from './sandbox';

const { installFlow } = require('../../../lib/installer');
const { RULES_FROM, installedVersion, rulesOf } = require('../../../flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-rules.cjs');

// A rule that holds back work completed without it starts per host, at the install that
// first carried it. The lock records that moment and every later install keeps it.
describe.sequential('flow.lock rule cutover', { timeout: 30_000 }, () => {
  let box: ReturnType<typeof openSandbox>;

  beforeEach(() => {
    box = openSandbox('specsmd-flow-rules-');
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
    box.close();
  });

  it('declares the review rule in the flow source', () => {
    const declared = JSON.parse(readFileSync(path.join(SRC, 'flows/inferno/flow-rules.json'), 'utf8'));
    expect(declared.rules).toContain('review');
  });

  it('declares the triage rule and records its start beside the review rule', async () => {
    const declared = JSON.parse(readFileSync(path.join(SRC, 'flows/inferno/flow-rules.json'), 'utf8'));
    expect(declared.rules).toContain('triage');

    await installFlow('inferno', ['claude']);
    const lock = readLock();
    lock.rules = { review: '2026-01-02T03:04:05.000Z' };
    writeFileSync(LOCK, JSON.stringify(lock, null, 2));
    const before = Date.now();
    await installFlow('inferno', ['claude']);

    expect(readLock().rules.review).toBe('2026-01-02T03:04:05.000Z');
    expect(Date.parse(readLock().rules.triage)).toBeGreaterThanOrEqual(before - 1000);
  });

  it('records the install time of every declared rule on the first install', async () => {
    const before = Date.now();
    await installFlow('inferno', ['claude']);
    const since = Date.parse(readLock().rules.review);
    expect(since).toBeGreaterThanOrEqual(before - 1000);
    expect(since).toBeLessThanOrEqual(Date.now());
  });

  it('carries a recorded rule time forward unchanged on every later install', async () => {
    await installFlow('inferno', ['claude']);
    const lock = readLock();
    lock.rules.review = '2026-01-02T03:04:05.000Z';
    writeFileSync(LOCK, JSON.stringify(lock, null, 2));

    await installFlow('inferno', ['claude']);

    expect(readLock().rules.review).toBe('2026-01-02T03:04:05.000Z');
  });

  it('sets the time for a rule the previous lock did not carry yet', async () => {
    await installFlow('inferno', ['claude']);
    const lock = readLock();
    delete lock.rules;
    writeFileSync(LOCK, JSON.stringify(lock, null, 2));

    const before = Date.now();
    await installFlow('inferno', ['claude']);

    expect(Date.parse(readLock().rules.review)).toBeGreaterThanOrEqual(before - 1000);
  });

  it('ships a version that holds the new rules, since every intent is stamped with it', () => {
    const { version } = JSON.parse(readFileSync(path.join(SRC, 'package.json'), 'utf8'));
    expect(rulesOf({ flow: version }), `package.json is below ${RULES_FROM}, so every new intent would read old`).toBe(version);
  });

  it('asks the stamp of an intent planned after the install, and leaves the one before it alone', async () => {
    const entry = (id: string, created: string) => `  - id: ${id}\n    title: "Gift cards"\n    status: pending\n    created: ${created}\n` +
      '    # INTENT. (c) the page cannot be tested before the store lands.\n    work_items:\n      - id: shelf\n        status: pending\n';
    const check = (...entries: string[]) => {
      write('.specs-inferno/state.yaml', `intents:\n${entries.join('')}`);
      const script = '.specsmd/inferno/agents/orchestrator/skills/orchestrate/scripts/state-transition.cjs';
      const { status, stdout } = spawnSync(process.execPath, [script, 'check'], { encoding: 'utf8', env: { ...process.env, SPECSMD_INFERNO_JOURNAL: 'off' } });
      return [status, stdout];
    };
    await installFlow('inferno', ['claude']);
    const lock = readLock();
    delete lock.rules.flow;
    writeFileSync(LOCK, JSON.stringify({ ...lock, version: '0.1.85' }, null, 2));
    const waits = entry('waits', new Date(Date.now() - 1000).toISOString());
    expect(check(waits)).toEqual([0, 'ledger consistent across 1 intent(s)\nrules: old, since flow.lock records no flow cutover: reinstall the flow\n']);

    await installFlow('inferno', ['claude']);
    const { version } = readLock();
    expect(installedVersion(box.root)).toBe(version);
    const planned = entry('planned', new Date(Date.now() + 1000).toISOString());
    expect(check(waits, planned)).toEqual([1, `DRIFT planned: intent planned has no flow: add "flow: ${version}" under its created line\n`]);
    expect(check(waits, planned.replace(/^ {4}created: .*$/m, `$&\n    flow: ${version}`))).toEqual([0, 'ledger consistent across 2 intent(s)\n']);
  });
});
