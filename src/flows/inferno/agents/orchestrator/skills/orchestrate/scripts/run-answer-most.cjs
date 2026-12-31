'use strict';

/**
 * `verify-item --read-most <millions>`: how far one call reads to weigh an answer for a test put back (run-test-answer.cjs), where the usual limit
 * (run-test-limit.cjs) is too low for its item. It decides nothing of a step: a read that comes to its end tells the same within any limit.
 *
 * It counts only for an answer, given in that call or standing in the last proof of one of its items. A limit that is not the usual one stands in the
 * proof as `read_most`, beside the `load` of that read, `files`, `steps` and `weight`, and the next call takes it from there, the highest of its items.
 *
 * Node builtins only: the scripts run inside projects with no node_modules.
 */

const { RunError } = require('./run-lib.cjs');
const { ANSWERED, MILLION, heapWords, sizeWords } = require('./run-test-limit.cjs');

const FOR = 'how many millions verify-item reads at most to weigh an answer for a test put back';
/** How many times as far the call reads that is printed where a read came to its limit. */
const TIMES = 10;

const misuse = (text) => { throw new RunError(text, 'BAD_ARGS', 1); };

/** Refuses the flag on any other step, on a call that only waits, and with a value that is no limit. */
function mostUsage(command, { read_most: most, wait }) {
  if (most === undefined) return;
  if (command !== 'verify-item') misuse(`${command} takes no --read-most: it says ${FOR}`);
  if (wait) misuse('verify-item takes --read-most on the call that runs the checks, and not with --wait');
  if (!/^[1-9]\d*$/.test(most) || Number(most) < ANSWERED) misuse(`--read-most ${JSON.stringify(most)} is no whole number of ${ANSWERED} or more: it says ${FOR}`);
}

/** Refuses the flag where the call has no answer and none stands in the last proof of its items `ids`, as `isGiven` tells. */
function refuseMost({ read_most: most }, ids, isGiven) {
  if (most !== undefined && !isGiven) misuse(`--read-most ${most} is for no answer: it says ${FOR}, so give it beside --put-back and --because, or where the last proof of ${ids.join(', ')} holds an answer`);
}

/** The limit in millions of a call: its own, or the highest that the last `proofs` of its items were read with, or the usual one. */
const mostOf = ({ read_most: most }, proofs) => (most === undefined ? Math.max(ANSWERED, ...proofs.map((proof) => proof?.read_most).filter(Number.isFinite)) : Number(most));

/** The limit in millions that the printed call has where a read came to `most`, or null where that was the heap: a higher one is no way on then. */
const nextMost = ({ heap }, most) => (heap ? null : most * TIMES);
/** The line that says how a read which came to its limit, `by` that or the heap, goes on by `call`. */
const readsOnLine = (by, most, call) => `an answer is not weighed below: ${sizeWords(by, most)}; to let one call read on${by.heap ? '' : `, which may take an hour, ${heapWords()}`}: ${call}`;

/** What the proof says of a read within `most` million that weighed `load`, or that came to no end where that is null. */
const readKeys = (most, load) => (most === ANSWERED ? {} : { read_most: most, ...(load && { load }) });
/** The line that tells the readers of an item's review how far past the usual limit an answer was read for, by the `load` of its proof, or none. */
const pastLines = ({ load }) => (load?.weight > ANSWERED * MILLION ? [`    the read behind it went past the usual limit of ${ANSWERED} million: ${(load.weight / MILLION).toFixed(1)} million`] : []);

module.exports = { mostOf, mostUsage, nextMost, pastLines, readKeys, readsOnLine, refuseMost };
