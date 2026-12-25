'use strict';

/**
 * Fixtures for a finding explained to the owner: a host with `review.explain` and its writing rules,
 * an explanation as a reviewer writes it under a finding, and the found file read back. Shared by
 * run-review-explain.test.cjs and run-review-explain-intent.test.cjs.
 */

const fs = require('node:fs');
const path = require('node:path');

const lib = require('./run-lib.cjs');
const { CONFIG } = require('./review-fixture.cjs');

const RULES = 'docs/REVIEW-EXPLAINED.md';
const FOUND = '.specs-inferno/intents/alpha/found/a-one.yaml';
/** The host config with `lines` under its review section, by default the key with both its values. */
const asking = (lines = `  explain:\n    language: Dutch\n    rules: ${RULES}\n`) => CONFIG.replace('review:\n', `review:\n${lines}`);
const HOST = { config: asking(), files: { [RULES]: '# How a finding is explained\n' } };

const TOLD = {
  kind: 'app',
  title: 'A gift card can hold any amount',
  wrong: 'A gift card holds 10 to 500. The shop takes any amount. The check is never called.',
  effect: 'A customer pays 5 and gets a card of 5000.',
  solution: 'Check the amount before the card is made.',
};
/** `texts` as the reviewer writes them under a finding whose keys stand four columns in. */
const explain = (texts = TOLD) => `    explain:\n${Object.entries(texts).map(([key, text]) => `      ${key}: ${JSON.stringify(text)}\n`).join('')}`;

const read = (tree, rel) => fs.readFileSync(path.join(tree, rel), 'utf8');
const found = (tree, rel = FOUND) => lib.parseYaml(read(tree, rel));
/** The lines of a dispatch that ask for the explanations. */
const asks = (out) => out.split('\n').filter((line) => /^ {2}explain /.test(line));

module.exports = { FOUND, HOST, RULES, TOLD, asking, asks, explain, found, read };
