/**
 * Unit tests for the INFERNO flow packaging invariants.
 *
 * Guards:
 * - Claude wrappers keep the requested model matrix and byte-identical worker
 *   procedures across command, installed-agent, and strong/cheap variants.
 * - The self-contained flow test scripts keep passing from the packaged
 *   source.
 * - The INFERNO tree never references the FIRE artifact namespace.
 * - The flow is registered in FLOWS.
 */

import { describe, it, expect } from 'vitest';
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'fs';
import { execFileSync } from 'child_process';
import { builtinModules } from 'module';
import os from 'os';
import path from 'path';

const isBuiltin = (id: string) => builtinModules.includes(id);

// src/ is the package root that vitest runs from.
const ROOT = path.resolve(__dirname, '../../..');
const INFERNO = path.join(ROOT, 'flows/inferno');

function stripFrontmatter(content: string): string {
  const match = content.match(/^---\n[\s\S]*?\n---\n?/);
  return (match ? content.slice(match[0].length) : content).trim();
}

function frontmatter(content: string): string {
  const match = content.match(/^---\n([\s\S]*?)\n---/);
  return match ? match[1] : '';
}

describe('inferno flow', () => {
  it('inferno-builder command body is identical to the canonical builder agent body', () => {
    const command = readFileSync(path.join(INFERNO, 'commands/inferno-builder.md'), 'utf8');
    const agent = readFileSync(path.join(INFERNO, 'agents/builder/agent.md'), 'utf8');
    expect(stripFrontmatter(command)).toBe(stripFrontmatter(agent));
  });

  it.each(['builder-cheap', 'builder-escalate'])('%s wrappers duplicate the strong builder procedure exactly', (role) => {
    const strongCommand = readFileSync(path.join(INFERNO, 'commands/inferno-builder.md'), 'utf8');
    const roleCommand = readFileSync(path.join(INFERNO, `commands/inferno-${role}.md`), 'utf8');
    const strongAgent = readFileSync(path.join(INFERNO, 'agents/builder/agent.md'), 'utf8');
    const roleAgent = readFileSync(path.join(INFERNO, `agents/${role}/agent.md`), 'utf8');
    expect(stripFrontmatter(roleCommand)).toBe(stripFrontmatter(strongCommand));
    expect(stripFrontmatter(roleAgent)).toBe(stripFrontmatter(strongAgent));
    expect(stripFrontmatter(roleCommand)).toBe(stripFrontmatter(roleAgent));
  });

  it('inferno-planner command body is identical to the canonical planner agent body', () => {
    const command = readFileSync(path.join(INFERNO, 'commands/inferno-planner.md'), 'utf8');
    const agent = readFileSync(path.join(INFERNO, 'agents/planner/agent.md'), 'utf8');
    expect(stripFrontmatter(command)).toBe(stripFrontmatter(agent));
  });

  // Claude Code shows a subagent by its `name:` frontmatter, so every command
  // carries the installed `specsmd-` prefix and every canonical agent the
  // `-agent` suffix the installer expects.
  it.each([
    ['commands/inferno-planner.md', 'specsmd-inferno-planner'],
    ['commands/inferno-builder.md', 'specsmd-inferno-builder'],
    ['commands/inferno-builder-cheap.md', 'specsmd-inferno-builder-cheap'],
    ['commands/inferno-builder-escalate.md', 'specsmd-inferno-builder-escalate'],
    ['commands/inferno-oracle.md', 'specsmd-inferno-oracle'],
    ['commands/inferno-reviewer.md', 'specsmd-inferno-reviewer'],
    ['agents/reviewer/agent.md', 'inferno-reviewer-agent'],
    ['commands/inferno-reviewer-quality.md', 'specsmd-inferno-reviewer-quality'],
    ['agents/reviewer-quality/agent.md', 'inferno-reviewer-quality-agent'],
    ['commands/inferno-breaker.md', 'specsmd-inferno-breaker'],
    ['agents/breaker/agent.md', 'inferno-breaker-agent'],
    ['commands/inferno-scanner.md', 'specsmd-inferno-scanner'],
    ['agents/scanner/agent.md', 'inferno-scanner-agent'],
    ['commands/inferno-scout.md', 'specsmd-inferno-scout'],
    ['agents/scout/agent.md', 'inferno-scout-agent'],
    ['commands/inferno-cross-check.md', 'specsmd-inferno-cross-check'],
    ['agents/cross-check/agent.md', 'inferno-cross-check-agent'],
    ['agents/planner/agent.md', 'inferno-planner-agent'],
    ['agents/builder/agent.md', 'inferno-builder-agent'],
    ['agents/builder-cheap/agent.md', 'inferno-builder-cheap-agent'],
    ['agents/builder-escalate/agent.md', 'inferno-builder-escalate-agent'],
    ['agents/oracle/agent.md', 'inferno-oracle-agent'],
  ])('%s is named %s', (rel, name) => {
    const fm = frontmatter(readFileSync(path.join(INFERNO, rel), 'utf8'));
    expect(fm).toMatch(new RegExp(`^name:\\s*${name}\\s*$`, 'm'));
  });

  it('inferno-oracle command body is identical to the canonical oracle agent body', () => {
    const command = readFileSync(path.join(INFERNO, 'commands/inferno-oracle.md'), 'utf8');
    const agent = readFileSync(path.join(INFERNO, 'agents/oracle/agent.md'), 'utf8');
    expect(stripFrontmatter(command)).toBe(stripFrontmatter(agent));
  });

  it('inferno-reviewer command body is identical to the canonical reviewer agent body', () => {
    const command = readFileSync(path.join(INFERNO, 'commands/inferno-reviewer.md'), 'utf8');
    const agent = readFileSync(path.join(INFERNO, 'agents/reviewer/agent.md'), 'utf8');
    expect(stripFrontmatter(command)).toBe(stripFrontmatter(agent));
  });

  it('inferno-scanner command body is identical to the canonical scanner agent body', () => {
    const command = readFileSync(path.join(INFERNO, 'commands/inferno-scanner.md'), 'utf8');
    const agent = readFileSync(path.join(INFERNO, 'agents/scanner/agent.md'), 'utf8');
    expect(stripFrontmatter(command)).toBe(stripFrontmatter(agent));
  });

  // The scanner answers one question and fixes nothing: it writes its result file, and the
  // collect reads exactly the keys it is taught, every question by the id the scripts use.
  it('the scanner carries the tools of a judge and teaches exactly the result schema and the four questions', () => {
    const scanner = readFileSync(path.join(INFERNO, 'commands/inferno-scanner.md'), 'utf8');
    const tools = (frontmatter(scanner).match(/^tools:\s*(.*)$/m)?.[1] ?? '').split(/,\s*/);
    expect(tools.sort()).toEqual(['Bash', 'Glob', 'Grep', 'Read', 'Write']);
    expect(scanner).toMatch(/never fix/);
    const file = require(path.join(INFERNO, 'agents/orchestrator/skills/orchestrate/scripts/run-scan-file.cjs'));
    const blocks = [...scanner.matchAll(/```yaml\n([\s\S]*?)```/g)].map((match) => match[1]);
    expect(blocks).toHaveLength(1);
    expect([...blocks[0].matchAll(/^([a-z_]+):/gm)].map((match) => match[1])).toEqual(file.RESULT_KEYS);
    expect([...blocks[0].matchAll(/^\s+-?\s*([a-z_]+):/gm)].map((match) => match[1])).toEqual(file.LINE_KEYS);
    for (const [id, question] of Object.entries(file.QUESTIONS)) expect(scanner).toContain(`- \`${id}\`: ${question}`);
  });

  it('inferno-breaker command body is identical to the canonical breaker agent body', () => {
    const command = readFileSync(path.join(INFERNO, 'commands/inferno-breaker.md'), 'utf8');
    const agent = readFileSync(path.join(INFERNO, 'agents/breaker/agent.md'), 'utf8');
    expect(stripFrontmatter(command)).toBe(stripFrontmatter(agent));
  });

  // The breaker writes its tests in its own copy and hands them back in the file, whose keys the record reads and no other.
  it('the breaker carries the tools of a tester and teaches exactly the file the record reads', () => {
    const breaker = readFileSync(path.join(INFERNO, 'commands/inferno-breaker.md'), 'utf8');
    const tools = (frontmatter(breaker).match(/^tools:\s*(.*)$/m)?.[1] ?? '').split(/,\s*/);
    expect(tools.sort()).toEqual(['Bash', 'Glob', 'Grep', 'Read', 'Write']);
    expect(breaker).toMatch(/You never build, never commit and never dispatch another agent/);
    const file = require(path.join(INFERNO, 'agents/orchestrator/skills/orchestrate/scripts/run-review-breaker.cjs'));
    const blocks = [...breaker.matchAll(/```yaml\n([\s\S]*?)```/g)].map((match) => match[1]);
    expect(blocks).toHaveLength(1);
    expect([...blocks[0].matchAll(/^([a-z_]+):/gm)].map((match) => match[1])).toEqual(file.BREAKER_KEYS);
    const keys = (key: string) => [...blocks[0].split(`\n${key}:\n`)[1].split(/\n(?=[a-z_]+:)/)[0].matchAll(/^(?: {2}- | {4})([a-z_]+):/gm)].map((match) => match[1]);
    expect(keys('attacks')).toEqual(['target', 'count', 'tried']);
    expect(keys('findings')).toEqual(file.BREAKER_FINDING_KEYS);
  });

  it('inferno-scout command body is identical to the canonical scout agent body', () => {
    const command = readFileSync(path.join(INFERNO, 'commands/inferno-scout.md'), 'utf8');
    const agent = readFileSync(path.join(INFERNO, 'agents/scout/agent.md'), 'utf8');
    expect(stripFrontmatter(command)).toBe(stripFrontmatter(agent));
  });

  it('inferno-cross-check command body is identical to the canonical cross-check agent body', () => {
    const command = readFileSync(path.join(INFERNO, 'commands/inferno-cross-check.md'), 'utf8');
    const agent = readFileSync(path.join(INFERNO, 'agents/cross-check/agent.md'), 'utf8');
    expect(stripFrontmatter(command)).toBe(stripFrontmatter(agent));
  });

  // The cross-check writes the scan's result file with a kind on every line, and the collect refuses a kind it does not know.
  it('the cross-check carries the tools of a judge and teaches exactly the plan-time result and its kinds', () => {
    const cross = readFileSync(path.join(INFERNO, 'commands/inferno-cross-check.md'), 'utf8');
    const tools = (frontmatter(cross).match(/^tools:\s*(.*)$/m)?.[1] ?? '').split(/,\s*/);
    expect(tools.sort()).toEqual(['Bash', 'Glob', 'Grep', 'Read', 'Write']);
    expect(cross).toMatch(/never fix, never edit a tracked file, never commit/);
    const file = require(path.join(INFERNO, 'agents/orchestrator/skills/orchestrate/scripts/run-scan-file.cjs'));
    const blocks = [...cross.matchAll(/```yaml\n([\s\S]*?)```/g)].map((match) => match[1]);
    expect(blocks).toHaveLength(1);
    expect([...blocks[0].matchAll(/^([a-z_]+):/gm)].map((match) => match[1])).toEqual(file.RESULT_KEYS);
    const taught = [...blocks[0].matchAll(/^\s+-?\s*([a-z_]+):/gm)].map((match) => match[1]);
    expect(taught.sort()).toEqual([...file.LINE_KEYS, 'kind'].sort());
    expect([...cross.matchAll(/^- `([a-z_]+)`: /gm)].map((match) => match[1])).toEqual(Object.keys(file.PLAN_KINDS));
    // A claim names headings, and ` #` ends a line of YAML outside quotes.
    expect(blocks[0]).toMatch(/^ {4}claim: ".*"$/m);
    expect(blocks[0]).toMatch(/^ {4}proof: ".*"$/m);
  });

  // The scout reads and writes its dossier alone, and the collect reads exactly the keys it is taught.
  it('the scout carries the tools of a reader and teaches exactly the dossier the collect reads', () => {
    const scout = readFileSync(path.join(INFERNO, 'commands/inferno-scout.md'), 'utf8');
    const tools = (frontmatter(scout).match(/^tools:\s*(.*)$/m)?.[1] ?? '').split(/,\s*/);
    expect(tools.sort()).toEqual(['Bash', 'Glob', 'Grep', 'Read', 'Write']);
    expect(scout).toMatch(/never edit a tracked file, never commit/);
    const file = require(path.join(INFERNO, 'agents/orchestrator/skills/orchestrate/scripts/run-scout-file.cjs'));
    const blocks = [...scout.matchAll(/```yaml\n([\s\S]*?)```/g)].map((match) => match[1]);
    expect(blocks).toHaveLength(1);
    expect([...blocks[0].matchAll(/^([a-z_]+):/gm)].map((match) => match[1])).toEqual([...file.DOSSIER_KEYS, 'unanswered']);
    for (const [key, list] of Object.entries(file.LISTS) as [string, { owes: string[]; place: string | null } | null][]) {
      if (!list) continue;
      const body = blocks[0].split(`\n${key}:\n`)[1].split(/\n(?=[a-z_]+:)/)[0];
      const taught = [...body.matchAll(/^\s+-?\s*([a-z_]+):/gm)].map((match) => match[1]);
      expect(taught, key).toEqual(expect.arrayContaining([...list.owes, ...(list.place ? ['file', 'line'] : [])]));
    }
  });

  // The planner triages before a scout goes out, so a direct build pays for none. An intent's scouts go out once, and the
  // planner that triaged plans from their dossiers. The script holds the order too (run-scout-triage.cjs).
  it('the planner launcher has the statement triaged, sends scouts for an intent alone, and resumes the same planner with their dossiers', () => {
    const launcher = readFileSync(path.join(INFERNO, 'claude/commands/inferno-planner.md'), 'utf8');
    const call = 'node .specsmd/inferno/agents/orchestrator/skills/orchestrate/scripts/run.cjs scout-plan --statement <file> --triage "intent (<letter>)"';
    const steps = [
      'Dispatch one `specsmd-inferno-planner` subagent with the statement verbatim, and after it these words:',
      '> Triage this first, by your own triage section, from the statement, the code map and a few greps, before the grounding pass.',
      '**Scouts go out for a new intent alone,** so only when a lone `Triage: intent` line comes back.',
      call,
      'spawn every one in one message',
      'Resume it with every `dossier` path, named as the dossiers verified against source this session.',
    ].map((step) => launcher.indexOf(step));
    expect(steps).not.toContain(-1);
    expect(steps).toEqual([...steps].sort((one, other) => one - other));
    expect(launcher.split('scout-plan --statement')).toHaveLength(2);
    expect(launcher).toMatch(/return your `Triage:` line alone and stop: .* A direct build, or an item for an intent that stands already, gets no scouts: go on to your handoff\./);
    expect(launcher).toMatch(/Where the call says `no scouts`, .* resume it with the word that no dossier comes and that it reads the code itself/);
    expect(launcher).toMatch(/`split:` line .* the first by the planner you resume and each further one by a fresh planner with the statement, each with the dossiers of its own group/);
    expect(launcher).toMatch(/The scouts go out once per statement: never again for a resumed planner, a `direct:` recipe or a repair/);
    // The triage itself stands in the planner's text alone: the launcher names no criterion of its own.
    expect(launcher).not.toMatch(/\((?:a|c|d|e)\)/);
  });

  // The launcher asks for the triage alone, so the planner's own text has to know that stop: one that follows a text without it
  // plans before any scout went out.
  it('the planner stops at its triage line when its dispatch asks for that alone, and waits for no user', () => {
    const planner = readFileSync(path.join(INFERNO, 'agents/planner/agent.md'), 'utf8');
    const handoff = planner.slice(planner.indexOf('\n## Handoff\n'));
    expect(handoff).toContain('When your dispatch asks for the triage alone, answer a new intent with its `Triage:` line and stop until resumed.');
    expect(frontmatter(planner)).toMatch(/^description: .* and never pauses for the user\.$/m);
    expect(planner).not.toContain('pauses for nobody');
  });

  // Nothing refuses a builder that reads too wide or hands file contents back, so its text is all that holds it.
  it.each(['builder', 'builder-cheap', 'builder-escalate'])('the %s widens its context on evidence alone and keeps what it read to one line', (role) => {
    for (const rel of [`agents/${role}/agent.md`, `commands/inferno-${role}.md`]) {
      const text = readFileSync(path.join(INFERNO, rel), 'utf8');
      const search = text.split('\n## Autonomous search\n')[1].split('\n## ')[0];
      expect(search, rel).toContain('Expand context on implementation evidence, not curiosity.');
      expect(search, rel).toContain('Keep `context_expansion` to one line, never pasted file contents.');
    }
  });

  // The planner launcher lints every captured plan, then cross-checks it before it hands the
  // plan over, on each host by calls that run from the project root.
  it.each([
    ['claude/commands/inferno-planner.md', ''],
    ['codex/skills/specsmd-inferno-planner/SKILL.md', ' --config .specs-inferno/config.codex.yaml'],
  ])('%s lints the plan, then runs the plan-time cross-check', (rel, config) => {
    const text = readFileSync(path.join(INFERNO, rel), 'utf8');
    const lint = `node .specsmd/inferno/agents/orchestrator/skills/orchestrate/scripts/run.cjs plan-lint <intent-id>${config}`;
    const check = `node .specsmd/inferno/agents/orchestrator/skills/orchestrate/scripts/run.cjs scan --plan <intent-id>${config}`;
    expect(text).toContain(lint);
    expect(text).toContain(check);
    expect(text.indexOf(lint)).toBeLessThan(text.indexOf(check));
  });

  // A Codex recovery lands work the branch already holds through integrate on the Codex config.
  // A hand complete-item has no proof and refuses, and a call without --config reads the Claude
  // host's config, so its next printed call dispatches the Claude reviewer.
  it('the Codex recovery step lands landed work through integrate on the Codex config', () => {
    const text = readFileSync(path.join(INFERNO, 'codex/skills/specsmd-inferno/references/procedure.md'), 'utf8');
    const step = text.slice(text.indexOf('4. For recovery'), text.indexOf('5. For a fresh'));
    expect(step).toContain('`run.cjs integrate --item <item-id> --tree <path> --config .specs-inferno/config.codex.yaml`');
    expect(step).not.toContain('complete-item');
  });

  // The reviewer judges and records nothing itself: it may write its review file, and run.cjs
  // commits it. The two file shapes it is taught are exactly the keys the scripts accept.
  it('the reviewer carries the tools of a judge and teaches exactly the review schemas', () => {
    const reviewer = readFileSync(path.join(INFERNO, 'commands/inferno-reviewer.md'), 'utf8');
    const tools = (frontmatter(reviewer).match(/^tools:\s*(.*)$/m)?.[1] ?? '').split(/,\s*/);
    expect(tools.sort()).toEqual(['Bash', 'Glob', 'Grep', 'Read', 'Skill', 'Write']);
    expect(reviewer).toMatch(/never commit/);
    const scripts = path.join(INFERNO, 'agents/orchestrator/skills/orchestrate/scripts');
    const item = require(path.join(scripts, 'run-review-file.cjs'));
    const intent = require(path.join(scripts, 'run-intent-review-file.cjs'));
    const blocks = [...reviewer.matchAll(/```yaml\n([\s\S]*?)```/g)].map((match) => match[1]);
    expect(blocks).toHaveLength(2);
    const top = (block: string) => [...block.matchAll(/^([a-z_]+):/gm)].map((match) => match[1]);
    const nested = (block: string, key: string) => {
      const section = block.split(new RegExp(`^${key}:`, 'm'))[1].split(/^[a-z_]+:/m)[0];
      return [...section.matchAll(/^\s+-?\s*([a-z_]+):/gm)].map((match) => match[1]);
    };
    expect(top(blocks[0])).toEqual(item.ITEM_KEYS);
    expect(nested(blocks[0], 'findings')).toEqual([...item.FINDING_KEYS, 'repeat']);
    // A first item review repeats each criterion's words under `says`; the intent review may.
    expect(nested(blocks[0], 'mutants')).toEqual(item.ITEM_MUTANT_KEYS);
    expect(nested(blocks[0], 'pins')).toEqual(item.ITEM_PIN_KEYS);
    // The reviewer never writes `deferred`: only the orchestrator's defer-finding does. `moved`, the
    // rare repair of a mutant an older review numbered wrong, is taught by the refusal that meets it, and
    // `notes`, which only an intent under the new rules has, by the dispatch that names them (run-review-notes.cjs).
    expect(top(blocks[1])).toEqual(intent.INTENT_KEYS.filter((key: string) => !['deferred', 'moved', 'notes'].includes(key)));
    expect(nested(blocks[1], 'criteria')).toEqual([...intent.CRITERION_KEYS, 'evidence', 'at']);
    expect(nested(blocks[1], 'findings')).toEqual([...item.FINDING_KEYS, 'owner']);
    expect(nested(blocks[1], 'scanner')).toEqual(intent.SCANNER_KEYS);
    expect(nested(blocks[1], 'mutants')).toEqual(item.MUTANT_KEYS);
    expect(nested(blocks[1], 'pins')).toEqual(item.PIN_KEYS);
    expect(nested(blocks[1], 'withdrawn')).toEqual([...item.MUTANT_KEYS, 'reason']);
  });

  // The item review's dispatch names under `proof` what verify-item ran (run-review-dispatch.cjs). The
  // reviewer reads it and never reruns the item's checks, a test the proof lists as changed
  // needs a criterion, and what is no coverage is Turbo's list. On Codex the skill reads the
  // same body, and its own rule says the same.
  it.each(['agents/reviewer/agent.md', 'commands/inferno-reviewer.md'])('%s reads the proof and never reruns the item checks', (rel) => {
    const text = readFileSync(path.join(INFERNO, rel), 'utf8');
    for (const sentence of [
      "Read the `proof` of the item's checks and never rerun them; on one doubt, run one narrow test.",
      '`passed: false` is a `blocker`, except when the dispatch has a `red in the proof` line: then judge each red it names.',
      'Without a `proof` or a `green` line that shows it, run each test narrowly: one file or test name.',
      'A criterion is unproven without a test, or when its test does not assert what the criterion says, asserts only the fixture it built, ' +
        'is skipped or `todo`, asserts nothing, promises in its name more than its body checks, computes its expected value the way the code ' +
        "does, or mocks the unit under test or an earlier item's code.",
      "7. **Changed tests.** A test the proof's `tests_changed` lists as `modified` or `deleted` needs a criterion that changes the behaviour " +
        'it checked, or it is `major`: a test bent to fit the code.',
    ]) expect(text).toContain(sentence);
    expect(text).not.toMatch(/run the thing|find the test that proves it and run it/);
    const review = readFileSync(path.join(INFERNO, 'agents/orchestrator/skills/orchestrate/scripts/run-review-dispatch.cjs'), 'utf8');
    expect(review).toContain('`  proof ${named}`');
  });

  // Both reviewers read beside the checks integrate runs on the same tree, so a line broken there by
  // hand voids those checks or becomes a proof of bytes they never read. The runner makes and removes
  // the copy each one works in (run-review-copy.cjs), so no text tells a reviewer to.
  it.each([
    'agents/reviewer/agent.md',
    'commands/inferno-reviewer.md',
    'agents/reviewer-quality/agent.md',
    'commands/inferno-reviewer-quality.md',
  ])('%s reads, breaks and runs in the copy its dispatch names, and writes nothing in the intent tree but its review file', (rel) => {
    const text = readFileSync(path.join(INFERNO, rel), 'utf8');
    for (const sentence of [
      "The dispatch's `copy` is the one tree you read, break and run in; on `copy none`, do what that line says.",
      'In the intent tree you write the review file at `write` and nothing else, not for a moment, since the checks of this commit may be running there.',
      '`run.cjs review` validates, records and commits that file, and removes the copy it made.',
      'With an earlier review, the dispatch names it under `previous`',
    ]) expect(text).toContain(sentence);
    expect(text).not.toMatch(/git worktree|in the worktree|names the worktree|--tree <tree>|on this tree/);
    const copy = readFileSync(path.join(INFERNO, 'agents/orchestrator/skills/orchestrate/scripts/run-review-copy.cjs'), 'utf8');
    expect(copy).toContain('`  copy none: ${');
    expect(copy).toContain('`  copy ${dir}: read, break and run in this folder alone');
  });

  it.each([
    'codex/skills/specsmd-inferno-reviewer/SKILL.md',
    'codex/skills/specsmd-inferno-reviewer-quality/SKILL.md',
  ])("%s runs its commands in the dispatch's copy and stops without its line", (rel) => {
    const text = readFileSync(path.join(INFERNO, rel), 'utf8');
    expect(text).toContain("read and search files and run commands in the dispatch's `copy`, and write the review file at `write`.");
    expect(text).toMatch(/If the dispatch lacks the (?:mode, the )?range, the `copy` line or the `write` line, report what is missing and stop\./);
    expect(text).not.toMatch(/worktree/);
  });

  // A criterion whose test pins reader-facing copy verbatim is held by a pin the reviewer read, which
  // the runner checks (run-review-pins.cjs); every other criterion with a test keeps its mutant.
  it.each(['agents/reviewer/agent.md', 'commands/inferno-reviewer.md'])('%s holds a literal pin of copy by reading it', (rel) => {
    const text = readFileSync(path.join(INFERNO, rel), 'utf8');
    for (const sentence of [
      'A criterion whose test pins reader-facing copy verbatim gets no mutant: read the pin and list it under `pins`; the runner checks its text.',
      'A pattern, a count or a computed value keeps its mutant.',
      'Every criterion with a test needs a caught mutant or a checked pin, in its item review or the intent review.',
      // An item's delta review proposes where its fix worked and withdraws a survivor filed by mistake (row 0bt).
      "In item mode propose one new mutant for each criterion whose code the range changed, with its number and opening words from the spec: " +
        "on a line of that range's diff, or on the line a finding of the last review names when the fix answered it with a test alone. " +
        'Propose no other mutant and no pin and leave both out, except',
      "A survivor whose criterion's command should not read the line it breaks was filed by mistake: copy it under `withdrawn`, with a reason that " +
        'names the criterion whose test catches it. A survivor whose command should read its line is a gap in that command, never a withdrawal.',
      'Propose a mutant or a pin as in item mode',
    ]) expect(text).toContain(sentence);
    expect(text).not.toMatch(/needs a caught mutant, in its item review/);
  });

  // The record runs a test on the tree as it is before its mutant (run-mutate-check.cjs redAsIs), and a
  // delta review may answer a mutant read without a verdict or give a carried one another test
  // (run-review-mutants.cjs answersOf and retest), and nothing else beside the new ones where its fix worked.
  it.each(['agents/reviewer/agent.md', 'commands/inferno-reviewer.md'])('%s says what caught means and which mutant a delta review may write', (rel) => {
    const text = readFileSync(path.join(INFERNO, rel), 'utf8');
    for (const sentence of [
      'Each test runs once on the tree as it is first, so `caught: yes` means green there and red on the mutant.',
      'leave both out, except a mutant to answer one the record names as read without a verdict (`caught: none`): the runner carries',
      "When the fix renamed or moved a case that a carried mutant's `test` selects, caught or not, write that entry again with only `test` changed.",
    ]) expect(text).toContain(sentence);
  });

  // Each host's wizard names the same keys, with what the scripts do with them.
  it.each([
    'commands/inferno-config.md',
    'codex/skills/specsmd-inferno-config/references/procedure.md',
  ])('%s names the keys of a fold ship answers, a wait line, a run of no test and a killed run', (rel) => {
    const text = readFileSync(path.join(INFERNO, rel), 'utf8');
    for (const key of ['verification.ship_runs', 'verification.waited', 'verification.rewrites', 'mutate.no_tests']) {
      expect(text.split(`\`${key}\``), key).toHaveLength(2);
    }
    for (const sentence of [
      'hen the base brought in only such paths since the gate and left no lane or review owed, ship runs the finalize commands that fold ' +
        'left without a proof, in place of a new gate round',
      "the runner's journal keeps up to three matching lines per check",
      'when its filter selected no test and it exits 0 all the same, so such a mutant reads no verdict',
      'it must exit 137 when the test machine ended a process of the run, since only it can see that',
    ]) expect(text).toContain(sentence);
  });

  it('the Codex reviewer skill proposes pins beside mutants', () => {
    const skill = readFileSync(path.join(INFERNO, 'codex/skills/specsmd-inferno-reviewer/SKILL.md'), 'utf8');
    expect(skill).toContain('you propose mutants and pins; the runner runs or checks them on record.');
  });

  it('the Codex reviewer skill never reruns the proof checks', () => {
    const skill = readFileSync(path.join(INFERNO, 'codex/skills/specsmd-inferno-reviewer/SKILL.md'), 'utf8');
    expect(skill).toContain("Never rerun the proof's checks or break a line yourself");
    expect(skill).not.toContain('Run every test narrowly');
    expect(skill).toContain('Read `.specsmd/inferno/agents/reviewer/agent.md` completely and follow it verbatim');
  });

  // The oracle exists to end postponement: it returns one decision, never a menu,
  // and only one of the four verdicts.
  it('the oracle result contract names exactly the four verdicts', () => {
    const agent = readFileSync(path.join(INFERNO, 'agents/oracle/agent.md'), 'utf8');
    expect(agent).toMatch(/verdict: decide \| defect \| user \| blocked/);
  });

  // The oracle runs on the frontier tier, so it starts where the run itself hands over the question. A doubt
  // of the session is its own call, and no description invites a session that runs no intent (2026-12-25).
  describe('the oracle starts only where a run hands over the question', () => {
    const text = (rel: string) => readFileSync(path.join(INFERNO, rel), 'utf8');
    const orchestrator = text('agents/orchestrator/agent.md');
    const oracle = orchestrator.match(/^## The oracle\n[\s\S]*?(?=^## )/m)?.[0] ?? '';

    it('the trigger names the three places the question comes from, and no doubt of the session', () => {
      const trigger = oracle.split('\n').find((line) => line.startsWith('**Trigger.**')) ?? '';
      const places = ['a builder\'s `notes` starting `oracle:`', 'a planner\'s `oracle:` block', 'a `run.cjs` line that names the oracle'];
      for (const place of places) expect(trigger, place).toContain(place);
      expect(trigger).toMatch(/^\*\*Trigger\.\*\* Only these: .* Any other defect is a correction\.$/);
      expect(trigger).not.toMatch(/your call|left open|contradict|no obvious fix/);
      expect(oracle).toMatch(/Ask `specsmd-inferno-oracle` only where the run hands you the question/);
      expect(oracle).not.toMatch(/Otherwise ask/);
    });

    it('the lines the trigger quotes are the ones the runner prints', () => {
      const script = (name: string) => path.join(INFERNO, 'agents/orchestrator/skills/orchestrate/scripts', name);
      const { nextLine } = require(script('run-review-ladder.cjs'));
      expect(nextLine('a-one', { review: 'fix', review_weight: 'repeat' }, {})).toMatch(/^next oracle /);
      expect(readFileSync(script('run-review.cjs'), 'utf8')).toContain('`ORACLE ${finding.id}: ');
      expect(oracle).toContain('(`next oracle`, `ORACLE {finding}`)');
      // What a plan's last check leaves open is the planner's: no line of the script names the oracle to the session but for its block.
      expect(readFileSync(script('run-scan-plan.cjs'), 'utf8')).toContain('returns an `oracle:` block for one it cannot');
      expect(oracle).toContain('a planner\'s `oracle:` block');
    });

    it('no other line of the orchestrator sends a call there, and each says who decides', () => {
      const outside = orchestrator.replace(oracle, '');
      expect(outside.length).toBeLessThan(orchestrator.length);
      expect(outside.split('\n').filter((line) => /\bto the oracle\b|before the ladder in The oracle/.test(line))).toEqual([]);
      for (const words of [
        '- NEVER guess a judgment call or hand one to the user: decide it from what you read or measured.',
        'A baseline that refuses starts no builder: decide from what you measured whether the item falls or what it becomes, ' +
          'and hold an undecided one as after a refused third ask.',
        'is no fault of the builder: its review\'s `ORACLE` line sends it on.',
        'Of two defensible answers, send the best grounded one as your decision.',
      ]) expect(outside).toContain(words);
      expect(oracle).toContain('Decide a judgment call yourself, from spec, code, primary sources and what you measured, ' +
        'and write your reading with its evidence into the item\'s commit message.');
    });

    it.each(['commands/inferno-oracle.md', 'agents/oracle/agent.md'])('%s says when it is asked, and invites no session', (rel) => {
      const description = frontmatter(text(rel)).match(/^description:.*$/m)?.[0] ?? '';
      expect(description).toMatch(/only when an INFERNO run hands (?:it )?over/);
      expect(description).toMatch(/when the user asks for (?:this agent|it) by name/);
      expect(description).not.toMatch(/session/);
      expect(stripFrontmatter(text(rel))).not.toMatch(/plain session|session that hit a judgment call/);
    });

    it('the README row and the launcher say the same', () => {
      const row = text('README.md').split('\n').find((line) => line.startsWith('| `specsmd-inferno-oracle` |')) ?? '';
      const target = text('commands/inferno.md').split('\n').find((line) => line.startsWith('- **Oracle**')) ?? '';
      for (const line of [row, target]) {
        expect(line).toMatch(/only for a question the run hands over/);
        expect(line).not.toMatch(/session|could not decide/);
      }
    });
  });

  // One red test fits one case, and a kind that came back needs a rule proven over all its cases (2026-12-24).
  it('the oracle answers a finding that came back with the rule that ends its kind and the set that proves it', () => {
    const agent = readFileSync(path.join(INFERNO, 'agents/oracle/agent.md'), 'utf8');
    const section = agent.match(/^## A finding that came back\n([\s\S]*?)^## /m)?.[1] ?? '';
    expect(section).toMatch(/Build the set from the rule, never from the findings/);
    expect(section).toMatch(/A clause without a row is a hole/);
    expect(section).toMatch(/The set binds the builder's proof and never the reviewer/);
    expect(agent).toMatch(/^ {2}set: only when a finding came back or the item missed its reviews: /m);
    expect(section).toMatch(/A reason nobody tried to break is a hole/);
    expect(section).toMatch(/each finding so far is a row that is red on the code its review read/);
    expect(section).toMatch(/Word it as what is let in, read that from the program that writes the text/);
  });

  // A proof that rests on a guess about another system, or on a double that answers every call, proves nothing.
  it.each(['agents/oracle/agent.md', 'commands/inferno-oracle.md'])('%s has an outside value read where it comes from, and a double refuse a call it does not know', (file) => {
    const text = readFileSync(path.join(INFERNO, file), 'utf8');
    expect(text).toMatch(/^- \*\*From outside\.\*\* .*is read there: in a real answer, or in that system's source\./m);
    expect(text).toMatch(/^- \*\*Stand-ins\.\*\* .*fails the row on any other\./m);
    expect(text).toMatch(/^ {2}set: .*each value from outside with the place you read it/m);
  });

  // A set drawn from where the rule already looks lacks what comes from elsewhere, and whoever no call or line brings to the rule.
  it.each(['agents/oracle/agent.md', 'commands/inferno-oracle.md'])('%s has the set name every source the rule picks from and the way in for each event', (file) => {
    const text = readFileSync(path.join(INFERNO, file), 'utf8');
    expect(text).toMatch(/^- \*\*Every source\.\*\* .*also one the rule cannot see from where it looks\./m);
    expect(text).toMatch(/^- \*\*The way in\.\*\* .*An event with no way in is a hole\./m);
    expect(text).toMatch(/That the rule does not see a case is no reason to leave it out\./);
    expect(text).toMatch(/^ {2}set: .*the search that found its sources/m);
  });

  // A cause ask wants one file left in the asker's tree, and the closed form of an item binds its reviewer, where the set never does.
  it.each(['agents/oracle/agent.md', 'commands/inferno-oracle.md'])('%s lets one file stand in the tree and says of one thing that it binds the reviewer', (file) => {
    const lines = readFileSync(path.join(INFERNO, file), 'utf8').split('\n');
    const fence = lines.find((line) => line.startsWith('- NEVER edit a tracked file')) ?? '';
    expect(fence).toContain('`git status` in the asker\'s tree is the same after you as before, but for the file a cause ask\'s `write` line names, which you write by a command.');
    expect(lines.find((line) => line.startsWith('A question that asks for the cause')) ?? '').toContain('the one file its `write` line names, untracked and left in place');
    const binds = lines.find((line) => line.includes('binds the builder\'s proof')) ?? '';
    expect(binds).toContain('The set binds the builder\'s proof and never the reviewer: ');
    expect(binds).toContain('What binds the reviewer too is the `## Closed form` of an item that has one, or whose ask names one: ');
    expect(binds).not.toMatch(/binds both/);
  });

  // It never edits: a fix-now block goes to the builder tier, after the oracle's
  // decision when the block says hard (2026-09-10). No editing tool is on the
  // list, and the constraint fences the rest.
  it('the oracle command carries no editing tool and the constraint that fences it', () => {
    const oracle = readFileSync(path.join(INFERNO, 'commands/inferno-oracle.md'), 'utf8');
    const tools = frontmatter(oracle).match(/^tools:.*$/m)?.[0] ?? '';
    expect(tools).toMatch(/\bRead\b/);
    expect(tools).not.toMatch(/\b(Write|Edit|MultiEdit)\b/);
    expect(oracle).toMatch(/NEVER edit a tracked file, NEVER commit/);
    expect(oracle).toMatch(/## Who builds/);
    expect(oracle).not.toMatch(/## When you build/);
  });

  it.each([
    ['commands/inferno-planner.md', 'claude-opus-5-6', 'xhigh'],
    ['commands/inferno-builder.md', 'claude-opus-5-6', 'high'],
    ['commands/inferno-builder-cheap.md', 'claude-sonnet-5-6', 'high'],
    ['commands/inferno-builder-escalate.md', 'claude-opus-5-6', 'xhigh'],
    ['commands/inferno-config.md', 'claude-sonnet-5-6', 'high'],
    ['commands/inferno-oracle.md', 'claude-opus-5-6', 'xhigh'],
    ['agents/planner/agent.md', 'claude-opus-5-6', 'xhigh'],
    ['agents/builder/agent.md', 'claude-opus-5-6', 'high'],
    ['agents/builder-cheap/agent.md', 'claude-sonnet-5-6', 'high'],
    ['agents/builder-escalate/agent.md', 'claude-opus-5-6', 'xhigh'],
    ['agents/oracle/agent.md', 'claude-opus-5-6', 'xhigh'],
    ['commands/inferno-reviewer.md', 'claude-opus-5-6', 'xhigh'],
    ['agents/reviewer/agent.md', 'claude-opus-5-6', 'xhigh'],
    ['commands/inferno-reviewer-quality.md', 'claude-opus-5-6', 'high'],
    ['agents/reviewer-quality/agent.md', 'claude-opus-5-6', 'high'],
    ['commands/inferno-scanner.md', 'claude-opus-5-6', 'high'],
    ['agents/scanner/agent.md', 'claude-opus-5-6', 'high'],
    ['commands/inferno-breaker.md', 'claude-opus-5-6', 'high'],
    ['agents/breaker/agent.md', 'claude-opus-5-6', 'high'],
    ['commands/inferno-scout.md', 'claude-opus-5-5', 'high'],
    ['agents/scout/agent.md', 'claude-opus-5-5', 'high'],
    ['commands/inferno-cross-check.md', 'claude-opus-5-5', 'xhigh'],
    ['agents/cross-check/agent.md', 'claude-opus-5-5', 'xhigh'],
  ])('%s pins model %s at effort %s', (rel, model, level) => {
    const fm = frontmatter(readFileSync(path.join(INFERNO, rel), 'utf8'));
    expect(fm).toMatch(new RegExp(`^model:\\s*${model}\\s*$`, 'm'));
    expect(fm).toMatch(new RegExp(`^effort:\\s*${level}\\s*$`, 'm'));
  });

  // A host's pin reaches a role's frontmatter alone, so a text left on an older model stays wrong there.
  // The roles that read before and beside the planner run on the Opus before it, by the owner's choice of 2027-01-01:
  // their own files and each line that names one of them hold that model, and every other text the one model.
  const EARLIER_OPUS = /^(?:agents|commands)\/(?:inferno-)?(?:scout|cross-check)(?:\/agent)?\.md$/;
  const NAMES_EARLIER = /\b(?:scout|cross-check)\b/;
  it.each([
    ['Opus', 'claude-opus-5-6'],
    ['Sonnet', 'claude-sonnet-5-6'],
  ])('names one %s model, in every pin and in every text', (family, model) => {
    const id = `claude-${family.toLowerCase()}-`;
    const named = new RegExp(`${id}\\d+(?:-\\d+)*|${family} \\d+(?:\\.\\d+)*`, 'g');
    const names = new Set<string>();
    const earlier = new Set<string>();
    for (const file of readdirSync(INFERNO, { recursive: true, encoding: 'utf8' }) as string[]) {
      if (!statSync(path.join(INFERNO, file)).isFile()) continue;
      for (const line of readFileSync(path.join(INFERNO, file), 'utf8').split('\n')) {
        const own = family === 'Opus' && (EARLIER_OPUS.test(file) || NAMES_EARLIER.test(line)) ? earlier : names;
        for (const [name] of line.matchAll(named)) own.add(name.replace(`${family} `, id).replace(/\./g, '-'));
      }
    }
    expect([...names]).toEqual([model]);
    expect([...earlier]).toEqual(family === 'Opus' ? ['claude-opus-5-5'] : []);
  });

  // The orchestrator is the main thread: it inherits the session's model and
  // effort, so pinning either one here would override the user's own session.
  it.each(['commands/inferno.md', 'agents/orchestrator/agent.md', 'claude/commands/inferno-planner.md'])(
    '%s pins neither model nor effort',
    (rel) => {
      const fm = frontmatter(readFileSync(path.join(INFERNO, rel), 'utf8'));
      expect(fm).not.toMatch(/^model:/m);
      expect(fm).not.toMatch(/^effort:/m);
    }
  );

  // A judgment call a builder cannot decide, and would otherwise park as a "residual" or hand to
  // the user as "your call", comes back as a question the orchestrator passes on to the oracle.
  it('the builder hands a judgment call back and the orchestrator passes it on to the oracle', () => {
    const orchestrator = readFileSync(path.join(INFERNO, 'agents/orchestrator/agent.md'), 'utf8');
    expect(orchestrator).toMatch(/<oracle critical="true">/);
    expect(orchestrator).toMatch(/specsmd-inferno-oracle/);
    expect(orchestrator).toMatch(/`notes` starting `oracle:`/);

    const builder = readFileSync(path.join(INFERNO, 'agents/builder/agent.md'), 'utf8');
    expect(builder).toMatch(/## The oracle/);
    expect(builder).toMatch(/`notes` starting `oracle:`/);
    expect(builder).not.toMatch(/yours to decide/);
  });

  // A headless run ends with its turn, and a background tool call ends with it, gate and
  // all (2026-09-03). The gate is its own process and the orchestrator blocks on it.
  it('the orchestrator waits for the gate through gate --detach and gate --wait', () => {
    const orchestrator = readFileSync(path.join(INFERNO, 'agents/orchestrator/agent.md'), 'utf8');
    expect(orchestrator).toMatch(/gate --tree \{path\} --detach/);
    expect(orchestrator).toMatch(/gate --tree \{path\} --wait/);
    expect(orchestrator).toMatch(/first folds the base branch in, so the tree it proves is the tree ship merges/);
    expect(orchestrator).not.toMatch(/background task that notifies/);
    expect(orchestrator).toMatch(/In a headless run \(`INFERNO_AUTORUN=1`\) launch nothing/);
  });

  it('Claude config defaults use only the requested exact model IDs', () => {
    const config = readFileSync(
      path.join(INFERNO, 'agents/orchestrator/config.example.yaml'),
      'utf8'
    );
    expect(config).toMatch(/^\s*strong:\s*claude-opus-5-6\b/m);
    expect(config).toMatch(/^\s*cheap:\s*claude-sonnet-5-6\b/m);
    // Every scan and review runs on Opus 5.6, never on Sonnet (the owner's decision of 2026-10-25).
    expect(config).toMatch(/^review:\s*\n\s*model:\s*claude-opus-5-6\b/m);
    expect(config).toMatch(/^scan:\s*\n\s*model:\s*claude-opus-5-6\b/m);
    expect(config).toMatch(/^#\s*scanner:\s*\{model:\s*claude-opus-5-6, effort:\s*high\}/m);
    expect(config).toMatch(/^#\s*breaker:\s*\{model:\s*claude-opus-5-6, effort:\s*high\}/m);
    expect(config).toMatch(/^#\s*scout:\s*\{model:\s*claude-opus-5-5, effort:\s*high\}/m);
    // No run dispatches a tester, so the example offers no tester tier.
    expect(config).not.toMatch(/^\s*tester(?:_high)?:/m);
    // The planner writes its own work items, so the scribe tier is gone.
    expect(config).not.toMatch(/^\s*writer:/m);
    expect(config).not.toMatch(/gpt[- ]?5(?:\.| )?5|gpt-5\.6/i);
  });

  // Which test trees a project has is host knowledge, so the planner reads them from config.
  it.each([
    'agents/planner/agent.md',
    'commands/inferno-planner.md',
    'codex/skills/specsmd-inferno-planner/references/procedure.md',
  ])('%s takes its blast-radius test trees from planner.test_trees', (rel) => {
    const text = readFileSync(path.join(INFERNO, rel), 'utf8');
    expect(text).toMatch(/`planner\.test_trees`/);
    expect(text).not.toMatch(/#\[cfg\(test\)\]/);
  });

  // A repair that fixes only the line a cross-check GAP names leaves the rest of its class for the
  // next round, so every planner text sweeps each consumer before it returns a plan or a repair.
  it.each([
    'agents/planner/agent.md',
    'commands/inferno-planner.md',
    'codex/skills/specsmd-inferno-planner/references/procedure.md',
  ])('%s sweeps every consumer over the whole tree and repairs a GAP as a class', (rel) => {
    const text = readFileSync(path.join(INFERNO, rel), 'utf8');
    expect(text).toMatch(/before you return a plan or a repair/i);
    expect(text).toMatch(/exact identifier/);
    expect(text).toMatch(/whole tree/);
    for (const consumer of ['fixtures', 'seeds', 'e2e', 'integration', 'dev bridges', 'generated mirrors', 'scripts']) {
      expect(text, consumer).toContain(consumer);
    }
    expect(text).toMatch(/production caller/);
    expect(text).toMatch(/GAP is a class/);
    expect(text).toMatch(/cross-check GAP names one instance/);
    expect(text).toMatch(/Test plumbing is never chased/);
  });

  // No script sees that a sentence promises its value at a later moment, so the cross-check is asked for the line that says where it is
  // kept, and the planner writes that line as plan lint reads it.
  it('a value promised at a later moment names where it is kept: the planner writes the line and the cross-check asks for it', () => {
    const { ALSO } = require(path.join(INFERNO, 'agents/orchestrator/skills/orchestrate/scripts/run-scan-plan.cjs')) as { ALSO: { gap: string[] } };
    const [asked, ...more] = ALSO.gap.filter((text) => text.startsWith('a criterion that promises a value or a sentence at a later moment'));
    expect(more).toEqual([]);
    for (const words of ['says it again after a second import', 'a retry', 'a restart', 'on another screen', 'in an export', 'no line Kept: under it', 'stored rows alone', 'the value is absent then, and what shows instead, owes none']) expect(asked).toContain(words);
    expect(ALSO.gap.some((text) => text.startsWith('a Kept: line that names a column no item writes'))).toBe(true);
    for (const rel of ['agents/planner/agent.md', 'commands/inferno-planner.md']) {
      const [criteria] = readFileSync(path.join(INFERNO, rel), 'utf8').split('\n').filter((line) => line.startsWith('**Acceptance criteria and test placement.**'));
      expect(criteria, rel).toContain('A value promised at a later moment (a retry, a second import, another screen) has its own line under the criterion, `Kept: <table>.<column>` or a sum over such columns; ' +
        'where nothing keeps it, the criterion says it is absent then, and what shows.');
    }
  });

  // Nor does one see that a closed set mirrors the code. A finding that a guard could be stronger is a note without a run, and what the intent
  // review leaves of it is read where the next item on its facts is planned.
  it('a set that mirrors the code carries its command, and a finding on the strength of a guard its run: each role says so once', () => {
    const { ALSO } = require(path.join(INFERNO, 'agents/orchestrator/skills/orchestrate/scripts/run-scan-plan.cjs')) as { ALSO: { gap: string[] } };
    const [asked, ...more] = ALSO.gap.filter((text) => text.startsWith('a closed set in a criterion whose entries all name code or schema'));
    expect(more).toEqual([]);
    for (const words of ['the types a value may hold', 'the columns a reader may touch', 'the members behind a name', 'no line Derived: under it', 'typed with the source of each entry, and owes none']) expect(asked).toContain(words);
    for (const rel of ['agents/planner/agent.md', 'commands/inferno-planner.md']) {
      const text = readFileSync(path.join(INFERNO, rel), 'utf8');
      const [criteria] = text.split('\n').filter((line) => line.startsWith('**Acceptance criteria and test placement.**'));
      expect(criteria, rel).toContain('A closed set that mirrors code or schema has one too, `Derived:` and, in a code span, the command that prints it: its test derives it too. A decided set stays typed, with sources.');
      expect(text, rel).toMatch(/and the config's `review\.follow_ups` file for every path the intent will own; .*, and an open follow-up on its facts becomes a criterion\./);
    }
    for (const rel of ['agents/reviewer/agent.md', 'commands/inferno-reviewer.md', 'agents/reviewer-quality/agent.md', 'commands/inferno-reviewer-quality.md']) {
      // Behind the sentence on the `ground` lines, which an intent of the old rules prints none of.
      const sentence = 'what goes under `notes` instead. There a finding that asks only for a stronger guard carries `guard: true` and, under `run`, the wrong state your run showed it lets through; without that run it is such a note';
      expect(readFileSync(path.join(INFERNO, rel), 'utf8').split(`${sentence}${rel.includes('quality') ? '.' : ', and in intent mode a `minor`.'}`), rel).toHaveLength(2);
    }
  });

  // verify-item refuses a test or an assertion that is gone without a name, so its builder is told to write one and its reader to open it.
  it('every builder names what holds the case of a test it took out, and the contract reviewer opens that test first', () => {
    for (const role of ['builder', 'builder-cheap', 'builder-escalate']) {
      for (const rel of [`agents/${role}/agent.md`, `commands/inferno-${role}.md`]) {
        const [rules] = readFileSync(path.join(INFERNO, rel), 'utf8').split('\n').filter((line) => line.startsWith('Where your dispatch says `rules: <version>`, five things hold too.'));
        expect(rules, rel).toContain('Each test or assertion you take out owes a line in `notes`, `removed <file>: <title>[ | <assertion>] ->` with the `<file>: <title>` that holds its case now, the spec row that left, or the criterion that ended it.');
      }
    }
    expect(readFileSync(path.join(INFERNO, 'agents/orchestrator/agent.md'), 'utf8')).toContain('for each `ready` item before verify-item, its notes\' `removed` lines as `--removed` JSON.');
    for (const rel of ['agents/reviewer/agent.md', 'commands/inferno-reviewer.md']) {
      const [rule] = readFileSync(path.join(INFERNO, rel), 'utf8').split('\n').filter((line) => line.startsWith('7. **Changed tests.**'));
      expect(rule, rel).toContain('Read the `removed` lines of your dispatch first: each names the test that holds the case now, or the row or criterion that ended it. Open that test:');
    }
  });

  // The scripts read the facts of a criterion from its mark alone, so the mark the planner is shown is one they take. A
  // correction closes the sentence a finding names, so every builder is told to give the rule behind it one place first. Both say the
  // four rules on facts: the whole product over what the code reads, the source that wins, the closed guard and the one owner.
  it('the planner marks a criterion over facts as the scripts read it, and planner and builders say the four rules on facts', () => {
    const { factsIn } = require(path.join(INFERNO, 'agents/orchestrator/skills/orchestrate/scripts/run-facts.cjs'));
    for (const rel of ['agents/planner/agent.md', 'commands/inferno-planner.md', 'agents/planner/templates/work-item.md.hbs']) {
      const [mark] = /\(facts: order[^()]*\)/.exec(readFileSync(path.join(INFERNO, rel), 'utf8')) || [];
      expect(factsIn(`\n## Acceptance Criteria\n\n- [ ] The page says it ${mark}\n`), rel).toEqual([expect.objectContaining({
        criterion: 1, problem: null, facts: [{ name: 'order.paid', values: ['yes', 'no', 'failed'] }, { name: 'parcel.status', values: rel.endsWith('.hbs') ? ['packed', 'sent', 'absent'] : ['sent', 'absent'] }],
      })]);
    }
    for (const rel of ['agents/planner/agent.md', 'commands/inferno-planner.md']) {
      const [criteria] = readFileSync(path.join(INFERNO, rel), 'utf8').split('\n').filter((line) => line.startsWith('**Acceptance criteria and test placement.**'));
      for (const sentence of [
        'Its test builds every combination, red on one without an outcome and on a read outside them.',
        'Where two sources answer one, a sentence says which wins and what holds when it is absent or fails.',
        'A guard lists what may be read or shown, never what may not.',
        'A rule over them in several files gets one owner.',
      ]) expect(criteria, rel).toContain(sentence);
    }
    for (const role of ['builder', 'builder-cheap', 'builder-escalate']) {
      for (const rel of [`agents/${role}/agent.md`, `commands/inferno-${role}.md`]) {
        // A paragraph of its own: every builder holds to them, and not only the one of an item that came back twice.
        const [facts] = readFileSync(path.join(INFERNO, rel), 'utf8').split('\n').filter((line) => line.startsWith('Where your dispatch says `rules: <version>`, five things hold too.'));
        for (const sentence of [
          'Where your dispatch says `rules: <version>`, five things hold too. A test over inputs the code combines builds every combination of their values, absent and failed too, and is red on a read outside them.',
          "A fact two sources answer follows the plan's sentence on which wins, and without one is a judgment call.",
          'A guard lists what may be read or shown, never what may not.',
          'A rule over the same facts in several files moves to one owner before its fix.',
        ]) expect(facts, rel).toContain(sentence);
      }
    }
  });

  // An item without an end holds up what it is packed with, and a split inside an item makes its review larger. So both stand
  // alone in the plan, and the merge of a serial chain leaves the split as it is.
  it.each(['agents/planner/agent.md', 'commands/inferno-planner.md'])('%s plans an open part, and the split of a file at the ceiling, as an item of its own', (rel) => {
    const paragraphs = readFileSync(path.join(INFERNO, rel), 'utf8').split('\n\n');
    const [form] = paragraphs.filter((text) => text.startsWith('**A promise without an end gets a closed form.**'));
    expect(form).toContain('Any other value owes `## Closed form`, whose fields plan lint names, and is an item of its own wherever the rest can be finished without it.');
    const [size] = paragraphs.filter((text) => text.startsWith('**Size both ways.**'));
    expect(size).toContain('**A ceiling file is split by a small item of its own, planned before the first item that adds to it** and named in its `depends_on`, ' +
      'with the new module paths in the split\'s `ownership.editable`. The merge of adjacent steps never folds that split item into the next one.');
    expect(paragraphs.join('\n')).not.toContain('by the first item that touches it');
  });

  // A success criterion needs an instrument, and a look has none: its route is a case for the tester. The rule on the look of an
  // item's criterion says something else, so it cannot stand for this one.
  it.each(['agents/planner/agent.md', 'commands/inferno-planner.md'])('%s sends a success criterion judged by looking to the tester', (rel) => {
    const [criteria] = readFileSync(path.join(INFERNO, rel), 'utf8').split('\n').filter((line) => line.startsWith('5. **Success criteria are measured and numbered.**'));
    expect(criteria).toContain('names its instrument and the value it must show when the intent is done, and the Item Map names the items delivering it; ' +
      'one a person would judge by looking is a case for the tester.');
  });

  // The owner reads what an intent is for in the handoff, in the brief's own words, and nobody judges the work by it.
  it.each(['agents/planner/agent.md', 'commands/inferno-planner.md'])('%s opens an intent with a story, and hands it over under its first line', (rel) => {
    const text = readFileSync(path.join(INFERNO, rel), 'utf8');
    expect(text).toContain('The Goal is a story of at most four plain sentences: who, what they do, what they then see, who suffers when it goes wrong.');
    expect(text).toMatch(/^Intent PLANNED <intent-id>\nStory: <the brief's Goal>\nLook: /m);
    const brief = readFileSync(path.join(INFERNO, 'agents/planner/templates/brief.md.hbs'), 'utf8');
    const [, comment] = /^## Goal\n\n\{\{!-- (goal: .*?) --\}\}\n\{\{goal\}\}\n\n## Users$/m.exec(brief) || [];
    for (const says of ['at most four', 'no file name', 'No reviewer judges the work by it']) expect(comment, says).toContain(says);
  });

  // The plan of a new intent split the file before the item, and the dispatch of its builder says so by the line dispatch-log
  // prints for it. Without that line, in an older intent or a direct build, the item splits the file itself, as it did. The
  // spec does not tell them apart: an item appended to an older intent carries every key of today.
  it.each(['builder', 'builder-cheap', 'builder-escalate'].flatMap((role) => [`agents/${role}/agent.md`, `commands/inferno-${role}.md`]))(
    '%s splits a file it took over the cap, and one at the ceiling unless its dispatch names the new rules', (rel) => {
      const text = readFileSync(path.join(INFERNO, rel), 'utf8');
      const [cap] = text.split('\n').filter((line) => line.startsWith('When the project enforces a per-file line cap'));
      expect(cap).toContain('Any file you touched that it reports over the cap, or at the ceiling unless your dispatch says `rules: <version>`, gets split along a responsibility boundary in this item');
      expect(text).not.toContain('`input:`');
      const { builderLines } = require(path.join(INFERNO, 'agents/orchestrator/skills/orchestrate/scripts/run-rules.cjs'));
      expect(builderLines({ rules: '0.1.86' })).toEqual([expect.stringMatching(/^paste this into the dispatch/), 'rules: 0.1.86']);
      for (const older of [{ rules: 'old' }, {}]) expect(builderLines(older)).toEqual([]);
    }
  );

  // The cross-check's pass prints a dispatch line per cut of the plan, so every launcher spawns
  // them together and collects them all. At most two fix rounds follow, each one reader over the
  // findings and the repair. What is still open then is the planner's too, and only its `oracle:` block is asked on.
  // A plan every item of which waits on an unmerged intent waits for that merge; the Codex text keeps the words it had.
  it.each([
    [
      'claude/commands/inferno-planner.md', /whose every item waits on an unmerged intent is checked after that merge/,
      /After the second, resume the planner with every finding still open\. For each `oracle:` block it returns, run the call the collect prints/,
    ],
    ['codex/skills/specsmd-inferno-planner/SKILL.md', /builds on an unmerged intent is not checked/, /oracle call for each finding still open/],
  ])('%s spawns every cut of the cross-check at once and ends after two fix rounds at the planner', (rel, waits, ends) => {
    const text = readFileSync(path.join(INFERNO, rel), 'utf8');
    expect(text).toMatch(/every dispatch line it prints/);
    expect(text).toMatch(/every GAP line in it as one message/);
    expect(text).toMatch(/at most two fix rounds, and the plan is never checked whole again/);
    expect(text).toMatch(ends);
    expect(text).not.toMatch(/LEGAL|MAKER|BUILD/);
    expect(text).toMatch(waits);
  });

  // The launcher acts on the planner's handoff by its labels, so a label renamed on either
  // side is a launcher that no longer finds what it builds.
  it('every label the planner launcher acts on is one the planner agent writes', () => {
    const launcher = readFileSync(path.join(INFERNO, 'claude/commands/inferno-planner.md'), 'utf8');
    const agent = readFileSync(path.join(INFERNO, 'agents/planner/agent.md'), 'utf8');
    const labels = ['Triage:', 'Intent PLANNED', 'reserve: TC-<n> <title> for <intent-id>/<item-id>', 'direct:', 'oracle:'];
    for (const label of labels) {
      expect(launcher, label).toContain(label);
      expect(agent, label).toContain(label);
    }
    for (const field of ['change', 'files', 'test', 'proof', 'grade', 'hard', 'measured']) {
      expect(launcher, field).toContain(`\`${field}\``);
      expect(agent, field).toMatch(new RegExp(`^  ${field}: `, 'm'));
    }
  });

  // A request for an intent is no reason for one. The planner says so, the handoff line says
  // the request asked, and the reason line carries the criterion letter the check reads.
  it.each([
    'agents/planner/agent.md',
    'commands/inferno-planner.md',
    'codex/skills/specsmd-inferno-planner/references/procedure.md',
  ])('%s never takes the wording of a request as a criterion', (rel) => {
    const text = readFileSync(path.join(INFERNO, rel), 'utf8');
    expect(text).toMatch(/wording[^.]* is never a criterion, and neither is the user's explicit order to make an intent\./);
    expect(text).toContain('`Triage: direct, the request asked for an intent`');
    expect(text).toContain('`INTENT. (<letter>) <what makes it more than one compact change>`');
    expect(text).toMatch(/refuses a reason that names no criterion letter or only restates size\./);
    expect(text).toMatch(/The test is the builder's context, not whether one builder could in theory finish the work\./);
    expect(text).toMatch(/Five to ten findings fill one builder's context\./);
    expect(text).toContain('**(a)** a batch:');
    expect(text).not.toMatch(/There is no size criterion|whatever its size/);
  });

  // The launcher receives that handoff. It tells the user and builds, and never asks the
  // planner to wrap the request as an intent after all.
  it.each([
    ['claude/commands/inferno-planner.md', /tell the user in one line that no intent is needed because no triage criterion holds, then build/],
    ['codex/skills/specsmd-inferno-planner/SKILL.md', /say in one line that none is needed because no criterion holds; never wrap it as one/],
  ])('%s builds a direct verdict the user asked to have as an intent', (rel, says) => {
    const text = readFileSync(path.join(INFERNO, rel as string), 'utf8');
    expect(text).toMatch(says as RegExp);
    expect(text).not.toMatch(/wrap as a one-item intent/);
    expect(text).not.toMatch(/a decomposition or an intent and no build/);
  });

  it('the intents command names every line prefix the selector prints', () => {
    const command = readFileSync(path.join(INFERNO, 'claude/commands/inferno-intents.md'), 'utf8');
    const selector = readFileSync(
      path.join(INFERNO, 'agents/orchestrator/skills/orchestrate/scripts/run-intents.cjs'),
      'utf8'
    );
    for (const prefix of ['claimable', 'no claimable intent', 'blocked', 'parked', 'running', 'busy', 'recover', 'leftover']) {
      expect(selector, prefix).toMatch(new RegExp(`out\\.push\\([\\s\\S]{0,80}?[\`']${prefix}\\b`));
      expect(command, prefix).toContain(`\`${prefix}\``);
    }
    // The line of an intent that waits, and what a claimable one holds, are built in run-intent-waits.cjs.
    const waits = readFileSync(
      path.join(INFERNO, 'agents/orchestrator/skills/orchestrate/scripts/run-intent-waits.cjs'),
      'utf8'
    );
    for (const word of ['waiting', 'holds']) {
      expect(waits, word).toMatch(new RegExp(`\` {0,2}${word} `));
      expect(command, word).toContain(`\`${word}\``);
    }
  });

  // The check once read inferno-config.md only, so dashes in the README, a skill
  // stub and the scheduler never failed anything.
  it('no file under the flow carries an em or en dash', () => {
    const dash = new RegExp(`[${String.fromCharCode(0x2013, 0x2014)}]`);
    const files = (readdirSync(INFERNO, { recursive: true, encoding: 'utf8' }) as string[])
      .filter((file) => statSync(path.join(INFERNO, file)).isFile());
    // An empty walk (empty root, a Node that ignores `recursive`) must not pass.
    expect(files.length).toBeGreaterThan(50);
    expect(files).toContain('README.md');
    const offenders = files
      .flatMap((file) => readFileSync(path.join(INFERNO, file), 'utf8').split('\n')
        .map((line, at) => [file, at + 1, line] as const)
        .filter(([, , line]) => dash.test(line))
        .map(([name, at]) => `${name}:${at}`));
    expect(
      offenders,
      'Em or en dash (U+2014, U+2013) at the listed file:line. Replace each with a comma, a period or a plain hyphen.'
    ).toEqual([]);
  });

  // The flow text states rules; the incident that produced a rule stays out of it.
  it('no flow md file carries a date, a counted duration or a tally', () => {
    const spelled = 'one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|' +
      'fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred';
    const narrative = [
      /\b20\d\d-\d\d-\d\d\b/,
      /\b\d{2,}\s+(?:minutes?|hours?|runs?|replies|reviews|rounds|calls|polls|times)\b/i,
      new RegExp(`\\b(?:${spelled})(?:[ -](?:${spelled}))?\\s+(?:minutes?|hours?|replies|reviews)\\b`, 'i'),
    ];
    const offenders = (readdirSync(INFERNO, { recursive: true, encoding: 'utf8' }) as string[])
      .filter((file) => file.endsWith('.md'))
      .flatMap((file) => readFileSync(path.join(INFERNO, file), 'utf8').split('\n')
        .map((line, at) => [file, at + 1, line] as const)
        .filter(([, , line]) => narrative.some((pattern) => pattern.test(line)))
        .map(([name, at]) => `${name}:${at}`));
    expect(offenders).toEqual([]);
  });

  // Discover bundled suites so newly added safety regressions run in normal validation.
  const scriptSuites = (readdirSync(path.join(INFERNO, 'agents'), {
    recursive: true,
    encoding: 'utf8',
  }) as string[])
    .filter((file) => file.endsWith('.test.cjs'))
    .map((file) => path.join('agents', file))
    .sort();

  it('ships executable flow regression suites', () => {
    expect(scriptSuites.length).toBeGreaterThan(0);
  });

  // Each suite gets its own empty temp root and must leave it empty, so a dir any suite leaks,
  // by any route, fails the suite that leaked it.
  it.each(scriptSuites)('flow script suite %s passes and leaves no temp entry', (rel) => {
    const tmp = mkdtempSync(path.join(os.tmpdir(), 'inferno-suite-'));
    try {
      // throws (and fails the test) on non-zero exit
      execFileSync(process.execPath, [path.join(INFERNO, rel)], {
        stdio: 'pipe',
        timeout: 180_000,
        env: { ...process.env, TMPDIR: tmp, TMP: tmp, TEMP: tmp },
      });
      expect(readdirSync(tmp)).toEqual([]);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  }, 185_000);

  // The flow's scripts execute inside consumer projects (Rust apps, static sites) that have
  // no node_modules, so a single `require('yaml')` would make the script throw at the exact
  // moment it is meant to save the ledger. Node builtins only.
  it.each([
    'agents/orchestrator/skills/orchestrate/scripts/state-transition.cjs',
    'agents/orchestrator/skills/orchestrate/scripts/team-scheduler.cjs',
  ])('%s requires nothing outside the Node stdlib', (rel) => {
    const source = readFileSync(path.join(INFERNO, rel), 'utf8');
    const required = [...source.matchAll(/\brequire\(['"]([^'"]+)['"]\)/g)].map((m) => m[1]);
    const external = required.filter(
      (id) => !id.startsWith('.') && !isBuiltin(id.replace(/^node:/, ''))
    );
    expect(external).toEqual([]);
  });

  it('inferno tree never references the FIRE artifact namespace', () => {
    const files = (readdirSync(INFERNO, { recursive: true, encoding: 'utf8' }) as string[])
      .filter((f) => /\.(md|cjs|yaml|yml|hbs)$/.test(f));
    const offenders = files.filter((f) => {
      const c = readFileSync(path.join(INFERNO, f), 'utf8');
      return c.includes('.specs-fire') || c.includes('.specsmd/fire');
    });
    expect(offenders).toEqual([]);
  });

  it('the shipped INFERNO source contains no obsolete GPT-5.5 setting', () => {
    const files = (readdirSync(INFERNO, { recursive: true, encoding: 'utf8' }) as string[])
      .filter((file) => /\.(md|toml|yaml|yml)$/.test(file));
    const offenders = files.filter((file) =>
      /gpt[- ]?5(?:\.| )?5/i.test(readFileSync(path.join(INFERNO, file), 'utf8'))
    );
    expect(offenders).toEqual([]);
  });

  it('FLOWS registers inferno', () => {
    const constants = readFileSync(path.join(ROOT, 'lib/constants.js'), 'utf8');
    expect(constants).toMatch(/inferno:\s*\{[\s\S]*?path:\s*'inferno'/);
  });
});
