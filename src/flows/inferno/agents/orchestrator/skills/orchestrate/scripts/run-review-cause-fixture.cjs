'use strict';

/**
 * Test fixtures for an item that missed its review four times or more (run-review-cause.cjs): every round on record with the
 * correction behind it, and the file an oracle writes about it.
 */

const { commit, finding, onRecord, parcel } = require('./run-review-decided-fixture.cjs');
const { git, write } = require('./review-fixture.cjs');

const CAUSE = '.specs-inferno/intents/alpha/causes/a-one.yaml';
const LOG = '.specs-inferno/causes.log';
const ATTRIBUTES = '.specs-inferno/.gitattributes';
/** The finding of every round, as its FINDING line names it. */
const NAMED = 'AC1 the page shows the name src/a.ts:1';

/** A value of a cause as the oracle writes it: texts in quotes, maps and lists of maps a level deeper. */
function yamlOf(value, pad = '') {
  return Object.entries(value).map(([key, one]) => {
    if (Array.isArray(one)) return `${pad}${key}:${one.length === 0 ? ' []' : ''}\n${one.map((entry) => `${pad}  - ${yamlOf(entry, `${pad}    `).trimStart()}`).join('')}`;
    return one !== null && typeof one === 'object' ? `${pad}${key}:\n${yamlOf(one, `${pad}  `)}` : `${pad}${key}: ${typeof one === 'number' ? one : JSON.stringify(one)}\n`;
  }).join('');
}

/** A whole cause of `misses` rounds that rest on `commit`, with the fields of `also` in place of its own; undefined drops one. */
function causeOf({ misses = 4, commit: at = 'HEAD', ...also } = {}) {
  const whole = {
    misses, fault: 'approach',
    missed_at: { step: 'quality-reviewer', why: 'it read each name alone', line: 'its text asks for one name per finding' },
    proof: Array.from({ length: misses }, (_, index) => ({ round: index + 1, finding: NAMED, commit: at })),
    change: 'read the name from the row and never from the page', ...also,
  };
  return Object.fromEntries(Object.entries(whole).filter(([, value]) => value !== undefined));
}

/** Write the cause file of a-one, as the oracle leaves it: on disk alone. */
const wrote = (tree, also) => write(tree, CAUSE, yamlOf(causeOf(also)));

/** One more round of a-one: a correction, and the review that sent it back. */
function missedAgain(tree, misses, also = {}) {
  write(tree, 'src/a.ts', `export const a = ${misses + 10};\n`);
  commit(tree, `correction ${misses}\n\nItem: a-one`);
  return onRecord(tree, { misses, tier: misses > 2 ? 'escalate' : 'strong', ...also });
}

/** The intent's tree where a-one missed `misses` reviews. `cause` records what the oracle wrote, `also` its fields. */
function missed(misses = 4, { also = {}, ...options } = {}) {
  const h = parcel(options);
  for (let round = 1; round <= misses; round += 1) missedAgain(h.tree, round, also);
  const record = () => h.at(['cause', '--item', 'a-one']);
  const send = (...extra) => h.at(['dispatch-log', 'alpha', '--item', 'a-one', '--tier', 'escalate', '--agent', 'specsmd-inferno-builder-escalate', ...extra]);
  const cause = (fields) => {
    wrote(h.tree, fields);
    return record();
  };
  return { ...h, cause, record, send };
}

const filesOf = (tree, rev = 'HEAD') => git(tree, ['show', '--name-only', '--format=', rev]).split('\n').filter(Boolean);

module.exports = { ATTRIBUTES, CAUSE, LOG, NAMED, causeOf, filesOf, finding, missed, missedAgain, wrote, yamlOf };
