'use strict';

/**
 * Test fixtures for what a fix review asks of the plan before the next builder: an intent planned under the new rules
 * (run-rules.cjs) in a worktree, an item whose spec says what its code judges, and its review on record as `run.cjs review`
 * leaves it, its findings written by hand.
 */

const fs = require('node:fs');
const path = require('node:path');

const { INTENT_TREE, STATE, git, repo, run, worktree, write } = require('./review-fixture.cjs');
const { FIELDS } = require('./run-closed-form.cjs');
const lib = require('./run-lib.cjs');
const { weightOf } = require('./run-review-file.cjs');
const { filesHash } = require('./run-review-hash.cjs');

const SPEC = '.specs-inferno/intents/alpha/work-items/a-one.md';
const BRIEF = '.specs-inferno/intents/alpha/brief.md';
const REVIEW = '.specs-inferno/intents/alpha/reviews/a-one.yaml';
const QUALITY = '.specs-inferno/intents/alpha/reviews/quality/a-one.yaml';
const LEDGER = '.specs-inferno/state.yaml';
const NEW = STATE.replace('    base_branch: main\n', '    base_branch: main\n    flow: 0.1.86\n');

/** What an Acme Shop item that prints the name on a parcel says of it. A field of the form not named here says one line, so a form with a field more is whole too. */
const FORM = {
  Input: '- carrier list: written by the program of the carrier, version 4',
  Allowed: '- `parcel name`: the `name` of a row of `src/a.ts`',
  Else: '- name column: prints `unknown`',
  Proof: '`src/a.test.ts` :: a marker in every column never comes out',
};
const formText = (fields) => `## Closed form\n\n${FIELDS.map((name) => `### ${name}\n\n${fields[name] === undefined ? `- ${name}: one line` : fields[name]}\n`).join('\n')}\n`;
const CRITERIA = ['The page shows the name on the parcel', 'A parcel without a name shows `unknown`'];
const EDGES = ['| A name of two words | Both are shown | `src/a.test.ts` :: two words |'];

/** The spec of a-one: what its code judges, its criteria, its edge cases and its closed form, or none for null. */
function say(tree, { input = 'own', criteria = CRITERIA, edges = EDGES, form = null, more = '' } = {}) {
  const kept = fs.readFileSync(path.join(tree, SPEC), 'utf8');
  write(tree, SPEC, `${kept.slice(0, kept.indexOf('\n# Work Item:')).replace(/\ninput:.*/, '').replace('\nstatus: pending', `\nstatus: pending\ninput: ${input}`)}
# Work Item: a-one

## Description

The page of a parcel.${more}

## Acceptance Criteria

${criteria.map((text) => `- [ ] ${text}`).join('\n')}

${form ? formText({ ...FORM, ...form }) : ''}## Edge Cases

${edges.length > 0 ? `| Case | Expected behaviour | Test |\n| --- | --- | --- |\n${edges.join('\n')}` : 'None.'}

${kept.slice(kept.indexOf('## Execution Manifest'))}`);
}

const commit = (tree, message) => {
  git(tree, ['add', '-A']);
  git(tree, ['commit', '-qm', message]);
  return git(tree, ['rev-parse', 'HEAD']);
};

/** A finding as a lens writes it, on line 1 of the code unless `also` says otherwise. */
const finding = (also = {}) => ({
  criterion: 'AC1 the page shows the name', file: 'src/a.ts', line: 1, evidence: 'a name with a dash is cut', fix: 'keep it whole', severity: 'major', ...also,
});
const weighed = (tree, findings) => weightOf({ survivors: [], findings }, lib.readLedger(tree).intents[0].rules).weight;
const asYaml = (findings) => findings.map((one) => `  - ${Object.entries(one).map(([key, value]) => `${key}: ${value}`).join('\n    ')}\n`).join('');

/**
 * The last review of a-one as its record leaves it: the lens files with what the runner adds, and the count in the ledger, in one
 * commit. Its weight is the one a record gives its findings, unless `weight` says what a reading of the plan leaves instead.
 */
function onRecord(tree, { misses = 1, findings = [finding()], quality = null, weight = weighed(tree, [...findings, ...(quality || [])]), at = '2026-10-01T00:00:00Z', tier = 'strong' } = {}) {
  const read = git(tree, ['rev-parse', 'HEAD']);
  const signed = `tree: ${'0'.repeat(64)}\ncommit: ${read}\nreviewer: rev-${misses}\n`;
  write(tree, REVIEW, `item: a-one\nverdict: fix\nfiles: [src/a.ts]\nfindings:\n${asYaml(findings)}${signed}`);
  if (quality) write(tree, QUALITY, `item: a-one\nverdict: fix\nfiles: [src/a.ts]\nfindings:\n${asYaml(quality)}${signed}`);
  const state = fs.readFileSync(path.join(tree, LEDGER), 'utf8').replace(/^ {8}(?:review\w*|plan_readings): .*\n/gm, '');
  write(tree, LEDGER, state.replace('        status: pending\n', `        status: pending\n        review: fix\n        review_hash: ${filesHash(tree, ['src/a.ts'], read)}\n` +
    `        review_commit: ${read}\n        review_tier: ${tier}\n        review_misses: ${misses}\n        review_weight: ${weight}\n        reviewed_at: ${at}\n`));
  return commit(tree, `specsmd(alpha): review a-one fix ${misses}`);
}

/** The intent's tree with a-one planned as `spec` says and its first version built. `send` dispatches a builder of a-one, `ask` the oracle about it. */
function parcel({ state = NEW, spec = {}, ...options } = {}) {
  const fixture = repo({ state, ...options });
  const tree = worktree(fixture, INTENT_TREE);
  say(tree, spec);
  commit(tree, 'a-one planned');
  write(tree, 'src/a.ts', 'export const a = 2;\n');
  commit(tree, 'a-one built\n\nItem: a-one');
  const at = (args) => {
    const result = run(fixture, [...args, '--tree', tree]);
    return { ...result, all: result.out + result.err };
  };
  return {
    fixture, tree, at,
    send: (...extra) => at(['dispatch-log', 'alpha', '--item', 'a-one', '--tier', 'strong', '--agent', 'specsmd-inferno-builder', ...extra]),
    ask: (...extra) => at(['dispatch-log', 'alpha', '--item', 'a-one', '--tier', 'oracle', ...extra]),
  };
}

module.exports = { BRIEF, CRITERIA, EDGES, FORM, LEDGER, NEW, QUALITY, REVIEW, SPEC, asYaml, commit, finding, onRecord, parcel, say };
