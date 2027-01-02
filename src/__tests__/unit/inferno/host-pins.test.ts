/**
 * Rules a host asked the flow to carry, pinned so a trim of the role texts cannot drop them, and
 * the landing of a direct build, pinned against the calls the scripts take.
 *
 * - The builder, both reviewers, the breaker, the scanner, the scout and the cross-check send every read that needs no other read's result in
 *   one response through the whole task, in one rule worded the same in each, which keeps a dependent
 *   read and a read owed again, and reads a cut output whole.
 * - The planner says the orchestrator reruns every probe with `run.cjs probes`.
 * - The planner launcher names the oracle agent the oracle route prints on each host.
 * - A direct build lands on the base before its push, through the merge slot and the lanes the
 *   scripts give a driver that commits onto the base.
 * - The reviewer carries no rule of one host and no ownership check: a host's own rules live in
 *   its standards folder, and ownership is held by the attribution in `verify-item`.
 * - The reviewer gives a criterion only a check proves that check as its mutant's test.
 * - The orchestrator gates a red that is not the branch's work again, on the same code, with the
 *   cause call the red gate prints.
 * - The orchestrator lands an item with one `Item:` trailer per item, beside its `Cases:` line.
 * - The orchestrator starts each step, asks the oracle and logs each dispatch with the calls the runner takes.
 * - The planner writes the marks, checks and edges the runner reads, and the oracle has one route and no
 *   harder one above it.
 * - No role that runs commands waits past its own return.
 * - Each wizard says what the runner does with the keys of a host's checks.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'fs';
import path from 'path';

// src/ is the package root that vitest runs from.
const ROOT = path.resolve(__dirname, '../../..');
const INFERNO = path.join(ROOT, 'flows/inferno');
const SCRIPTS = path.join(INFERNO, 'agents/orchestrator/skills/orchestrate/scripts');
const read = (rel: string) => readFileSync(path.join(INFERNO, rel), 'utf8');
const USAGE = readFileSync(path.join(SCRIPTS, 'run.cjs'), 'utf8');
const CODEX_CONFIG = '--config .specs-inferno/config.codex.yaml';

/** The text of one `## ` section, up to the next one. */
function section(text: string, heading: string): string {
  const start = text.indexOf(`\n## ${heading}\n`);
  if (start < 0) return '';
  const end = text.indexOf('\n## ', start + 1);
  return text.slice(start, end < 0 ? undefined : end);
}

/** The numbered checks of a `## ` section, one string per item. */
function checks(text: string, heading: string): string[] {
  return section(text, heading).split('\n').filter((line) => /^\d+\. /.test(line));
}

const CLAUDE_BUILDERS = [
  'agents/builder/agent.md',
  'agents/builder-cheap/agent.md',
  'agents/builder-escalate/agent.md',
  'commands/inferno-builder.md',
  'commands/inferno-builder-cheap.md',
  'commands/inferno-builder-escalate.md',
];
const PLANNERS = [
  'agents/planner/agent.md',
  'commands/inferno-planner.md',
  'codex/skills/specsmd-inferno-planner/references/procedure.md',
];
const REVIEWERS = [
  'agents/reviewer/agent.md',
  'commands/inferno-reviewer.md',
  'codex/skills/specsmd-inferno-reviewer/SKILL.md',
  'codex/agents/specsmd_inferno_reviewer.toml',
];

const READERS = [
  ...CLAUDE_BUILDERS,
  'agents/reviewer/agent.md',
  'commands/inferno-reviewer.md',
  'agents/reviewer-quality/agent.md',
  'commands/inferno-reviewer-quality.md',
  'agents/scanner/agent.md',
  'commands/inferno-scanner.md',
  'agents/breaker/agent.md',
  'commands/inferno-breaker.md',
  'agents/scout/agent.md',
  'commands/inferno-scout.md',
  'agents/cross-check/agent.md',
  'commands/inferno-cross-check.md',
];

/** Every line of a text that carries the reads rule, from its bold lead to the line's end. */
function readsRule(text: string): string[] {
  return text.split('\n').filter((line) => line.includes('**Reads in one response.**'))
    .map((line) => line.slice(line.indexOf('**Reads in one response.**')));
}

describe('the rules a host pins in the flow text', () => {
  it.each(CLAUDE_BUILDERS)('%s batches its reads through the whole task, in its Token discipline', (rel) => {
    expect(section(read(rel), 'Token discipline')).toContain('- **Reads in one response.** Through the whole task,');
    expect(read(rel)).not.toContain('Plan the round before you issue it');
  });

  it('every builder, both reviewers, the breaker, the scanner, the scout and the cross-check carry the reads rule once, worded the same', () => {
    const rules = READERS.map((rel) => readsRule(read(rel)));
    for (const [at, rule] of rules.entries()) expect(rule, READERS[at]).toHaveLength(1);
    expect(new Set(rules.map(([rule]) => rule)).size).toBe(1);
    const [rule] = rules[0];
    expect(rule).toContain('One that needs a result waits for it.');
    expect(rule).toContain('A re-read you owe (after a compaction, before an edit or a verdict) is still made.');
    expect(rule).toContain('Grouping never drops, cuts or narrows a read.');
    expect(rule).toContain('Read a cut output whole: its saved file, or again in parts.');
  });

  it('the Codex builder plans the round before it issues it, in its batching rule', () => {
    const procedure = read('codex/skills/specsmd-inferno-builder/references/procedure.md');
    const batch = procedure.split('\n').find((line) => line.startsWith('- **Batch:**'));
    expect(batch).toMatch(/plan the round before you issue it/);
  });

  it.each(PLANNERS)('%s says the orchestrator reruns every probe with run.cjs probes', (rel) => {
    expect(read(rel)).toMatch(/A probe is never an acceptance criterion: the orchestrator reruns it with `run\.cjs probes[^`]*` before the dispatch and hands the drift to the builder\./);
  });

  it('the probes the planner names are the command the runner takes and the orchestrator runs before a dispatch', () => {
    expect(USAGE).toContain('node run.cjs probes <item-id> [--tree <dir>]');
    expect(read('agents/orchestrator/agent.md')).toMatch(/^Run `run\.cjs probes \{item-id\} --tree \{path\}` for every item you are about to dispatch/m);
  });

  it('the planner launcher names the oracle agent the route prints on each host', () => {
    const { oracleRoute } = require(path.join(SCRIPTS, 'run-oracle-route.cjs'));
    const claude = oracleRoute({}).agent;
    const codex = oracleRoute({ host: 'codex' }).agent;
    expect([claude, codex]).toEqual(['specsmd-inferno-oracle', 'specsmd_inferno_oracle']);
    const oracle = section(read('claude/commands/inferno-planner.md'), '2. The `oracle:` paragraphs');
    expect(oracle).toContain(`Spawn the agent it prints, \`${claude}\` for a Claude builder and \`${codex}\` for a Codex one`);
    expect(read('codex/skills/specsmd-inferno-planner/SKILL.md')).toContain(`\`${codex}\``);
  });
});

describe('a direct build lands the way the scripts land a commit on the base', () => {
  const RUN = 'node .specsmd/inferno/agents/orchestrator/skills/orchestrate/scripts/run.cjs';

  it('the runner takes every call the landing names', () => {
    for (const line of [
      'node run.cjs integrate [--since <ref>] [--tree <dir>] [--config <file>]',
      'node run.cjs gate --detach --lanes-only [--since <ref>] [--tree <dir>]',
      'node run.cjs slot --take --holder <name> [--tree <dir>]',
      'node run.cjs slot --release --holder <name> [--tree <dir>]',
      'on the base branch the default is origin/<base>; with neither, every scoped check runs',
    ]) expect(USAGE).toContain(line);
  });

  it('the Claude launcher takes the slot, commits, integrates and starts the lanes before the push, then releases', () => {
    const steps = checks(read('claude/commands/inferno-planner.md'), '5. Land the direct build');
    const at = (pattern: RegExp) => steps.findIndex((step) => pattern.test(step));
    const order = [
      at(new RegExp(`\`${RUN} slot --take --holder direct-<slug>\``)),
      at(/^\d+\. One commit on the default branch in place, not pushed yet\.$/),
      at(new RegExp(`\`${RUN} integrate\` on this primary checkout, before the push\\.`)),
      at(new RegExp(`\`${RUN} gate --detach --lanes-only\``)),
      at(/^\d+\. Push, then release the slot/),
    ];
    expect(order.every((index) => index >= 0), order.join(',')).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    const integrate = steps[order[2]];
    expect(integrate).toContain('`origin/<base>`');
    expect(integrate).toContain('`--since <the commit before yours>`');
    expect(steps[order[4]]).toContain(`\`${RUN} slot --release --holder direct-<slug>\``);
  });

  it('the Codex planner skill lands a direct build the same way, on the Codex config', () => {
    const skill = read('codex/skills/specsmd-inferno-planner/SKILL.md');
    const land = skill.split('\n').find((line) => line.startsWith('5. Land it on the default branch in place'));
    expect(land).toBeDefined();
    const calls = [
      `\`run.cjs slot --take --holder direct-<slug> ${CODEX_CONFIG}\``,
      `\`run.cjs integrate ${CODEX_CONFIG}\``,
      `\`run.cjs gate --detach --lanes-only ${CODEX_CONFIG}\``,
      '; push, then ',
      `\`run.cjs slot --release --holder direct-<slug> ${CODEX_CONFIG}\``,
    ];
    const order = calls.map((call) => (land as string).indexOf(call));
    expect(order.every((index) => index >= 0), order.join(',')).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(land).toContain('before the push');
  });
});

describe('the reviewer carries no host rule and no ownership check', () => {
  // The rules one host held and the reviewer text once carried in its last check: the line ceiling,
  // the dashes, the suppression of an unused-code warning and the first-time reader of copy.
  const HOST_RULE = /\b500\b|line (?:cap|ceiling)|\bem\b[^.\n]*\bdash|\ben dash|suppress|unused-code|first-time user/i;
  const OWNERSHIP = /ownership|outside the item|\beditable\b/i;

  it.each(REVIEWERS)('%s names no rule of one host', (rel) => {
    expect(read(rel)).not.toMatch(HOST_RULE);
  });

  it.each(REVIEWERS)('%s holds no ownership check', (rel) => {
    expect(read(rel)).not.toMatch(OWNERSHIP);
  });

  it.each(['agents/reviewer/agent.md', 'commands/inferno-reviewer.md'])('%s checks secrets in a check of its own and nothing else there', (rel) => {
    const list = checks(read(rel), 'What you check');
    const secrets = list.filter((line) => /secret/i.test(line));
    expect(secrets).toEqual(['6. **Secrets.** A secret is a finding.']);
  });

  it('the item check that ownership moved to is the attribution verify-item runs', () => {
    const attribution = readFileSync(path.join(SCRIPTS, 'run-attribute.cjs'), 'utf8');
    expect(attribution).toContain("verify-item's attribution: which dispatch record answers for each reviewed item, and what\n * changed since its baseline inside and outside the item's ownership.");
    expect(USAGE).toContain('node run.cjs verify-item <item-id> [--tree <dir>]      the item\'s own check plus its ownership');
  });
});

describe('the reviewer gives a check-only criterion its check as the test', () => {
  // A criterion only a plain check proves takes a mutant too: the entry marks its test a check, and
  // the runner reads the check's exit code (run-mutate-check.cjs), so the reviewer never wraps it.
  it.each(['agents/reviewer/agent.md', 'commands/inferno-reviewer.md'])('%s gives a check-only criterion its check as the test', (rel) => {
    const text = readFileSync(path.join(INFERNO, rel), 'utf8');
    expect(text).toContain('a criterion only a check proves takes that check, with `check: true`. Never mark a test runner so.');
    expect(text).toContain('name a criterion no mutant can reach in your review, for the orchestrator.');
    expect(text).not.toMatch(/or only a check proves/);
  });
});

describe('the orchestrator runs a red that is not the branch\'s work again with its cause', () => {
  // A command red on code the branch did not break runs again, unchanged, with the call the red
  // integrate or gate prints (run-gate-rerun.cjs), and ship writes the cause into the merge commit.
  const RULE = 'On a red integrate or gate whose cause is not the branch\'s work, run it again on the unchanged code ' +
    'with the `--cause` call it prints; ship writes that cause into the merge commit.';

  it.each(['agents/orchestrator/agent.md', 'codex/skills/specsmd-inferno/references/procedure.md'])('%s says when to gate again with a cause', (rel) => {
    expect(read(rel)).toContain(RULE);
  });

  it('the red gate prints that call, and the runner takes it', () => {
    expect(USAGE).toContain('node run.cjs gate --detach --cause "<why>" --by <who> [--tree <dir>]');
    const rerun = readFileSync(path.join(SCRIPTS, 'run-gate-rerun.cjs'), 'utf8');
    expect(rerun).toContain('if this red is not this branch\'s work, gate the same code again with its cause: ${gateCauseCall(tree)}');
  });
});

describe('the orchestrator lands an item with its Item trailer', () => {
  // verify-item reads a sibling's commit to a shared file by its `Item:` trailer, which git reads only
  // from the message's last paragraph, so the `Cases:` line and the `Item:` lines share that paragraph.
  it.each([
    ['agents/orchestrator/agent.md', '{item-id}'],
    ['codex/skills/specsmd-inferno/references/procedure.md', '<item-id>'],
  ])('%s puts one Item line per item in the last paragraph', (rel, id) => {
    expect(read(rel)).toContain(
      `The message's last paragraph holds the \`Cases:\` line and one \`Item: ${id}\` line per item it lands.`
    );
  });
});

describe('the orchestrator takes each step the way the runner takes it', () => {
  const CLAUDE = 'agents/orchestrator/agent.md';
  const CODEX = 'codex/skills/specsmd-inferno/references/procedure.md';

  /** A rule, and the words that carry it for Claude and for Codex; the same words on both where only one is given. */
  const RULES: Array<[string, string, string?]> = [
    ['a new item for the claimed intent goes through the planner, in the run tree',
      'A new item for the claimed intent goes through the planner launcher in the run tree',
      'A new item for the claimed intent goes through the planner skill in the run tree'],
    ['a builder waits for the probes and the slice check of its items',
      '`dispatch-log` refuses a builder until both ran for each of its items',
      `It refuses a builder until \`run.cjs probes <item-id> --tree <path> ${CODEX_CONFIG}\` ran, again after every base fold`],
    ['a correction owns the files its builder edits', 'with `--owns` naming the files its findings name and the tests that prove them'],
    ['verify-item runs as a job and is waited on',
      '`run.cjs verify-item {item-id} --tree {path} --detach` and then the same call with `--wait` until the exit is not 4',
      `\`run.cjs verify-item <item-id> --detach --tree <path> ${CODEX_CONFIG}\`, then the same call with \`--wait\` until the exit is not 4`],
    ['integrate runs as a job and is waited on',
      'for a chain you dispatched as one, then the same call with `--wait` until the exit is not 4',
      'and the same call with `--wait` until the exit is not 4'],
    ['the first check of a real-app item leaves the prove out', 'an item that owns a path under `real_app.paths` takes `--no-prove` too'],
    ['a Case-words line stands in the message\'s last paragraph',
      'A `Case-words: <id> "<label>"` line, for a stale case that only shares a removed label\'s words, stands in that same paragraph.'],
    ['every review round takes a fresh reviewer', 'Every round takes a fresh reviewer; an earlier one gets back only its own refused file.'],
    ['a late gate mark comes in a commit of its intent\'s specs', 'in one commit that changes specs of its intent alone, then record the review again'],
    ['exit 5 of verify-item is no verdict either', 'Exit 5, from verify-item, integrate or the gate, is no verdict'],
    ['a wait that ends on an older commit\'s run sends nobody its reds', 'A first line `this run read` names older code: run the start it prints',
      'On a first line `this run read`, run the printed start'],
    ['the frontier is asked after each commit, and its delta lines go into the next correction',
      'Run `run.cjs frontier` after each commit and landing: dispatch what it prints `ready`, and paste each `delta {item} {path}` line into that item\'s next correction.',
      'Dispatch what `frontier` prints `ready`, and paste each `delta` line into that item\'s next correction.'],
    ['the oracle is asked for its fresh context', 'model and effort: the fresh context is what'],
    ['the same question once more names the first ask, another one says what differs',
      'takes `--again {dispatch_id}`, another question about that item `--new "{what differs}"`',
      'takes `--again <dispatch_id>`, another question about that item `--new "<what differs>"`'],
    ['a third ask goes to the user with both answers',
      'When a third ask is refused, write the question with both answers to `.specs-inferno/halt-notes/{item-id}.md`',
      'A third ask is refused: the question goes with both answers to the user'],
    ['a stacked tree is read against the head it stands on',
      'For a tree stacked on the intent ahead, give `--base {its head}` to scan, review and gate',
      'For a tree stacked on the intent ahead, give `--base <its head>` to scan, review and gate'],
    ['an intent\'s own base wins over the config', 'An intent\'s own `base_branch` wins over `delivery.base_branch`'],
  ];

  it.each(RULES)('%s, on both hosts', (_rule, claude, codex) => {
    expect(read(CLAUDE)).toContain(claude);
    expect(read(CODEX)).toContain(codex ?? claude);
  });

  it.each([
    [CLAUDE, 'Start `run.cjs gate --tree {path} --detach --early`', 'Meanwhile `run.cjs review --tree {path}`'],
    [CODEX, `Start \`run.cjs gate --detach --early --tree <path> ${CODEX_CONFIG}\``, `Meanwhile \`run.cjs review --tree <path> ${CODEX_CONFIG}\``],
  ])('%s starts the gate\'s checks before the intent review and gates after it', (rel, early, review) => {
    const step = read(rel).split('\n').find((line) => line.includes(early)) ?? '';
    const gate = step.search(/`run\.cjs gate (?:--tree \{path\} --detach`|--detach --tree <path> )/);
    expect(step.indexOf(review)).toBeGreaterThan(step.indexOf(early));
    expect(gate).toBeGreaterThan(step.indexOf(review));
  });

  // run-review-beside.cjs prints the start and the wait; the landing then reads the greens that run left.
  it.each([
    [CLAUDE, [
      'In one message, run the integrate start it prints, which lands nothing, and send its dispatches',
      'Once `integrate --wait` exits other than 4, the `then` line records the files',
      'one correction that holds every finding and every red of that run; a red that stops readers goes first.',
      'After a clean review, land it with `run.cjs integrate --item {item-id} --tree {path} --detach`',
    ]],
    [CODEX, [
      'prints the integrate start, which lands nothing, and the reviewer dispatches',
      'after they write and `integrate --wait` exits other than 4, run the printed `then` line',
      '4. After a clean review, land it:',
      `run.cjs integrate --item <item-id> --detach --tree <path> ${CODEX_CONFIG}`,
      'Every red, also one beside the review, goes to the builder with the findings in one correction.',
    ]],
  ])('%s runs an item\'s integrate checks beside its review, corrects once and lands it after', (rel, words) => {
    const steps = section(read(rel as string), rel === CLAUDE ? 'Review and integrate' : 'Serialized integration');
    const at = (words as string[]).map((word) => steps.indexOf(word));
    expect(at.every((place, i) => place >= 0 && (i === 0 || place > at[i - 1])), `${at}`).toBe(true);
    expect(readFileSync(path.join(SCRIPTS, 'run-review-beside.cjs'), 'utf8')).toContain('start the integrate checks of this commit in the same message as its reviewers');
    expect(read('agents/orchestrator/config.example.yaml')).toMatch(/^ {2}integrate: .*beside every item's cold review and, .*when the item lands/m);
  });

  // Codex spawns by an agent type alone and waits with its own wait_agent, and its text has no room for the strike.
  it.each([
    ['a spawn is tied to its item', 'Each spawn\'s description opens with the `describe` line its dispatch printed'],
    ['a resumed builder is waited on through the runner',
      'After a message or a background start, wait with `run.cjs wait-agent {agent-id}:{line}`, the line from `--mark` before the message, again while it exits 4.'],
    ['no wait reads the transcript', 'Never a pipe over the transcript.'],
    ['a hand-back that wakes the thread needs no wait', 'Where the runtime wakes you at a hand-back, ending the turn is the wait.'],
    ['a criterion whose limb went is struck and never deleted', 'strike that criterion in place, `~~<text>~~`, and never delete it'],
    ['surfaces with sources of their own are not joined again', 'unless each surface has its own sources to read'],
    ['every fold conflict is the orchestrator\'s own to resolve', 'resolve them yourself, as at every fold, so both sides\' goals survive, never with a blanket strategy flag.'],
    ['the model and effort of an oracle ask are the printed ones', 'prints the agent, the model and the effort: pass both on the spawn'],
  ])('%s, on Claude', (_rule, words) => {
    expect(read(CLAUDE)).toContain(words);
  });

  it('the skill that indexes the runner names the jobs, the wait for a subagent and what exit 5 means', () => {
    const skill = read('agents/orchestrator/skills/orchestrate/SKILL.md');
    for (const words of [
      '`--no-prove` leaves `real_app.prove` to the item\'s clean record; `--detach` and `--wait` as `gate` takes them',
      '`wait-agent` (blocks until a subagent it names hands back, from the line `--mark` gave)',
      '5 `verify-item`, `integrate` or the gate got no verdict',
    ]) expect(skill).toContain(words);
  });

  it('the runner takes every call these texts name', () => {
    for (const call of [
      'node run.cjs verify-item <item-id> | --items <a,b> --detach [--tree <dir>]',
      'node run.cjs verify-item <item-id> | --items <a,b> --wait ',
      'node run.cjs verify-item <item-id> | --items <a,b> --no-prove [--tree <dir>]',
      'node run.cjs integrate [--item <id> | --items <a,b>] [--since <ref>] --detach [--tree <dir>]',
      'node run.cjs integrate [--item <id> | --items <a,b>] --wait ',
      'node run.cjs gate --detach --early ',
      '--agent <name> [--owns <a,b>]',
      'node run.cjs dispatch-log <intent-id> --tier oracle [--item <id>] [--again <dispatch-id> | --new "<what differs>"]',
      'node run.cjs wait-agent <agent-id>[:<line>] ',
      'node run.cjs wait-agent --mark <agent-id>',
      '--base <branch>   integrate, doubles, scan, review, gate, green, ship and teardown:',
    ]) expect(USAGE).toContain(call);
  });
});

describe('the planner writes what the runner and the ledger take', () => {
  const CLAUDE_PLANNERS = ['agents/planner/agent.md', 'commands/inferno-planner.md'];

  it.each(PLANNERS)('%s folds the same work into a claimed intent on its run branch, and drops an edge there through the writer', (rel) => {
    const text = read(rel);
    expect(text).toMatch(/\*\*integrate\*\*:? .*(?:an `in_progress` one|a claimed one) on its run branch/);
    expect(text).toContain('In a claimed intent only `state-transition.cjs rewire-item` drops');
    expect(text).toMatch(/the branch it ships into, (?:which )?wins over the config/);
    expect(readFileSync(path.join(SCRIPTS, 'state-cli.cjs'), 'utf8')).toContain('rewire-item --intent <id> --item <id> --depends-on <b,c|none> --reason');
  });

  it.each(PLANNERS)('%s marks what a build alone proves, and makes no look a criterion', (rel) => {
    const text = read(rel);
    expect(text).toContain('A criterion no mutant can turn red (a build, another lane, a lint, a size cap) ends its line with `(gate: <name>)`');
    expect(text).toContain('A look only a person can judge is no criterion: a test measures its values');
  });

  // plan-lint refuses a finalize_check whose exit code cannot mean what it says (run-plan-lint-check.cjs).
  it.each(CLAUDE_PLANNERS)('%s shows a finalize_check whose exit code is the answer', (rel) => {
    const text = read(rel);
    expect(text).toMatch(/^finalize_check: "! git grep --untracked -n OldName -- src" {3}# optional$/m);
    expect(text).toContain('with a criterion that a test measures every value against it');
  });

  it('the planner launcher asks the oracle once more by the first ask, and takes a refused third to the user', () => {
    const launcher = read('claude/commands/inferno-planner.md');
    const oracle = section(launcher, '2. The `oracle:` paragraphs');
    expect(oracle).toContain('on the model and effort it prints');
    expect(oracle).toContain('run the call again with `--again <dispatch_id>`');
    expect(oracle).toContain('When a third ask is refused, write the question, its readings and both answers to `.specs-inferno/halt-notes/<intent-id>.md`, pass it to the user');
    expect(section(launcher, '6. Hand the readout over')).toContain('An item added to a claimed intent is built by the session that holds the claim.');
  });
});

describe('the oracle has one route', () => {
  /** Every text and script under the flow, its suites left out: a suite may hold what it refuses. */
  const FILES = (readdirSync(INFERNO, { recursive: true, encoding: 'utf8' }) as string[])
    .filter((rel) => /\.(?:md|yaml|toml|hbs|cjs|json)$/.test(rel) && !rel.endsWith('.test.cjs') && !rel.includes('fixture'))
    .sort();

  // The first ask runs on the pin of the role, the second at effort max, and no ask is graded into a harder model.
  it('no text or script names a grade, a hard route or a model above the pin', () => {
    expect(FILES.length).toBeGreaterThan(100);
    const retired = /oracle_hard|hard route|both grades|two grades|--impact\b|--complexity\b|--blocked\b|\bfable\b/i;
    expect(FILES.filter((rel) => retired.test(read(rel)))).toEqual([]);
  });

  // A text that repeats the effort goes stale when a host pins another. The example config and the Codex
  // defaults table show the pin itself, beside the frontmatter, the toml key and the route's own default.
  it('only the config example and the Codex table of defaults name the effort of the oracle', () => {
    const named = /oracle\b[^.\n]{0,80}\bxhigh\b/i;
    const texts = FILES.filter((rel) => !rel.endsWith('.cjs'));
    expect(texts.filter((rel) => named.test(read(rel)))).toEqual(['README.codex.md', 'agents/orchestrator/config.example.yaml']);
  });
});

describe('a subagent never waits past its own return', () => {
  // The words are the same in every role that runs commands. A builder carries them as a constraint.
  const RUNNERS = [
    ...CLAUDE_BUILDERS,
    'agents/reviewer/agent.md', 'commands/inferno-reviewer.md',
    'agents/reviewer-quality/agent.md', 'commands/inferno-reviewer-quality.md',
    'agents/oracle/agent.md', 'commands/inferno-oracle.md',
  ];
  const RULE = 'Run every command in the foreground: one that may outlast Bash\'s default timeout names its own, up to 7200000 ms. ' +
    'A command its timeout stopped has no verdict. Never wait by a loop or `sleep` over a command\'s output. ' +
    'A wait for a line it prints runs under `timeout 1800` at most. ' +
    'Return only when nothing you started still runs: your result is held until it ends.';

  it.each(RUNNERS)('%s runs its commands in the foreground and returns with none running', (rel) => {
    expect(read(rel).split(RULE)).toHaveLength(2);
    expect(read(rel)).not.toMatch(/exit notification/);
  });

  it.each([...CLAUDE_BUILDERS, 'codex/skills/specsmd-inferno-builder/references/procedure.md'])('%s hands on the Case-words line and leaves the case as it is', (rel) => {
    expect(read(rel)).toContain('A stale case that only shares a removed label\'s words is not reworded: put the `Case-words:` line the check printed in `notes`');
  });
});

describe('each host\'s wizard names the keys a host sets for its checks', () => {
  it.each([
    'commands/inferno-config.md',
    'codex/skills/specsmd-inferno-config/references/procedure.md',
  ])('%s says what the runner does with each', (rel) => {
    const text = read(rel);
    for (const key of ['verification.item_checks', 'verification.groups', 'delivery.landings', 'review.explain']) expect(text.split(`\`${key}\``), key).toHaveLength(2);
    for (const words of [
      'run for every item whose change reaches one of its paths',
      'side by side after every command no group names',
      'whose commands also get `INFERNO_GROUP`',
      'an entry of its own with `reseal: "true"`, apart from the files it seals',
      'an entry may read `exit: true` in place of that line',
      'last, not beside a failed check or a path its dispatch claimed outside the ownership',
      'the item\'s clean record and its landing wait for it',
      '`INFERNO_SINCE` holds the commit the item\'s work starts from',
      'default for an intent that names no `base_branch` of its own',
      'order into a running intent before the base holds them; merge one with `--no-ff` and keep its branch until the ship, and it is no item\'s own work',
      'while the intent review and the gate still prove it',
      'each reviewer also explains a new finding to an owner who does not know the code',
    ]) expect(text, words).toContain(words);
  });
});
