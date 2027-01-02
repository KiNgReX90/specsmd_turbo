'use strict';

/**
 * The third proof of an acceptance criterion, beside a caught mutant and a checked pin: a gate
 * mark. Some criteria no mutant in the tree can turn red: the code compiles on the Windows lane,
 * a lint passes, no file passes the size cap. The planner ends such a criterion's own line with
 * `(gate: <name>)`, so no criterion is renumbered and a recorded mutant keeps naming the one it
 * named. The criterion then owes no mutant (run-mutant-coverage.cjs), and the gate prints it
 * beside the verdict of what it names (run-gate-marks.cjs). A criterion is a sentence, so one full
 * stop after the mark is read past. Any other text after it leaves no mark, and so does another
 * spelling: the plan lint refuses such a line, and the owed line of one past the lint names it
 * (`unread` below).
 *
 * A name is one of the things the gate runs: a command of `verification.finalize`, or a lane the
 * config sets, as `verification.<lane>` (`verification.smoke`, `verification.windows`), or a check
 * integrate runs at every landing, a command of `verification.integrate`. A command is named
 * verbatim, or by its rest after `verification.session.match`, the check the host's wrapper runs,
 * so a plan names the bare command a host config wraps; the verbatim one wins, and a command in
 * both lists reads as a finalize command. One pair of backticks around the name is read past. The
 * plan lint refuses any other name.
 *
 * The gate never runs an integrate command, so its mark counts only while integrate's green proof
 * for the tree stands: the one `commandProof` finds (run-proofs.cjs), keyed by the command, the
 * config file, its scope's content and, for a `verification.base_scoped` command, the merge base.
 * A red or refused run mints none, and a skip mints none but leaves the one that scope's content
 * already has. A commit of `.specs-inferno/` alone, as the review's record, moves none of them,
 * save on the base branch, where a base-scoped command's proof binds HEAD (run-proofs.cjs).
 *
 * The reviewer never adds a mark: a criterion that turns out unreachable goes to the
 * orchestrator, which amends the spec in one commit that changes work item specs of its intent
 * alone: one removal may end criteria of several items, and one commit then marks them all. So
 * once the item's first review is committed, a mark counts only when the commit that last changed
 * its criterion's text came before that review, or changed nothing but such specs. A mark that is not
 * committed, or that came with the review or beside other work, counts for nothing. The whole
 * criterion, not the mark alone, is what is looked for: two criteria may carry the same mark.
 *
 * The spec's history is read over both its homes, live and archived. The commit that closes and
 * archives the intent moves the spec, ticks its checkboxes and moves the intent's other files
 * beside it: the text stands in the spec as often after it as before, so it changes no criterion's
 * text and the commit before it decides. A mark that arrives with the archive, or after it beside
 * other work, is late as before.
 *
 * A criterion only a walk no lane or reachable machine runs can prove ends in `(proof: external)`
 * instead, and one only a fact of the tree no mutant can turn red shows in `(proof: code)`: the
 * intent review then names it under `criteria` with that proof and a check its record runs
 * (run-criterion-proofs.cjs). Such a proof mark is late by the same rule as a gate mark.
 */

const path = require('path');

const lib = require('./run-lib.cjs');
const { configuredLanes } = require('./run-lane-config.cjs');
const { reach } = require('./run-host-session.cjs');
const { configFile } = require('./run-config-gates.cjs');
const proofs = require('./run-proofs.cjs');

const MARK = /(?:^|\s)\(gate:\s*(.*?)\s*\)\.?$/;
const PROOF_MARK = /(?:^|\s)\(proof:\s*(external|code)\s*\)\.?$/;
/** The facts a criterion combines, each with its values (run-facts.cjs), unless a code span shows it. It proves nothing, so what reads a criterion for its proof reads it without. */
const FACTS_MARK = /(?<!`)\(facts:([^()]*)\)/gi;
const unfacted = (text) => text.replace(FACTS_MARK, '');
/** Any spelling of a mark, so one the reader does not take is named instead of passed over. */
const GATE_NEAR = /\(\s*gate\s*:|\(\s*gate\b[^()]*\)\.?\s*$/i;
const PROOF_NEAR = /\(\s*proof\s*:|\(\s*proof\b[^()]*\)\.?\s*$/i;

/** The name a criterion's gate mark gives, or null when its line ends in none. */
function gateMark(text) {
  const match = MARK.exec(text);
  return match && match[1] ? match[1].replace(/^`(.+)`$/, '$1') : null;
}

/** The kind a criterion's proof mark gives, `external` or `code`, or null when its line ends in none. */
function proofMark(text) {
  const match = PROOF_MARK.exec(text);
  return match ? match[1] : null;
}

/** A criterion's words without the mark its line ends in, nor the full stop that closes it with or without one. */
const unmarked = (text) => text.replace(MARK, '').replace(PROOF_MARK, '').trim().replace(/\s+/g, ' ').replace(/\.$/, '');

/** The kinds of mark, `gate` and `proof`, a criterion holds that its reader does not take. A mark quoted in a code span is a value it shows. */
function unread(text) {
  const said = text.replace(/(`+)(.+?)\1/g, '');
  return [
    ...(gateMark(text) === null && GATE_NEAR.test(said) ? ['gate'] : []),
    ...(proofMark(text) === null && PROOF_NEAR.test(said) ? ['proof'] : []),
  ];
}

const UNREAD = {
  gate: 'holds a gate mark that does not end its line: end the line with (gate: <name>)',
  proof: 'holds a proof mark the runner does not read: end the line with (proof: external) or (proof: code)',
};

/** The plan lint's findings on the marks of one criterion no reader takes, none for a criterion whose marks read. */
const unreadFindings = (text) => unread(text).map((kind) => UNREAD[kind]);

/** The command of `verification.<list>` a mark's name stands for under this config, as the header says, or null. */
function listed(config, list, name) {
  const verification = config.verification || {};
  const commands = Array.isArray(verification[list]) ? verification[list] : [];
  if (commands.includes(name)) return name;
  if (!verification.session) return null;
  const match = new RegExp(verification.session.match);
  return commands.find((command) => reach(match, command) === name) || null;
}

/** The finalize command a mark's name stands for under this config, or null. */
const gateCommand = (config, name) => listed(config, 'finalize', name);

/** The integrate command a mark's name stands for under this config, or null: a finalize command wins. */
const integrateCommand = (config, name) => (gateCommand(config, name) === null ? listed(config, 'integrate', name) : null);

/** Whether a mark may give `name` under this config: a finalize or integrate command it stands for, or a lane. */
function gateHeld(config, name) {
  return gateCommand(config, name) !== null || integrateCommand(config, name) !== null ||
    configuredLanes(config).some((lane) => `verification.${lane.name}` === name);
}

/** Integrate's green proof of `command` for the tree as it stands, under the file `config` was read from, or null. */
const integrateProof = (tree, config, command) => proofs.readProof(proofs.commandProof(tree, config, configFile(config), command));

/** The config file integrateProof looks a proof up under, as the proof names it: its path from the tree. */
const lookedUnder = (tree, config) => path.relative(tree, path.resolve(tree, configFile(config) || path.join(lib.SPECS_DIR, 'config.yaml')));

/**
 * Why a mark counts for nothing on the tree under this config, or null when it counts: `unheld`
 * when it names nothing the config holds, `unproven` when it names an integrate command with no
 * green proof for the tree. Only an integrate command's proof is looked up.
 */
function markGap(tree, config, name) {
  if (!gateHeld(config, name)) return 'unheld';
  const command = integrateCommand(config, name);
  return command === null || integrateProof(tree, config, command) ? null : 'unproven';
}

/** The lines under `## Acceptance Criteria`, and the criterion one of them holds, null for a line that is no entry of the list. */
const CRITERIA = /\n## Acceptance Criteria[ \t]*\n([\s\S]*?)(?=\n## |$)/;
const criteriaLines = (content) => (CRITERIA.exec(content) || ['', ''])[1].split('\n');
/** The number of the first of those lines in the text, counted from 1. */
const criteriaStart = (content) => content.slice(0, Math.max(0, content.search(CRITERIA))).split('\n').length + 2;
const criterionOn = (line) => (/^\s*[-*]\s+(?:\[[ xX]\]\s+)?(.+?)\s*$/.exec(line) || [null, null])[1];

/** The criteria under `## Acceptance Criteria`, one per list line, checkbox or not. */
const acceptanceCriteria = (content) => criteriaLines(content).map(criterionOn).filter((text) => text !== null);

/** The two homes of a spec, live and archived, from its path in either. */
function homes(rel) {
  const archive = `${lib.SPECS_DIR}/archive/`;
  const live = rel.startsWith(archive) ? `${lib.SPECS_DIR}/${rel.slice(archive.length)}` : rel;
  return [live, `${archive}${live.slice(lib.SPECS_DIR.length + 1)}`];
}

/**
 * The oldest commit of the item's review file, the one that recorded its first review, or null when
 * none is committed. A review is only ever recorded at the live path, and the archive's move keeps
 * that path's history, so the live path alone holds it.
 */
function firstReview(tree, intentId, itemId) {
  const rel = path.posix.join(lib.SPECS_DIR, 'intents', intentId, 'reviews', `${itemId}.yaml`);
  const commits = lib.gitLines(tree, ['log', '--format=%H', '--', rel]);
  return commits.length > 0 ? commits[commits.length - 1] : null;
}

/**
 * The commits that touched the spec in either home, newest first, and `at`, the criteria it held at
 * a ref, each ref read once. A merge is left out: what came through it is found on the side that
 * wrote it.
 */
function history(tree, specs) {
  const held = new Map();
  const at = (ref) => {
    if (!held.has(ref)) {
      held.set(ref, specs.flatMap((spec) => acceptanceCriteria(lib.git(tree, ['show', `${ref}:${spec}`], { tolerate: true }) || '')));
    }
    return held.get(ref);
  };
  return { commits: lib.gitLines(tree, ['log', '--no-renames', '--no-merges', '--format=%H', '--', ...specs]), at };
}

/**
 * The last commit that changed how often `text` stands in the spec as a whole criterion, or null. A
 * search for the text itself (git's -S) passes over a commit that only cut the end off a line: the
 * old line holds the new one, so the count of the text stays.
 */
function lastChange({ commits, at }, text) {
  const times = (ref) => at(ref).filter((criterion) => criterion === text).length;
  return commits.find((commit) => times(commit) !== times(`${commit}^`)) || null;
}

/** Whether a marked criterion's text came before the review, or in a commit that changed work item specs of its intent alone. */
function planned(tree, specs, past, text, review) {
  const commit = lastChange(past, text);
  if (!commit) return false;
  if (commit !== review && lib.git(tree, ['merge-base', '--is-ancestor', commit, review], { tolerate: true }) !== null) return true;
  const changed = lib.gitLines(tree, ['show', '--no-renames', '--name-only', '--format=', commit]);
  const folders = specs.map((spec) => path.posix.dirname(spec));
  return changed.every((file) => file.endsWith('.md') && folders.includes(path.posix.dirname(file)));
}

/**
 * The 0-based indexes of the criteria whose gate or proof mark counts for nothing, as the header
 * says. An item with no mark reads no history at all, so it is counted exactly as before the marks.
 */
function lateMarks(tree, intentId, itemId, specFile, criteria) {
  const marked = criteria.map((text, index) => ({ index, text }))
    .filter((entry) => gateMark(entry.text) !== null || proofMark(entry.text) !== null);
  if (marked.length === 0) return [];
  const review = firstReview(tree, intentId, itemId);
  if (!review) return [];
  const specs = homes(path.relative(tree, specFile).split(path.sep).join('/'));
  const past = history(tree, specs);
  return marked.filter((entry) => !planned(tree, specs, past, entry.text, review)).map((entry) => entry.index);
}

module.exports = {
  FACTS_MARK, acceptanceCriteria, criteriaLines, criteriaStart, criterionOn, gateCommand, gateHeld, gateMark, homes, integrateCommand, integrateProof, lateMarks, lookedUnder, markGap, proofMark, unfacted, unmarked, unread,
  unreadFindings,
};
