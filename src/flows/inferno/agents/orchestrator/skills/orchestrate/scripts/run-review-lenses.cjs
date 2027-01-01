'use strict';

/**
 * The lenses an item is reviewed through, and where each writes its file:
 *
 *   .specs-inferno/intents/<intent>/reviews/<item>.yaml           contract: does it do what its spec says
 *   .specs-inferno/intents/<intent>/reviews/quality/<item>.yaml   quality: is its code sound (run-review-quality.cjs)
 *   .specs-inferno/intents/<intent>/reviews/breaker/<item>.yaml   breaker: what an attack breaks (run-review-breaker.cjs)
 *
 * The one list of them. Whoever asks which lens wrote a file, or where a lens writes, asks here, so that a file of one
 * lens is never held to the print, the rules or the copy of another. The contract and the quality lens read every round
 * of the item (`EVERY_ROUND`). The breaker goes out once, at the first review.
 */

const path = require('path');

const lib = require('./run-lib.cjs');

const LENSES = ['contract', 'quality', 'breaker'];
/** The lenses that read a later round of an item too. */
const EVERY_ROUND = LENSES.filter((lens) => lens !== 'breaker');
/** The lenses whose files lie in a folder of their own name under `reviews/`. */
const FOLDERS = LENSES.filter((lens) => lens !== 'contract');

/** Where `lens` writes its review of an item, relative to the tree. */
const lensPath = (intentId, itemId, lens) =>
  path.join(lib.SPECS_DIR, 'intents', intentId, 'reviews', ...(FOLDERS.includes(lens) ? [lens] : []), `${itemId}.yaml`);

/** The lens that wrote the review file `rel` of an item, by the folder it lies in. */
const lensOf = (rel) => FOLDERS.find((lens) => rel.split(path.sep).join('/').includes(`/reviews/${lens}/`)) || 'contract';

/** The file `lens` writes for the item of `context`, a review step's. */
const fileOf = ({ rel, qualityRel, breakerRel }, lens) => ({ contract: rel, quality: qualityRel, breaker: breakerRel })[lens];

/** What a line calls the files one record of `lenses` signs. */
const filesOf = (lenses) => ['it', 'both files', 'all three files'][lenses.length - 1];

module.exports = { EVERY_ROUND, FOLDERS, LENSES, fileOf, filesOf, lensOf, lensPath };
