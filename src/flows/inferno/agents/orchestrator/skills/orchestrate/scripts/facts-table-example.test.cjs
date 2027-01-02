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

/** A parcel that keeps its status to itself, so its methods and its getter work on that very object alone. */
class Parcel {
  #status = 'sent';

  get status() { return this.#status; }

  says(word) { return `${word} ${this.#status}`; }
}

/** What is wrong where `ask` reads `input` of `store`, and nothing else, and has to get `real`. */
const through = (store, input, real, ask) => problemsOf({ sets: { [input]: ['there'] }, outcomes: { there: real }, plant: () => store, says: ask });

test('a store that answers only as itself gives its real values: a Map, a class with a private field and a frozen object', () => {
  const rows = new Map([['status', 'sent']]);
  assert.deepEqual(through(rows, 'get', 'sent', (store) => store.get('status')), []);
  assert.deepEqual(through({ parcel: rows }, 'parcel.get', 'sent', ({ parcel }) => parcel.get('status')), []);
  assert.deepEqual(through({ parcel: rows }, 'parcel.size', 1, ({ parcel }) => parcel.size), []);
  assert.deepEqual(through(new Parcel(), 'says', 'is sent', (store) => store.says('is')), []);
  assert.deepEqual(through({ parcel: new Parcel() }, 'parcel.says', 'is sent', ({ parcel }) => parcel.says('is')), []);
  assert.deepEqual(through({ parcel: new Parcel() }, 'parcel.status', 'sent', ({ parcel }) => parcel.status), []);
  const frozen = Object.freeze({ parcel: Object.freeze({ status: 'sent', says: (word) => `${word} sent` }), own: Object.freeze(new Parcel()), lines: Object.freeze(['book']) });
  assert.deepEqual(through(frozen, 'parcel.status', 'sent', ({ parcel }) => parcel.status), []);
  assert.deepEqual(through(frozen, 'parcel.says', 'is sent', ({ parcel }) => parcel.says('is')), []);
  assert.deepEqual(through(frozen, 'own.says', 'is sent', ({ own }) => own.says('is')), []);
  assert.deepEqual(through(frozen, 'lines.0', 'book', ({ lines }) => Array.isArray(lines) && lines[0]), []);
});

test('a store with one value that can never change is read and written as itself', () => {
  const order = Object.defineProperties({ note: 'none' }, { total: { value() { return 12; } }, parcel: { value: { status: 'sent' } } });
  assert.deepEqual(through({ order }, 'order.total', 12, (store) => store.order.total()), []);
  assert.deepEqual(through(order, 'parcel.status', 'sent', (store) => store.parcel.status), []);
  assert.deepEqual(through({ order }, 'order.note', 'at the door', (store) => {
    store.order.note = 'at the door';
    return store.order.note;
  }), []);
  assert.equal(order.note, 'at the door');
});

test('such a store is read under the same record: a call by its name, and a column of a frozen one', () => {
  const reads = (store, ask) => through(store, 'parcel.status', 'sent', (held) => [ask(held), held.parcel.status][1]);
  assert.deepEqual(reads({ parcel: new Parcel() }, ({ parcel }) => parcel.says('is')), ['the code reads parcel.says, which the table does not hold']);
  const frozen = Object.freeze({ parcel: Object.freeze({ status: 'sent', note: 'at the door' }), rate: 2 });
  assert.deepEqual(reads(frozen, ({ parcel }) => parcel.note), ['the code reads parcel.note, which the table does not hold']);
  assert.deepEqual(reads(frozen, ({ parcel }) => Object.keys(parcel).join() === 'status,note' || assert.fail('not all its columns')), ['the code reads parcel.*, which the table does not hold']);
  assert.deepEqual(reads(frozen, (store) => 'refund' in store), ['the code reads refund, which the table does not hold']);
});

test('a function of the store keeps what it holds itself, and the receiver a caller gives it', () => {
  const ask = Object.assign(function ask() { return this.status; }, { limit: 5 });
  const store = { parcel: { status: 'sent', ask } };
  assert.deepEqual(through(store, 'parcel.ask', 5, ({ parcel }) => parcel.ask.limit), []);
  assert.deepEqual(through(store, 'parcel.ask', 'packed', ({ parcel }) => parcel.ask.call({ status: 'packed' })), []);
});
