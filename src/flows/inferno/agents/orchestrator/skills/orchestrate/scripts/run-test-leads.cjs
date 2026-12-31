'use strict';

/**
 * What a test says itself that leads to each step of all it does, by the `cells` that run-test-done.cjs keeps of that.
 *
 * A step of a shared helper may be called in a hundred thousand ways, and an answer asks this for each place where one is found. So it is not climbed
 * from the step up, but read once, down from what the test says itself.
 *
 * Node builtins only: the scripts run inside projects with no node_modules.
 */

const { groupBy, held } = require('./run-test-states.cjs');

const NONE = [];

/** Tells it for the runs of tests, where `saidOf` gives the values that a step is given as a text. */
function leadsOver(saidOf) {
  const [owned, leads] = [new WeakMap(), new WeakMap()];
  /** The steps that a test says itself, `owns`, and which of them lead to a cell, one bit for each: all of them may reach each cell of a large helper. */
  const leadsIn = (cells) => held(leads, cells, () => {
    const [next, all] = [new Map(), [...cells.values()].flatMap((by) => [...by.values()])];
    for (const cell of all) if (!cell.isOwn) for (const on of cell.by) if (on?.cell) held(next, on.cell, () => new Set()).add(cell);
    const owns = all.filter(({ isOwn }) => isOwn);
    const [bits, open] = [new Map(owns.map((cell, at) => [cell, 1n << BigInt(at)])), new Set(owns)];
    for (const cell of open) {
      // It is read again where more of them lead to it than when it was.
      open.delete(cell);
      const mine = bits.get(cell);
      next.get(cell)?.forEach((each) => {
        const had = bits.get(each) ?? 0n;
        if ((had | mine) !== had) { bits.set(each, had | mine); open.add(each); }
      });
    }
    return (cell) => { const some = bits.get(cell) ?? 0n; return owns.filter((_, at) => (some >> BigInt(at)) & 1n).map(({ step }) => step); };
  });
  /** What a test says itself that leads to the entry `one` of all it does, `run`, by the `cells` of that. */
  return (run, cells, one) => {
    const own = held(owned, run, () => groupBy(run.filter(({ name }) => name === null), ({ step }) => step));
    return new Set(leadsIn(cells)(cells.get(one.step)?.get(saidOf(one.given))).flatMap((step) => own.get(step) || NONE).flatMap(({ full, words }) => [full, ...words]));
  };
}

module.exports = { leadsOver };
