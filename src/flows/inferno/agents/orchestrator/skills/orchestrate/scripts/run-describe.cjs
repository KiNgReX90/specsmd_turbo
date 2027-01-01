'use strict';

/**
 * The handle of a spawn, as each dispatch prints it: `describe <item> <first 8 of its dispatch id> <role>`,
 * or `describe intent <intent> <role>` for one that is about no item.
 *
 * The description of an agent call is the one text of it the host's task notification and hooks
 * carry. Left to free words it named neither the item nor the dispatch, so which agent built or
 * reviewed what could only be read out of the prompts. The orchestrator opens the description of
 * each spawn, and the summary of each correction, with this line. A builder's names its own dispatch
 * and every item of its chain. A reviewer, a scanner and an oracle have none of their own, so theirs
 * names the dispatch of the item on record, and `-` while there is none.
 */

const { currentRecords, itemsOf } = require('./run-dispatch.cjs');

/** The role an agent of the flow plays, from its name on either host. */
const roleOf = (agent) => String(agent).replace(/^specsmd[-_]inferno[-_]/, '').replace(/_/g, '-');

/** The handle of the builder of `items` under dispatch `id`. */
const builderHandle = (items, id, agent) => `${items.join(',')} ${id.slice(0, 8)} ${roleOf(agent)}`;

/** The handle of an agent that reads `item` of the intent, or the whole intent without one. */
function readerHandle(tree, intentId, item, agent) {
  if (!item) return `intent ${intentId} ${roleOf(agent)}`;
  const record = currentRecords(tree).find((one) => one.assignment.intent === intentId && itemsOf(one).includes(item));
  return builderHandle([item], record ? record.dispatchId : '-', agent);
}

module.exports = { builderHandle, readerHandle, roleOf };
