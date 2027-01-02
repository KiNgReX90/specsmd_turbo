'use strict';

/** The worked example of a table over facts (facts-table-example.cjs), run over the line an order shows: green as it is, and red on each way such a table falls short. */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { problemsOf } = require('./facts-table-example.cjs');
const { factsIn, namedIn } = require('./run-facts.cjs');
const { tempDir } = require('./test-temp.cjs');
const { writeFile } = require('./test-write.cjs');

const STATUS = ['packed', 'sent'];
const SETS = { 'order.paid': ['yes', 'no', 'failed'], 'parcel.status': [...STATUS, 'absent'] };
const OUTCOMES = {
  'yes + packed': 'ready', 'yes + sent': 'on its way', 'yes + absent': 'being packed',
  'no + packed': 'waits for payment', 'no + sent': 'on its way, unpaid', 'no + absent': 'waits for payment',
  'failed + packed': 'cannot tell', 'failed + sent': 'on its way', 'failed + absent': 'cannot tell',
};

/** The store of the shop: every read of a table goes through `table`, anew at each ask. */
const shop = (table) => ({
  get order() { return table('order'); },
  get parcel() { return table('parcel'); },
});
const FOLDER = tempDir('inferno-shop-');
const fileOf = (table) => path.join(FOLDER, `${table}.json`);
const ON_DISK = shop((table) => JSON.parse(fs.readFileSync(fileOf(table), 'utf8')));

/** What the tables hold for one combination. */
const rowsOf = (row) => ({
  order: { paid: row['order.paid'] === 'yes' },
  parcel: { status: row['parcel.status'] === 'absent' ? null : row['parcel.status'], note: 'left at the door' },
});

/** One combination in the store itself. Where the read of a table has to fail, its file is gone. */
function plant(row) {
  for (const [table, held] of Object.entries(rowsOf(row))) writeFile(fileOf(table), JSON.stringify(held));
  if (row['order.paid'] === 'failed') fs.rmSync(fileOf('order'));
  return ON_DISK;
}

function says(store) {
  const { status } = store.parcel;
  const sent = status === 'sent';
  let paid;
  try {
    paid = store.order.paid;
  } catch (error) {
    return sent ? 'on its way' : 'cannot tell';
  }
  if (!paid) return sent ? 'on its way, unpaid' : 'waits for payment';
  return sent ? 'on its way' : status ? 'ready' : 'being packed';
}

/** The same code without a word for a read that fails. */
const bare = (store) => (store.order.paid ? says(store) : says(store));
const problems = (also = {}) => problemsOf({ sets: SETS, outcomes: OUTCOMES, plant, says, ...also });

test('the whole table over the inputs the code reads is green, and its outcomes name every combination of the mark', () => {
  assert.deepEqual(problems(), []);
  const [{ facts }] = factsIn('\n## Acceptance Criteria\n\n- [ ] It says so (facts: order.paid = yes | no | failed; parcel.status = packed | sent | absent)\n');
  assert.deepEqual([...namedIn(JSON.stringify(OUTCOMES), facts)].sort(), Object.keys(OUTCOMES).sort());
});

test('code that reads a column outside the set is red, the column named', () => {
  const peeks = (store) => (store.parcel.note === '' ? 'no note' : says(store));
  assert.deepEqual(problems({ says: peeks }), ['the code reads parcel.note, which the table does not hold']);
  // What `plant` never made is what a table forgets: a whole one, a value beside the tables, a question whether it is there and a walk over all.
  const first = (ask) => problems({ says: (store) => [ask(store), says(store)][1] });
  assert.deepEqual(first((store) => store.refund?.at), ['the code reads refund, which the table does not hold']);
  assert.deepEqual(first((store) => store.closed), ['the code reads closed, which the table does not hold']);
  assert.deepEqual(first((store) => 'note' in store.parcel), ['the code reads parcel.note, which the table does not hold']);
  assert.deepEqual(first((store) => Object.keys(store.parcel)), ['the code reads parcel.*, which the table does not hold']);
  assert.deepEqual(first((store) => 'refund' in store), ['the code reads refund, which the table does not hold']);
});

test('code that throws on a combination is red on that one, by name', () => {
  const real = `ENOENT: no such file or directory, open '${fileOf('order')}'`;
  assert.deepEqual(problems({ says: bare }), ['packed', 'sent', 'absent'].map((status) => `failed + ${status} throws ${real}`));
});

test('a value that drops out of a set, a combination without an outcome and a wrong outcome are red', () => {
  assert.deepEqual(problems({ sets: { ...SETS, 'parcel.status': ['packed', 'absent'] } }), ['yes', 'no', 'failed'].map((paid) => `${paid} + sent is no combination of the sets`));
  const { 'no + sent': gone, ...rest } = OUTCOMES;
  assert.deepEqual(problems({ outcomes: rest }), ['no + sent has no expected outcome'], gone);
  assert.deepEqual(problems({ outcomes: { ...OUTCOMES, 'no + sent': 'on its way' } }), ['no + sent gives on its way, unpaid and not on its way']);
});

const sqlite = (() => {
  try {
    return require('node:sqlite');
  } catch (error) {
    return null;
  }
})();

test('the same table holds over a database in memory, where the read fails since its table is dropped', { skip: sqlite ? false : 'this Node has no node:sqlite' }, () => {
  const planted = (row) => {
    const db = new sqlite.DatabaseSync(':memory:');
    const { order, parcel } = rowsOf(row);
    db.exec('CREATE TABLE "order" (paid INTEGER); CREATE TABLE "parcel" (status TEXT, note TEXT)');
    db.prepare('INSERT INTO "order" VALUES (?)').run(Number(order.paid));
    db.prepare('INSERT INTO "parcel" VALUES (?, ?)').run(parcel.status, parcel.note);
    if (row['order.paid'] === 'failed') db.exec('DROP TABLE "order"');
    return shop((table) => db.prepare(`SELECT * FROM "${table}"`).get());
  };
  assert.deepEqual(problems({ plant: planted }), []);
  assert.deepEqual(problems({ plant: planted, says: bare }), ['packed', 'sent', 'absent'].map((status) => `failed + ${status} throws no such table: order`));
  // The handle itself works through the record too.
  assert.deepEqual(through({ db: new sqlite.DatabaseSync(':memory:') }, 'db.prepare', 1, ({ db }) => db.prepare('SELECT 1 AS one').get().one), []);
});

/** A parcel that keeps its status to itself, so its methods and its getter work on that very object alone. */
class Parcel {
  #status = 'sent';

  get status() { return this.#status; }

  says(word) { return `${word} ${this.#status}`; }

  same(other) { return #status in other && this === other; }
}

/** The store of the shop behind methods, as a product has it over its database. */
class Desk {
  #store;

  constructor(store) { this.#store = store; }

  order() { return this.#store.order; }

  parcel() { return this.#store.parcel; }
}

/** What is wrong where `ask` reads `input` of `store`, and nothing else, and has to get `real`. */
const through = (store, input, real, ask) => problemsOf({ sets: { [input]: ['there'] }, outcomes: { there: real }, plant: () => store, says: ask });
const unheld = (...inputs) => inputs.map((input) => `the code reads ${input}, which the table does not hold`);

test('what a method gives back is on the record under the name of that method', () => {
  const asked = (store) => says({ get order() { return store.order(); }, get parcel() { return store.parcel(); } });
  const desk = (row) => new Desk(plant(row));
  assert.deepEqual(problems({ plant: desk, says: asked }), []);
  assert.deepEqual(problems({ plant: desk, says: (store) => (store.parcel().refunded ? 'paid back' : asked(store)) }), unheld('parcel.refunded'));
  const shelf = new Map([['order', { paid: true, refunded: false }]]);
  assert.deepEqual(through(shelf, 'get.paid', true, (store) => store.get('order').paid && !store.get('order').refunded), unheld('get.refunded'));
  // A store that is a function itself has no method to name.
  const frozen = Object.freeze((table) => ({ [table]: 'sent', note: 'at the door' }));
  assert.deepEqual(through(frozen, '().parcel', 'sent', (store) => store('parcel').parcel), []);
  assert.deepEqual(through(frozen, '().parcel', 'sent', (store) => store('parcel').note && store('parcel').parcel), unheld('().note'));
  assert.deepEqual(through(Object.assign(() => 'sent', { rate: 2 }), 'rate', 2, (store) => store() && store.rate), unheld('()'));
});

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

test('such a store is read under the same record: a call by its name, and a column of a frozen one', () => {
  const reads = (store, ask) => through(store, 'parcel.status', 'sent', (held) => [ask(held), held.parcel.status][1]);
  assert.deepEqual(reads({ parcel: new Parcel() }, ({ parcel }) => parcel.says('is')), unheld('parcel.says'));
  const frozen = Object.freeze({ parcel: Object.freeze({ status: 'sent', note: 'at the door' }), rate: 2 });
  assert.deepEqual(reads(frozen, ({ parcel }) => parcel.note), unheld('parcel.note'));
  assert.deepEqual(reads(frozen, ({ parcel }) => Object.keys(parcel).join() === 'status,note' || assert.fail('not all its columns')), unheld('parcel.*'));
  assert.deepEqual(reads(frozen, (store) => 'refund' in store), unheld('refund'));
});

test('what goes into the store goes in as itself: an argument, the receiver of a bound method and a value that is written', () => {
  const [order, parcel] = [{ id: 1 }, new Parcel()];
  const store = { order, parcel, paid: new Map([[order, 'yes']]), last: {} };
  assert.deepEqual(through(store, 'paid.get', 'yes', (held) => held.paid.get(held.order)), unheld('order'));
  assert.deepEqual(through(store, 'parcel.same', true, (held) => held.parcel.same(held.parcel)), []);
  assert.deepEqual(through(store, 'parcel.says', 'is sent', (held) => held.parcel.says.bind(held.parcel)('is')), []);
  assert.deepEqual(through(store, 'last', 'done', (held) => (held.last = held.order) && 'done'), unheld('order'));
  assert.equal(store.last, order);
});

test('a write lands where the code under test makes it', () => {
  const fixed = Object.defineProperties({ note: 'none', gone: 1 }, { total: { value() { return 12; } }, parcel: { value: { status: 'packed' } } });
  const lines = Object.freeze(['book']);
  const store = { order: fixed, lines };
  const write = ({ order }) => {
    const mine = Object.create(order);
    mine.note = 'mine';
    order.note = 'at the door';
    delete order.gone;
    Object.defineProperty(order, 'rate', { value: 2, enumerable: true, configurable: true });
    order.late = true;
    return [mine.note, order.total(), order.parcel.status, Object.keys(order), Object.getOwnPropertyDescriptor(order, 'note').value].join();
  };
  const real = 'mine,12,packed,note,rate,late,at the door';
  assert.deepEqual(problemsOf({ sets: { 'order.note': ['there'], 'order.total': ['there'] }, outcomes: { 'there + there': real }, plant: () => store, says: write }), unheld('order.parcel', 'order.*'));
  assert.equal(fixed.note, 'at the door');
  assert.deepEqual(through(store, 'lines.*', '0,length', (held) => Reflect.ownKeys(held.lines).join()), []);
  assert.deepEqual(through(store, 'lines.*', '0', (held) => Object.keys(held.lines).join()), []);
  assert.deepEqual(through(store, 'lines', true, (held) => Symbol.iterator in held.lines), unheld('lines.Symbol(Symbol.iterator)'));
  assert.deepEqual(through(store, 'lines', 1, (held) => Object.getOwnPropertyDescriptor(held.lines, 'length').value), []);
});

test('a read of one line walks over no other', () => {
  let walks = 0;
  const lines = new Proxy(['book', 'pen'], { ownKeys: (at) => { walks += 1; return Reflect.ownKeys(at); } });
  assert.deepEqual(through({ lines }, 'lines.1', 'pen', (store) => store.lines[1]), []);
  assert.equal(walks, 0);
});

test('a class is known by its name and its constructor, and a function keeps what it holds and the receiver a caller gives it', () => {
  assert.deepEqual(through({ parcel: new Parcel() }, 'parcel.constructor', true, ({ parcel }) => parcel.constructor === Parcel && parcel instanceof Parcel), []);
  const ask = Object.assign(function ask() { return this.status; }, { limit: 5 });
  const store = { parcel: { status: 'sent', ask } };
  assert.deepEqual(through(store, 'parcel.ask', 5, ({ parcel }) => parcel.ask.limit), []);
  assert.deepEqual(through(store, 'parcel.ask', 'packed', ({ parcel }) => parcel.ask.call({ status: 'packed' })), []);
  const named = { parcel: { status: 'sent', get label() { return `is ${this.status}`; } } };
  assert.deepEqual(through(named, 'parcel.label', 'is mine', ({ parcel }) => Object.create(parcel, { status: { value: 'mine' } }).label), []);
});
