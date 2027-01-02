'use strict';

/**
 * A worked example of the test a criterion over facts owes (run-facts.cjs), for a builder to write again in the host's own language and test
 * runner. It is no library: a host's test never loads it. Its own test runs it over a small shop (facts-table-example.test.cjs).
 *
 *   SETS      every input the code reads, as `<table>.<column>`, with every value it can have: the present ones, taken from the code or the
 *             schema and never written out again, `absent`, and `failed` for a read that errors
 *   OUTCOMES  what must come out, by combination, written as `<value> + <value>` in the order of SETS
 *   plant     puts one combination into the real store and gives that store back. A read fails there by a real cause, as a dropped table, a
 *             closed handle, a file that is gone or, for one column alone, a column a migration has not added yet, and never by a double of the store
 *   says      the code under test, over that store
 *
 *   assert.deepEqual(problemsOf({ sets: SETS, outcomes: OUTCOMES, plant, says }), []);
 *
 * So the test is red on a combination without an outcome, on an outcome without a combination, on a wrong one, and on a read of an input the
 * table does not hold, which it names. On a database the record is made in the one function every query goes through. The record here goes
 * by two names, a table or a method and what is read of it, and is silent on what lies behind them: which row a `get('note')` asks for,
 * another table that a method reads on its way or hands to a callback, and what is read of what a column holds or its method gives back.
 */

/** Every combination of `sets`, each a value per input. */
const combinations = (sets) => Object.entries(sets).reduce((rows, [input, values]) => rows.flatMap((row) => values.map((value) => ({ ...row, [input]: value }))), [{}]);

// `watched` is about JavaScript alone: in another language write the record in the function every query goes through, and no proxy.

/** What stands behind each proxy. Whatever goes into the store goes in as that, so a method works on the store itself and knows what it is given. */
const behind = new WeakMap();
const bare = (value) => behind.get(value) || value;

/**
 * `target` as it is, with the name of all that is read or asked of it given to `note`, `*` for a walk over the whole of it and `()` for a call
 * of it, and what it holds or a method of it gives back passed through `inner` under that name. A proxy may not contradict what it stands on,
 * and a frozen object allows no other value, so this one stands on an empty object of the same kind and asks `target` everything.
 */
function watched(target, note, inner = (value) => value) {
  const asked = (method, self, given, name) => inner(Reflect.apply(method, bare(self), given.map(bare)), name);
  const empty = typeof target === 'function' ? () => {} : Array.isArray(target) ? [] : {};
  const seen = new Proxy(Object.setPrototypeOf(empty, Object.getPrototypeOf(target)), {
    get: (_, key, at) => {
      const name = String(key);
      note(name);
      const value = Reflect.get(target, key, bare(at));
      if (typeof value !== 'function' || key === 'constructor') return inner(value, name);
      return new Proxy(value, { apply: (method, self, given) => asked(method, self, given, name) });
    },
    apply: (_, self, given) => {
      note('()');
      return asked(target, self, given, '()');
    },
    has: (_, key) => {
      note(String(key));
      return key in target;
    },
    ownKeys: () => {
      note('*');
      return Reflect.ownKeys(target);
    },
    set: (_, key, value, at) => Reflect.set(target, key, bare(value), bare(at)),
    defineProperty: (_, key, own) => Reflect.defineProperty(target, key, own),
    deleteProperty: (_, key) => Reflect.deleteProperty(target, key),
    // A walk asks this of each name, so it notes none, and `Object.hasOwn` goes unseen. An empty array has a fixed `length` of its own, and this one has to read like it.
    getOwnPropertyDescriptor: (_, key) => {
      const own = Reflect.getOwnPropertyDescriptor(target, key);
      const stands = Array.isArray(target) && key === 'length';
      return own && { ...own, configurable: !stands, ...(stands && { writable: true }) };
    },
  });
  behind.set(seen, target);
  return seen;
}

/** `store` as it is, with every table and every column the code reads of it added to `reads`, also one that `plant` never made. */
const recorded = (store, reads) => watched(store, (table) => reads.add(table), (columns, table) =>
  (columns === null || typeof columns !== 'object' ? columns : watched(columns, (column) => reads.add(`${table}.${column}`))));

/** What is wrong with the code under test or with its table, one line each. */
function problemsOf({ sets, outcomes, plant, says }) {
  const [reads, names] = [new Set(), new Set()];
  const rows = combinations(sets).flatMap((row) => {
    const name = Object.values(row).join(' + ');
    names.add(name);
    const store = recorded(plant(row), reads);
    let said;
    try {
      said = says(store);
    } catch (error) {
      return [`${name} throws ${error.message}`];
    }
    if (!Object.hasOwn(outcomes, name)) return [`${name} has no expected outcome`];
    return said === outcomes[name] ? [] : [`${name} gives ${said} and not ${outcomes[name]}`];
  });
  const held = (input) => Object.keys(sets).some((one) => one === input || one.startsWith(`${input}.`));
  return [
    ...rows,
    ...Object.keys(outcomes).filter((name) => !names.has(name)).map((name) => `${name} is no combination of the sets`),
    ...[...reads].filter((input) => !held(input)).map((input) => `the code reads ${input}, which the table does not hold`),
  ];
}

module.exports = { problemsOf };
