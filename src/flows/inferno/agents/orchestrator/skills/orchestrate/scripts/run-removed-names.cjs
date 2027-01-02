'use strict';

/**
 * What a hand-back says of the tests and the assertions it took out: `accept-dispatch --removed`, as the record of its dispatch keeps it.
 * What each of them needs, and whether a name holds, is told by run-test-removed.cjs.
 */

const { RunError } = require('./run-error.cjs');

const squash = (text) => String(text).replace(/\s+/g, ' ').trim();
const bare = (text) => String(text).replace(/\s+/g, '');

const WAYS = { held_by: '<file>: <title>', left: '<the criterion or the Edge Cases row that left the spec>', ended_by: '<the criterion of the item that ends its case>' };
const KEYS = ['gone', 'assertion', ...Object.keys(WAYS)];
const USAGE = `--removed is a JSON array with one entry for each test and each assertion that is gone: '[{"gone":"<file>: <title>","held_by":"${WAYS.held_by}"}]', ` +
  `or "left":"${WAYS.left}" in the place of held_by, with "assertion":"<its code>" for one out of a test that stays`;
const keyOf = ({ gone, assertion }) => JSON.stringify([bare(gone), bare(assertion ?? '')]);
const wayOf = (entry) => Object.keys(WAYS).find((way) => entry[way] !== undefined);

/** What `--removed` of an accept says, as its record keeps it. Undefined without the flag, which accept-dispatch refuses for an old intent before this reads it (`refuseFlags` in run-rules.cjs). */
function removedOf(text) {
  if (text === undefined) return undefined;
  const refused = (problem) => new RunError(problem ? `--removed: ${problem}. ${USAGE}` : USAGE, 'BAD_ARGS', 1);
  let given;
  try {
    given = JSON.parse(text);
  } catch (error) {
    throw refused();
  }
  if (!Array.isArray(given)) throw refused();
  return given.map((raw, index) => {
    const bad = (problem) => refused(`entry ${index + 1} ${problem}`);
    if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) throw bad('is no object');
    const unknown = Object.keys(raw).filter((key) => !KEYS.includes(key));
    if (unknown.length > 0) throw bad(`holds ${unknown.join(', ')}, and an entry holds ${KEYS.join(', ')} alone`);
    const ways = Object.keys(WAYS).filter((way) => raw[way] !== undefined);
    for (const key of ['gone', ...Object.keys(raw)]) if (typeof raw[key] !== 'string' || /^(?:<.*>)?$/s.test(raw[key].trim())) throw bad(`has no ${key}`);
    if (ways.length === 0) throw bad('names neither held_by nor left nor ended_by');
    if (ways.length > 1) throw bad(`names ${ways.join(' and ')}, and one alone answers it`);
    if (!raw.gone.includes(': ') && ways[0] !== 'ended_by') throw bad('names a file under gone, which goes whole by ended_by alone: name each test of it');
    return Object.fromEntries(KEYS.filter((key) => raw[key] !== undefined).map((key) => [key, squash(raw[key])]));
  });
}

/** A completion with what its hand-back said of the tests it took out, beside what an earlier accept of it said. */
const withRemoved = (completion, removed) => (removed ? { ...completion, removed: [...new Map([...(completion.removed || []), ...removed].map((entry) => [keyOf(entry), entry])).values()] } : completion);

module.exports = { WAYS, bare, keyOf, removedOf, squash, wayOf, withRemoved };
