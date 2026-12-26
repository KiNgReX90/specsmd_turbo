/**
 * The quality lens, the second reviewer beside the contract review of every item.
 *
 * Guards:
 * - The command copy carries the canonical agent body.
 * - It holds the tools of a judge, writes only its own review file and teaches exactly its schema.
 * - It proposes no mutant and judges a host rule only from the rule files its dispatch names.
 * - Both config examples name its role and the lint key it runs.
 * - Both lenses, on both hosts, read what their dispatch shows them: what is green, a fold resolved by
 *   hand, a skill the plan names, and what the contract lens alone is sent.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';

// src/ is the package root that vitest runs from.
const ROOT = path.resolve(__dirname, '../../..');
const INFERNO = path.join(ROOT, 'flows/inferno');
const SCRIPTS = path.join(INFERNO, 'agents/orchestrator/skills/orchestrate/scripts');
const read = (rel: string) => readFileSync(path.join(INFERNO, rel), 'utf8');

function stripFrontmatter(content: string): string {
  const match = content.match(/^---\n[\s\S]*?\n---\n?/);
  return (match ? content.slice(match[0].length) : content).trim();
}

function frontmatter(content: string): string {
  const match = content.match(/^---\n([\s\S]*?)\n---/);
  return match ? match[1] : '';
}

describe('inferno quality reviewer', () => {
  it('inferno-reviewer-quality command body is identical to the canonical quality reviewer agent body', () => {
    const command = readFileSync(path.join(INFERNO, 'commands/inferno-reviewer-quality.md'), 'utf8');
    const agent = readFileSync(path.join(INFERNO, 'agents/reviewer-quality/agent.md'), 'utf8');
    expect(stripFrontmatter(command)).toBe(stripFrontmatter(agent));
  });

  // The quality lens judges beside the contract reviewer and hands the runner the same kind of
  // file: it writes only its own review file, at its own path, and teaches exactly its schema.
  // It proposes no mutant and leaves the contract's checks to the contract reviewer.
  it('the quality reviewer carries the tools of a judge and teaches exactly its review schema', () => {
    const quality = readFileSync(path.join(INFERNO, 'commands/inferno-reviewer-quality.md'), 'utf8');
    const tools = (frontmatter(quality).match(/^tools:\s*(.*)$/m)?.[1] ?? '').split(/,\s*/);
    expect(tools.sort()).toEqual(['Bash', 'Glob', 'Grep', 'Read', 'Skill', 'Write']);
    expect(quality).toMatch(/never commit/);
    expect(quality).toContain('.specs-inferno/intents/<intent>/reviews/quality/<item>.yaml');
    const blocks = [...quality.matchAll(/```yaml\n([\s\S]*?)```/g)].map((match) => match[1]);
    expect(blocks).toHaveLength(1);
    const top = [...blocks[0].matchAll(/^([a-z_]+):/gm)].map((match) => match[1]);
    const nested = (key: string) => {
      const section = blocks[0].split(new RegExp(`^${key}:`, 'm'))[1].split(/^[a-z_]+:/m)[0];
      return [...section.matchAll(/^\s+-?\s*([a-z_]+):/gm)].map((match) => match[1]);
    };
    const { QUALITY_KEYS } = require(path.join(SCRIPTS, 'run-review-quality.cjs'));
    expect(top).toEqual(['item', 'verdict', 'files', 'standards', 'findings', 'lint']);
    expect(top).toEqual(QUALITY_KEYS);
    expect(nested('findings')).toEqual(['id', 'check', 'file', 'line', 'evidence', 'fix', 'severity', 'rule', 'oracle', 'repeat']);
    expect(nested('lint')).toEqual(['command', 'exit', 'taken']);
    for (const check of ['correctness', 'errors', 'security', 'fit', 'readability', 'cost', 'leftovers', 'lint', 'rule']) {
      expect(quality, check).toContain(`\`${check}\``);
    }
    for (const field of ['range', 'fold', 'spec', 'brief', 'standards', 'lint', 'green', 'copy', 'write']) {
      expect(quality, field).toMatch(new RegExp(`^  ${field} `, 'm'));
    }
    expect(quality).toContain('\n  copy <folder>: read, break and run in this folder alone\n  write <absolute path of the review file>\n');
    expect(quality).toContain('run each `lint` command once in the copy');
    expect(quality).not.toMatch(/run\.cjs mutate/);
    expect(quality).toMatch(/proposes no mutant/);
    expect(quality).toMatch(/goes to the oracle/);
    expect(quality).toMatch(/Without a `standards` line you judge no rule of the host/);
  });

  // Each host gets the quality lens as its own role, and the lint commands it runs are a
  // verification key a host sets beside the other verification commands.
  it('both config examples name the quality reviewer role and the lint key', () => {
    const claude = readFileSync(path.join(INFERNO, 'agents/orchestrator/config.example.yaml'), 'utf8');
    expect(claude).toMatch(/^#\s+reviewer-quality:\s*\{model:\s*claude-opus-5-6, effort:\s*high\}/m);
    expect(claude).toMatch(/^\s*#?\s*lint:\s+#/m);
    const codex = readFileSync(path.join(INFERNO, 'codex/skills/specsmd-inferno-config/references/procedure.md'), 'utf8');
    expect(codex).toMatch(/^ {2}reviewer_quality:\n {4}agent: specsmd_inferno_reviewer_quality$/m);
    expect(codex).toMatch(/^ {2}lint:\n {4}- </m);
    expect(codex).toContain('`verification.lint`');
  });
});

describe('the reviewers read what their dispatch shows them', () => {
  const CLAUDE = ['agents/reviewer/agent.md', 'commands/inferno-reviewer.md'];
  const QUALITY = ['agents/reviewer-quality/agent.md', 'commands/inferno-reviewer-quality.md'];
  const CODEX = 'codex/skills/specsmd-inferno-reviewer/SKILL.md';
  const CODEX_QUALITY = 'codex/skills/specsmd-inferno-reviewer-quality/SKILL.md';

  it.each(CLAUDE)('%s judges a red the prove passes over, a guard and a skipped case', (rel) => {
    const text = read(rel);
    expect(text).toContain('except when the dispatch has a `red in the proof` line: then judge each red it names.');
    expect(text).toContain('A switched-off line is fine only as a guard that runs the test where it can, and a path no dispatch claims needs a reason.');
    expect(text).toContain('A `guard` line no criterion or edge case names is a finding, and a case the proof\'s runs skipped is unproven.');
    expect(text).toContain('An `already off` line changed only a skipped test\'s title or reason, or puts back a test the base skips: it is a finding when the new words name another test.');
    expect(readFileSync(path.join(SCRIPTS, 'run-prove-owed.cjs'), 'utf8')).toContain('red in the proof of ${item.id}');
  });

  it.each([...CLAUDE, ...QUALITY])('%s reads a test the runner proved in its log, and reads a fold resolved by hand', (rel) => {
    const text = read(rel);
    for (const words of [
      'A `green` line names a command that passed on this very code, with its log.',
      'and do not run it again. One narrow run is left when the log does not show that the test ran, or when its outcome rests on time, order, chance, the network or another process.',
      'a green rerun does not take it away.',
      'A resolution a `fold` line shows is part of the range: a side it dropped is a finding',
    ]) expect(text).toContain(words);
  });

  it.each([CODEX, CODEX_QUALITY])('%s never reruns a test a green line shows', (rel) => {
    expect(read(rel)).toContain('Never rerun a test that a `green` line\'s log shows, but for the two cases the procedure names.');
  });

  it.each([...CLAUDE, CODEX])('%s names the line of a finding whose fix is in the plan', (rel) => {
    expect(read(rel)).toContain('A finding whose fix is a line of the spec or the brief alone names that line under `file` and `line`');
    expect(read(rel)).toContain('in a delta review such a line counts as changed.');
  });

  it.each([...CLAUDE, ...QUALITY, CODEX, CODEX_QUALITY])('%s mends a refused file and takes nothing new in that thread', (rel) => {
    expect(read(rel)).toContain('When your file is refused you get that file back and nothing else: mend it, and take no new range, finding or item in this thread.');
  });

  it.each([...CLAUDE, ...QUALITY])('%s names the keys a dispatch may ask for beside the schema', (rel) => {
    expect(read(rel)).toContain('Only these keys, and `read:`, or `explain:` under a finding, when the dispatch asks for it');
  });

  it.each([...CLAUDE, CODEX])('%s judges a criterion rewritten since its item review', (rel) => {
    expect(read(rel)).toContain('A `rewritten <item>:<n>` line names a criterion whose words no item review read: judge it against the code and propose a mutant or a pin for it.');
  });

  it.each([
    ...CLAUDE.map((rel) => [rel, 'when that place proves nothing for its criterion, withdraw it and propose on the line that does.']),
    [CODEX, 'withdraw it when that line proves nothing for its criterion, and propose on the one that does.'],
  ])('%s judges where a caught mutant stands that the record runs on another line', (rel, words) => {
    expect(read(rel)).toMatch(/A `followed` line names a mutant (?:caught on another line, which the record runs again|the record runs again on another line)/);
    expect(read(rel)).toContain(words);
    expect(readFileSync(path.join(SCRIPTS, 'run-intent-review.cjs'), 'utf8')).toContain('`  followed ${name}, where no run judged it');
  });

  it.each([...CLAUDE, CODEX])('%s judges a caught mutant whose test changed since', (rel) => {
    expect(read(rel)).toContain('A `caught` line names a mutant whose test lost or changed a line since it caught it, which the record runs again: ' +
      'when that test no longer proves its criterion, propose one whose test does.');
    expect(readFileSync(path.join(SCRIPTS, 'run-intent-review.cjs'), 'utf8')).toContain('`  caught ${name}, which lost or changed a line since: it runs again at this record`');
  });

  it.each(QUALITY)('%s reads the files of a fold line as resolved or edited by hand', (rel) => {
    expect(read(rel)).toContain('fold <commit> <the files somebody resolved or edited by hand>');
  });

  it.each(CLAUDE)('%s holds a gate mark, an external proof, an escape and the wiring to what the runner reads', (rel) => {
    const text = read(rel);
    for (const words of [
      'A gate mark proves its criterion only when its command runs the check the criterion names.',
      'writes it as `\\uXXXX` inside double quotes.',
      'An external entry whose evidence exists names `at`, the commit it was taken on, with a `where` that checks that file.',
      'in this intent, in an intent it depends on, or in the registry the host config names',
    ]) expect(text).toContain(words);
  });

  // Codex has no Skill tool, so its reviewers read the skill's own file.
  it.each([
    [CLAUDE, 'A skill the brief or the item spec names for the changed paths is loaded with the Skill tool before you judge those paths'],
    [QUALITY, 'A skill that a `standards` file, the brief or the item spec names for the changed paths is loaded with the Skill tool before you judge those paths'],
    [[CODEX], 'read the `SKILL.md` of a skill the brief or the item spec names before you judge the paths it covers.'],
    [[CODEX_QUALITY], 'read the `SKILL.md` of a skill that a `standards` file, the brief or the item spec names before you judge the paths it covers.'],
  ])('%s load a skill the plan names before judging the paths it covers', (files, words) => {
    for (const rel of files as string[]) expect(read(rel), rel).toContain(words);
    if ((files as string[]).length > 1) for (const rel of files as string[]) expect(read(rel), rel).toContain('and a finding against it names the skill and its rule.');
  });
});
