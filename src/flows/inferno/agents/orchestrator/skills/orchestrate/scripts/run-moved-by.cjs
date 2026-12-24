'use strict';

/**
 * Who else may have written the paths that moved while a check ran, so a red a sibling's half-made
 * edit caused is not sent to the item's own builder.
 *
 * A path is a dispatch's when an open one owns it: current, not accepted, and of none of the items
 * the step lands. Of what is left, a committed file is a running record's or mutate's, which breaks
 * committed files, and any other a running lane's or step's, whose tests may leave a file in the
 * tree. A path none of them can have written is nobody's here, and its red is the builder's as before.
 */

const lib = require('./run-lib.cjs');
const busy = require('./run-busy.cjs');
const { currentRecords, itemsOf } = require('./run-dispatch.cjs');

/** `paths` with an owner that is not this step's: `[{ path, by }]`, in order. `landing` are the items the step lands. */
function besides(tree, paths, landing = []) {
  if (paths.length === 0) return [];
  const open = currentRecords(tree).filter((record) => record.phase !== 'accepted' && !itemsOf(record).some((id) => landing.includes(id)));
  const steps = busy.running(tree);
  const planter = steps.find((entry) => entry.step === 'record');
  const mutate = busy.mutating(tree);
  const reader = steps.find((entry) => entry.step !== 'record');
  const inHead = (file) => lib.git(tree, ['cat-file', '-e', `HEAD:${file}`], { tolerate: true }) !== null;
  return paths.map((file) => {
    const record = open.find((entry) => lib.ownedBy(file, entry.assignment.ownership.editable, tree));
    if (record) return { path: file, by: `dispatch ${record.dispatchId} for ${itemsOf(record).join(', ')}` };
    if (!planter && !mutate && !reader) return null;
    if (inHead(file)) return planter ? { path: file, by: busy.say(planter) } : mutate ? { path: file, by: `a mutate (pid ${mutate.pid})` } : null;
    return reader ? { path: file, by: busy.say(reader) } : null;
  }).filter(Boolean);
}

/** The line that names every other step alive in the tree, or null. */
function aliveLine(tree) {
  const mutate = busy.mutating(tree);
  const steps = busy.running(tree);
  const said = [...steps.map(busy.say), ...(mutate && !steps.some((entry) => entry.pid === mutate.pid) ? [`a mutate (pid ${mutate.pid})`] : [])];
  return said.length > 0 ? `running in the tree then: ${said.join('; ')}` : null;
}

module.exports = { aliveLine, besides };
