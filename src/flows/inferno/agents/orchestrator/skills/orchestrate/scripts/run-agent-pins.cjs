'use strict';

/**
 * The model a dispatch names for a role that has to run on the one its agent is pinned to, and the line that says so.
 *
 * The cross-check reads on another model than the planner, and so do the scouts. A host's agent call takes the name of a
 * model family alone, so a launcher that passed the pinned model on would get the newest of that family.
 */

const fs = require('fs');

/** The model and effort an agent file pins in its front matter, '' for one it does not. */
function pinsOf(file) {
  const [, front] = /^---\n([\s\S]*?)\n---/.exec(fs.readFileSync(file, 'utf8')) || ['', ''];
  const [model, effort] = ['model', 'effort'].map((key) => (new RegExp(`^${key}:[ \\t]*(\\S+)`, 'm').exec(front) || ['', ''])[1]);
  return { model, effort };
}

/**
 * The `model` a dispatch of `role` names, whose agent file is `file`, and the line that says what its agent `runs` on. The
 * line says to name none. Only a config that names another `model` than the agent is pinned to puts that one on the
 * dispatch, and the line says how the pin follows. An agent without a pin runs on what the config names.
 */
function pinnedModel(role, model, file) {
  const pins = pinsOf(file);
  if (!pins.model) return { model, runs: null };
  if (model && model !== pins.model) {
    return { model, runs: `roles.${role} names ${model}, and the agent installed here is pinned to ${pins.model}: reinstall the flow on this host to pin it` };
  }
  return { model: null, runs: `runs on ${pins.model}${pins.effort ? ` effort ${pins.effort}` : ''}, the pins of its agent (${role}): name no model in the call` };
}

module.exports = { pinnedModel };
