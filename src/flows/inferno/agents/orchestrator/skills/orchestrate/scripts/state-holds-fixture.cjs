'use strict';

/**
 * Fixtures for an item that waits on another intent: the intent `cards` of the Acme Shop, whose item
 * `card-store` makes `src/cards.ts`, and the intent `page`, whose items name what they read of it under
 * `builds_on`. Shared by the suites of the claim, `select`, `frontier`, dispatch-log and the scan.
 */

const fs = require('node:fs');
const path = require('node:path');
const { tempDir } = require('./test-temp.cjs');
const { writeFile } = require('./test-write.cjs');

/** The piece `cards` makes, as an item of `page` names it. */
const CARDS = { intent: 'cards', item: 'card-store', path: 'src/cards.ts', symbol: 'balanceOf' };

/** A manifest's `builds_on:` block for `entries`, or nothing without one. */
const buildsOn = (entries = []) => (entries.length === 0 ? '' : `builds_on:\n${entries
  .map((entry) => Object.entries(entry).map(([key, value], at) => `  ${at === 0 ? '-' : ' '} ${key}: ${value}\n`).join('')).join('')}`);

/** One intent of a ledger, on `base` when it names one, its `items` as `{ <id>: { after, status, builds } }`. */
const intentEntry = (id, { status = 'pending', after = [], items = {}, base = null } = {}) => `  - id: ${id}
    title: "${id}"
    status: ${status}
${base ? `    base_branch: ${base}\n` : ''}    depends_on_intents: [${after.join(', ')}]
    work_items:${Object.keys(items).length === 0 ? ' []' : ''}
${Object.entries(items).map(([item, { after: before = [], status: at = 'pending', extra = '' }]) => `      - id: ${item}
        title: "${item}"
        kind: behavior
        complexity: low
        status: ${at}
        depends_on: [${before.join(', ')}]
${extra}`).join('')}`;

const ledgerOf = (entries) => `project:\n  name: demo\nintents:\n${entries.join('')}`;

/** The entry of `cards`, whose piece an item of another intent reads. */
const cards = (status = 'pending') => intentEntry('cards', { status, items: { 'card-store': { status } } });

/** The spec of an item that names `builds` under `builds_on`. */
const holdSpec = (id, { after = [], builds = [], intent = 'page', editable = `src/${id}.ts` } = {}) => `---
id: ${id}
title: "${id}"
intent: ${intent}
status: pending
depends_on: [${after.join(', ')}]
---

# Work Item: ${id}

## Execution Manifest

context:
  required:
    - path: src/a.ts
      reason: why
  patterns:
    - path: src/b.ts
      reason: why
  tests:
    - path: src/a.test.ts
      reason: why
ownership:
  editable:
    - ${editable}
${buildsOn(builds)}`;

const PAGE = '.specs-inferno/intents/page/work-items';

/** Each spec of `items`, by its path from the root; an item with `spec: null` has none. */
const specsOf = (items) => Object.fromEntries(Object.entries(items).filter(([, item]) => item.spec !== null)
  .map(([id, item]) => [`${PAGE}/${id}.md`, item.spec || holdSpec(id, item)]));

/** A project outside git that holds `page` with `items`, after the intents `after`, beside `entries`. Returns its root and ledger. */
function shelf({ items, after = ['cards'], entries = [cards()], status = 'pending' }) {
  const root = tempDir('inferno-holds-');
  const put = (rel, body) => {
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    writeFile(path.join(root, rel), body, 'utf8');
  };
  put('.specs-inferno/state.yaml', ledgerOf([intentEntry('page', { status, after, items }), ...entries]));
  for (const [rel, body] of Object.entries(specsOf(items))) put(rel, body);
  return { root, put, file: path.join(root, '.specs-inferno/state.yaml') };
}

module.exports = { CARDS, PAGE, buildsOn, cards, holdSpec, intentEntry, ledgerOf, shelf, specsOf };
