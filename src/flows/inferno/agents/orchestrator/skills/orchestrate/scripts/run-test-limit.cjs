'use strict';

/**
 * Where the read of an item's tests ends (run-test-went.cjs), so that it does with a word: at a weight, in characters read, or where node's heap is all
 * but full, since a process that dies there says nothing. Only what `weigh` throws is the size: node's own `RangeError`, a full stack or a text too long
 * for it, is one that the read fails by.
 *
 * What a heap holds is in part what nobody asks for any more, which node takes out only when it has to. So that is taken out here before a read is ended,
 * and only what stays counts. Node also ends a process where four fifths of its heap stay and it is mostly busy with taking out the rest, though the read
 * would come to its end. That is let go here: such a read is slow, and it ends in an answer or at the limit above.
 *
 * Node builtins only: the scripts run inside projects with no node_modules.
 */

const v8 = require('node:v8');
const vm = require('node:vm');

/** The weights are set in millions, and node's heap in MB. */
const [MILLION, MB] = [1e6, 2 ** 20];
/** As much as is judged in one go, in millions of characters read: a thousand commits over a whole suite, which takes a minute or two. */
const MOST = 25;
/**
 * The same where an answer is weighed: that is held against what each test runs as well, with some 120 for each step that is met on a way of its own.
 * An item whose answer is not judged waits for a person, which is worse than three minutes.
 */
const ANSWERED = 40;

/**
 * How large one of the three parts is that node keeps of its limit for what is new, in MB: what stays has the rest. It is 16 in node 20 and 64 in node 24,
 * which fills no more than 16 of it by itself.
 */
const [PART, LARGE] = [16, 64];
const flags = [process.env.NODE_OPTIONS, ...process.execArgv].join(' ');
/** What the flags of this process set for one of the parts of the heap, or NaN. */
const setBy = (name) => Number(new RegExp(`.*--max[-_]${name}[-_]space[-_]size[= ](\\d+)`, 's').exec(flags)?.[1]);
/** The parts of this process, and whether a share of the memory of the machine is set for what stays. */
const [old, semi, isShare] = [setBy('old'), setBy('semi'), /--max[-_]old[-_]space[-_]size[-_]percentage/.test(flags)];
/**
 * What its `limit` in MB has for what stays: what the flags set, or what is left beside the largest parts that a node takes by itself. Those are smaller in
 * a small heap that it takes by itself, on a machine with little memory, and not in one that the flags set.
 */
const roomOf = (limit) => (old > 0 ? old : limit - 3 * (semi || (isShare ? LARGE : Math.min(LARGE, limit / 32))));
/** What has to stay free of that where the flags make the parts larger: node ends where there is no room for one. */
const FREE = Math.max(0, (semi || PART) - PART);
/** How much is weighed between two looks at the heap: a look takes a microsecond, and so much some hundred kB of the heap. */
const EACH = 4096;
/** What was weighed since the last look, whether half of the heap was in use then, and how much may be before what nobody holds is taken out again. */
const seen = { weight: 0, half: false, next: 0 };
/** Takes out of the heap what nobody holds any more. */
let sweep = () => {
  v8.setFlagsFromString('--expose-gc');
  sweep = vm.runInNewContext('gc');
  v8.setFlagsFromString('--no-expose-gc');
  sweep();
};
const heapLimit = () => Math.round(v8.getHeapStatistics().heap_size_limit / MB);

/** Whether what stays in the heap comes within a tenth of what may. */
function isFull() {
  const used = () => v8.getHeapStatistics().used_heap_size;
  const room = roomOf(v8.getHeapStatistics().heap_size_limit / MB) * MB;
  if (!seen.half && used() > room / 2) {
    seen.half = true;
    v8.setFlagsFromString('--no-detect-ineffective-gcs-near-heap-limit');
  }
  const end = Math.min(room * 0.9, room - FREE * MB);
  if (used() < Math.max(end, seen.next)) return false;
  sweep();
  const stays = used();
  // Not again at once: that is as slow as the heap is large.
  seen.next = (stays + room) / 2;
  return stays >= end;
}

/** The errors that say the size, each with the `heap` in MB where that was the limit. */
const larges = new WeakMap();
function tooLarge(by) {
  const error = new RangeError(by.heap ? `This is too large to judge in node's heap of ${by.heap} MB.` : 'This is too large to judge.');
  larges.set(error, by);
  return error;
}
/** What an error says of the size, `{ heap }` or `{}`, or null where it is another. */
const largeBy = (error) => larges.get(error) ?? null;

/** Adds to the `weight` of `load`, and fails where that is more than is judged, or than its own `most`, or where the heap is all but full. */
function weigh(load, more) {
  load.weight = (load.weight || 0) + more;
  if (load.weight > (load.most ?? MOST * MILLION)) throw tooLarge({});
  seen.weight += more;
  if (seen.weight < EACH) return;
  seen.weight = 0;
  if (isFull()) throw tooLarge({ heap: heapLimit() });
}

/** How many things that are looked up weigh as much as a character that is read, and how many that are kept as much as one that is looked up. */
const [LOOKS, KEPT] = [10, 10];
/** Adds `many` things that are looked up, which read no text and take time all the same. */
const counts = (load, many) => weigh(load, many / LOOKS);
/** Adds `many` things that are only gone through, since what is asked of them is kept. */
const recalls = (load, many) => counts(load, many / KEPT);

/** The heap in words, with the way to raise it. */
const heapWords = (heap = heapLimit()) => `in node's heap of ${heap} MB, which NODE_OPTIONS=--max-old-space-size=<MB> raises`;
/** The size in words, with what set the limit: the `heap`, or `most` million, or neither where that is not told. */
const sizeWords = ({ heap } = {}, most = null) => `its files are too large to judge${heap ? ` ${heapWords(heap)}` : most ? ` within ${most} million` : ''}`;

module.exports = { ANSWERED, MILLION, counts, heapWords, largeBy, recalls, sizeWords, weigh };
