'use strict';

/** The worked example of a table over facts (facts-table-example.cjs), run over the line an order shows: green as it is, and red on each way such a table falls short. */

const assert = require('node:assert/strict');
const test = require('node:test');

const { problemsOf } = require('./facts-table-example.cjs');
const { factsIn, namedIn } = require('./run-facts.cjs');

const STATUS = ['packed', 'sent'];
const SETS = { 'order.paid': ['yes', 'no', 'failed'], 'parcel.status': [...STATUS, 'absent'] };
const OUTCOMES = {
  'yes + packed': 'ready', 'yes + sent': 'on its way', 'yes + absent': 'being packed',
  'no + packed': 'waits for payment', 'no + sent': 'on its way, unpaid', 'no + absent': 'waits for payment',
  'failed + packed': 'cannot tell', 'failed + sent': 'on its way', 'failed + absent': 'cannot tell',
};
const plant = (row) => ({
  order: {
    get paid() {
      if (row['order.paid'] === 'failed') throw new Error('the store does not answer');
      return row['order.paid'] === 'yes';
    },
    note: 'paid at the door',
  },
  parcel: { status: row['parcel.status'] === 'absent' ? undefined : row['parcel.status'] },
});
function says({ order, parcel }) {
  const sent = parcel.status === 'sent';
  let paid;
  try {
    paid = order.paid;
  } catch (error) {
    return sent ? 'on its way' : 'cannot tell';
  }
  if (!paid) return sent ? 'on its way, unpaid' : 'waits for payment';
  return sent ? 'on its way' : parcel.status ? 'ready' : 'being packed';
}
const problems = (also = {}) => problemsOf({ sets: SETS, outcomes: OUTCOMES, plant, says, ...also });

test('the whole table over the inputs the code reads is green, and its outcomes name every combination of the mark', () => {
  assert.deepEqual(problems(), []);
  const [{ facts }] = factsIn('\n## Acceptance Criteria\n\n- [ ] It says so (facts: order.paid = yes | no | failed; parcel.status = packed | sent | absent)\n');
  assert.deepEqual([...namedIn(JSON.stringify(OUTCOMES), facts)].sort(), Object.keys(OUTCOMES).sort());
});

test('code that reads a column outside the set is red, the column named', () => {
  const peeks = (store) => (store.order.note === '' ? 'no note' : says(store));
  assert.deepEqual(problems({ says: peeks }), ['the code reads order.note, which the table does not hold']);
  // What `plant` never made is what a table forgets: a whole one, a value beside the tables, a question whether it is there and a walk over all.
  const first = (ask) => problems({ says: (store) => [ask(store), says(store)][1] });
  assert.deepEqual(first((store) => store.refund?.at), ['the code reads refund, which the table does not hold']);
  assert.deepEqual(first((store) => store.closed), ['the code reads closed, which the table does not hold']);
  assert.deepEqual(first((store) => 'note' in store.order), ['the code reads order.note, which the table does not hold']);
  assert.deepEqual(first((store) => Object.keys(store.parcel)), ['the code reads parcel.*, which the table does not hold']);
  assert.deepEqual(first((store) => 'refund' in store), ['the code reads refund, which the table does not hold']);
});

test('code that throws on a combination is red on that one, by name', () => {
  const bare = (store) => (store.order.paid ? says(store) : says(store));
  assert.deepEqual(problems({ says: bare }), ['packed', 'sent', 'absent'].map((status) => `failed + ${status} throws the store does not answer`));
});

test('a value that drops out of a set, a combination without an outcome and a wrong outcome are red', () => {
  assert.deepEqual(problems({ sets: { ...SETS, 'parcel.status': ['packed', 'absent'] } }), ['yes', 'no', 'failed'].map((paid) => `${paid} + sent is no combination of the sets`));
  const { 'no + sent': gone, ...rest } = OUTCOMES;
  assert.deepEqual(problems({ outcomes: rest }), ['no + sent has no expected outcome'], gone);
  assert.deepEqual(problems({ outcomes: { ...OUTCOMES, 'no + sent': 'on its way' } }), ['no + sent gives on its way, unpaid and not on its way']);
});
