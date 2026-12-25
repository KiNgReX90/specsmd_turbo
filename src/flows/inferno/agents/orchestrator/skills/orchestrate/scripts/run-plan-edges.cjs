'use strict';

/**
 * The edges between two intents, judged when a plan is written: `run.cjs plan-lint` runs this and
 * `run.cjs frontier` never does, since a run under way must not stop because a piece reached the
 * base early. What the frontier keeps is the check of the paths (run-manifest-paths.cjs) and of the form of
 * an entry (formErrors), since an item with an entry nobody can read would wait for good.
 *
 * An edge under `depends_on_intents` holds the later intent through the earlier one's whole run, so it
 * stands only where an item of the later intent reads a file, symbol, field or migration that an item
 * of the earlier one creates and the base lacks. That item says so in `builds_on:`, a list of entries
 * with `intent`, `item`, `path` and, where the base holds the file already, `symbol`. A shared file, a
 * shared list or pin and a regenerated manifest are folds the second to land resolves, never edges.
 *
 * Both sides are asked. Each edge to an open intent has an entry, each entry names a piece the base
 * lacks and its item cites, and each entry has its edge. An owned file the base lacks that an item of
 * another open intent creates is such a read too, the one a plan leaves out, unless this intent goes first
 * (ownedWays). An edge to a completed or archived intent is history and passes, and one to an intent nobody
 * will build is refused, since it would wait for good.
 *
 * A true edge still waits for the earlier intent's every item, its intent review, its gate and its ship,
 * and never for the piece alone. So each edge prints what it waits for (edgeLines), as `select` does on
 * its blocked line (waitWords). Only the item that reads the piece waits, with every item behind it, so an
 * item that holds others that way prints a `hold` line with how many (holdLines). And a piece one item creates that reads nothing else of its intent can
 * land on the base first, as a `direct:` block ahead of both: that is a finding while the earlier intent
 * is pending, until the entry says under `keep` why the edge stays. A piece that waits for a third intent
 * itself, or whose reader consumes what its item provides, keeps the edge without a word.
 *
 * No role text explains a finding of this module, so each one says how it is cleared.
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const { buildsOn, dependencies, editableReader, holdsSymbol, meets, startedItems } = require('./run-manifest-paths.cjs');
const { canonical } = require('./run-owned.cjs');
const { intentStanding, neverWords } = require('./state-holds.cjs');
const { PARKED_VALUES } = require('./state-ledger.cjs');
const { isComplete, isDeferred } = require('./state-transition.cjs');
const { standsAt } = require('./state-archive.cjs');

const SHAPE = 'intent, item, path, and symbol where the base holds the file';
const PATTERN = /[*?]/;

const values = (value) => (Array.isArray(value) ? value : []);
const editableOf = (manifest) => values(manifest.ownership && manifest.ownership.editable).map(String);
const isOpen = (item) => !isComplete(item.status) && !isDeferred(item.status);
const pieceOf = ({ path: target, symbol }) => `${target}${symbol ? `:${symbol}` : ''}`;
const isFolder = (tree, rel) => fs.statSync(path.join(tree, rel)).isDirectory();

/**
 * The way from intent `from` to intent `target` over depends_on_intents, as the ids in order, or null when it
 * does not wait on it. It goes through open intents alone, since a completed one holds nobody.
 */
function waitsOn(ledger, open, from, target, seen = new Set()) {
  const entry = ledger.intents.find((one) => one.id === from);
  for (const next of (entry && entry.depends_on_intents) || []) {
    if (next === target) return [from, target];
    if (seen.has(next) || !open(next)) continue;
    seen.add(next);
    const rest = waitsOn(ledger, open, next, target, seen);
    if (rest) return [from, ...rest];
  }
  return null;
}

/** What is wrong with the form of a manifest's builds_on, entry by entry, or an empty list. */
function shapeFindings(raw) {
  if (!raw) return [];
  if (!Array.isArray(raw)) return [`builds_on is no list; write it as reads: is, one entry per piece with ${SHAPE}`];
  return raw.flatMap((entry, index) => {
    const at = `builds_on entry ${index + 1}`;
    if (!entry || typeof entry !== 'object') return [`${at} is no map; give it ${SHAPE}, one key a line`];
    const listed = ['intent', 'item', 'path', 'symbol', 'keep'].find((key) => entry[key] && typeof entry[key] !== 'string');
    if (listed) return [`${at} gives ${listed} more than one value; write one entry per piece, each with ${SHAPE}`];
    const missing = ['intent', 'path'].find((key) => !entry[key]);
    return missing ? [`${at} names no ${missing}; give it ${SHAPE}`] : [];
  });
}

const ownIntent = (id) => `builds_on names ${id}, its own intent; name the item under depends_on, and drop the entry`;

/** The errors `run.cjs frontier` prints on one item's `builds_on`: its form, and an entry on the item's own intent. */
function formErrors(item, intentId) {
  const own = buildsOn(item).some((entry) => entry.intent === intentId) ? [ownIntent(intentId)] : [];
  return [...shapeFindings(item.builds_on), ...own].map((finding) => `${item.id}: ${finding}`);
}

/** Whether the item reads or changes `target` by what it cites itself. */
function cites(tree, manifest, target) {
  const read = [...values(manifest.context && manifest.context.required), ...values(manifest.reads)];
  return read.some((entry) => entry && entry.path && meets(entry.path, target)) || lib.ownedBy(target, editableOf(manifest), tree);
}

/** Why `piece` is no item of `from` that creates `target`, or null when it is one or `from` has no item yet. */
function ownerFinding(tree, from, piece, target, editable) {
  if (from.items.length === 0) return null;
  const named = `builds_on ${target} names ${piece ? `${from.id}/${piece}` : `no item of ${from.id}`}`;
  const found = from.items.find((item) => item.id === piece);
  if (!found) return `${named}${piece ? `, which is no item of ${from.id}` : ''}; name the item that creates it`;
  if (isDeferred(found.status)) return `${named}, which is deferred, so nothing creates it; name the item that does, or drop the edge`;
  try {
    if (!lib.ownedBy(target, editable(piece), tree)) return `${named}, whose ownership.editable does not hold it; name the item that creates it, or drop the edge`;
  } catch (error) {
    return `${named}, whose ownership.editable cannot be read; repair that spec: ${error.message}`;
  }
  return null;
}

/** Whether `target` is a folder by its own slash, or by what its creating item owns, `owned`, under it. */
const isFolderName = (target, owned) => target.endsWith('/') ||
  owned.some((entry) => path.posix.normalize(entry).startsWith(path.posix.normalize(`${target}/`)));

/** The first thing wrong with one well-formed entry of an item, or null. */
function entryFinding(tree, ledger, intent, manifest, entry, standing) {
  const { intent: id, item: piece, path: target, symbol } = entry;
  if (id === intent.id) return ownIntent(id);
  // A completed intent is history, and an unknown one and one nobody will build are refused with the paths (run-manifest-paths.cjs).
  if (standing(id) !== 'open') return null;
  if (!intent.depends_on_intents.includes(id)) return `builds_on names ${id}, which depends_on_intents does not hold; add the edge, or drop the entry`;
  const creator = piece ? `${id}/${piece}` : id;
  if (PATTERN.test(target)) return `builds_on ${target} is a pattern; name the one file ${creator} creates or changes`;
  const editable = editableReader(tree, id);
  const owner = ownerFinding(tree, lib.findIntent(ledger, id), piece, target, editable);
  if (owner) return owner;
  const at = standsAt(tree, target);
  const folder = at && isFolder(tree, at) ? 'a folder the base already holds'
    : symbol && isFolderName(target, editable(piece)) ? `a folder, and ${symbol} stands in one file of it` : null;
  if (folder) return `builds_on ${target} is ${folder}; name the one file ${creator} creates or changes`;
  if (at && (!symbol || holdsSymbol(tree, target, symbol))) {
    return `builds_on ${pieceOf(entry)}, which the base already holds; name the symbol ${creator} adds, or drop the edge`;
  }
  if (!cites(tree, manifest, target)) return `builds_on ${target}, which its context.required, reads and ownership.editable leave out; cite it in one of them, or drop the edge`;
  return null;
}

/**
 * Who creates a path: the item of an intent `other` that creates `target`, or null. That is an open one with an
 * entry over it that the base lacks as well. A folder the base holds and a pattern say nothing about who creates a
 * file in them. A plan asks this of each of its new files and each open intent, so a spec is read once, and two plain
 * paths are compared as text, each with the linked folders in it resolved.
 */
function creatorReader(tree) {
  const known = new Map();
  const real = (entry) => {
    try {
      return canonical(entry, tree);
    } catch (error) {
      return null; // it leaves the tree, so it is nobody's file here
    }
  };
  /** The entries of each open item of `other`, as `{ item, entry, at }`. */
  const entriesOf = (other) => {
    const editable = editableReader(tree, other.id);
    return other.items.filter(isOpen).flatMap((item) => {
      try {
        return editable(item.id).filter((entry) => !PATTERN.test(entry)).map((entry) => ({ item, entry, at: real(entry) }));
      } catch (error) {
        // Another intent's spec that cannot be read is its own lint's to refuse, never a stop for this one.
        return [];
      }
    });
  };
  // A bracket in a name reads as a pattern wherever ownership is asked, so such a pair is matched as one.
  const covers = (at, target) => (`${at}${target}`.includes('[') ? lib.ownedBy(target, [at], tree) : target === at || target.startsWith(`${at}/`));
  return (other, target) => {
    if (!known.has(other.id)) known.set(other.id, entriesOf(other));
    const file = real(target);
    const found = file && known.get(other.id).find(({ entry, at }) => at && covers(at, file) && !standsAt(tree, entry));
    return found ? found.item : null;
  };
}

/**
 * The ways out of a new file two open intents plan, as the end of its finding, or null when both are in progress:
 * the second to land folds it. The one in progress goes first, none waits for a parked one, and an intent that waits
 * for the other already, `waits`, cannot be given an edge back, which would close a cycle.
 */
function ownedWays(intent, other, creator, waits) {
  const [runs, otherRuns] = [intent, other].map((one) => one.status === 'in_progress');
  const [parked, otherParked] = [intent, other].map((one) => PARKED_VALUES.has(one.status));
  if (runs && otherRuns) return null;
  const drop = 'take the file out of ownership';
  const edge = `name it in builds_on with an edge to ${other.id}`;
  if (waits || otherRuns || (parked && !otherParked)) return `${edge}, or ${drop}`;
  const back = `give ${other.id} the edge to ${intent.id} and its ${creator.id} the builds_on entry`;
  if (runs) return `${intent.id} is in progress, so it goes first: ${back}`;
  if (otherParked) return `${other.id} is ${other.status}, so ${intent.id} goes first: ${back}, or ${drop}`;
  return `${edge}, or, when ${intent.id} goes first, ${back}, or ${drop}`;
}

/** The files one item owns that the base lacks and an item of another open intent creates, with no edge that says so. */
function ownedFindings(tree, ledger, intent, manifests, open, item, creatorOf) {
  const before = [...dependencies(item.id, intent.items)].filter((id) => manifests.has(id));
  const named = new Set([item.id, ...before].flatMap((id) => buildsOn(manifests.get(id)).map((entry) => entry.intent)));
  // A file the base holds is asked no further, so no other intent's spec is read for it.
  const isNew = (entry) => !PATTERN.test(entry) && !entry.endsWith('/') && !standsAt(tree, entry);
  // An item before this one that owns the same file carries the finding, and its entry holds this one too.
  const told = new Set(before.flatMap((id) => editableOf(manifests.get(id))));
  const out = [];
  for (const target of editableOf(manifests.get(item.id)).filter((entry) => isNew(entry) && !told.has(entry))) {
    for (const other of ledger.intents) {
      // An entry with no edge behind it has a finding of its own (entryFinding).
      if (other.id === intent.id || !open(other.id) || named.has(other.id)) continue;
      const creator = creatorOf(other, target);
      // An edge back from an intent that waits on this one would close a cycle: that intent names the piece.
      if (!creator || waitsOn(ledger, open, other.id, intent.id)) continue;
      const ways = ownedWays(intent, other, creator, waitsOn(ledger, open, intent.id, other.id));
      if (ways) out.push(`owns ${target}, which the base lacks and ${other.id}/${creator.id} creates; ${ways}`);
    }
  }
  return out;
}

/** The well-formed entries of the open items that name intent `id`, each with the item that carries it as `reader`. */
const entriesOn = (manifests, id) => [...manifests].flatMap(([reader, manifest]) =>
  buildsOn(manifest).filter((entry) => entry.intent === id && shapeFindings([entry]).length === 0).map((entry) => ({ ...entry, reader })));

/**
 * Whether an item of `other` reads no path that another item of `other` creates and the base lacks, the test
 * run-manifest-paths.cjs makes for an owner in the same intent. An item that comes after it creates nothing
 * it reads. A symbol an earlier item adds to a file the base holds shows in no path: `keep` says that one.
 */
function readsNothingElse(tree, other, item, manifest) {
  const { required, patterns, tests } = manifest.context || {};
  const cited = [required, patterns, tests, manifest.reads].flatMap(values).map((entry) => entry && entry.path);
  const editable = editableReader(tree, other.id);
  const others = other.items.filter((one) => one.id !== item.id && isOpen(one) && !dependencies(one.id, other.items).has(item.id));
  return !cited.some((target) => target && !standsAt(tree, target) && others.some((one) => lib.ownedBy(target, editable(one.id), tree)));
}

/**
 * Whether the piece of `item` can stand on the base before anything else of `other` does. It cannot while its item waits
 * for a third intent. Nor when one of its `readers`, manifests, consumes what its item provides: the frontier's wiring
 * check takes a provider from the intent itself or from one it has an edge to, never from a block.
 */
function landsAlone(tree, other, item, readers, standing) {
  try {
    const manifest = lib.readItemSpec(tree, other.id, item.id).manifest || {};
    if (buildsOn(manifest).some((entry) => standing(entry.intent) !== 'completed')) return false;
    const names = (list) => values(list).filter(Boolean).map(({ kind, name }) => `${kind} ${name}`);
    const provided = names(manifest.provides);
    if (readers.some((reader) => names(reader.consumes).some((name) => provided.includes(name)))) return false;
    return readsNothingElse(tree, other, item, manifest);
  } catch (error) {
    // A spec that cannot be read may be the one that says so, and its own lint refuses it.
    return false;
  }
}

/** The finding on an edge to a pending intent whose one named item can land on the base first, or null. */
function extractionFinding(tree, intent, other, entries, manifests, standing) {
  const items = [...new Set(entries.map((entry) => entry.item))];
  const item = other.items.find((one) => one.id === items[0]);
  if (other.status !== 'pending' || items.length !== 1 || entries.some((entry) => entry.keep)) return null;
  const from = [...new Set(entries.map((entry) => entry.reader))];
  if (!item || !isOpen(item) || !landsAlone(tree, other, item, from.map((id) => manifests.get(id)), standing)) return null;
  const pieces = [...new Set(entries.map(pieceOf))].join(' and ');
  const missing = [...new Set(entries.map((entry) => entry.path))].filter((target) => !standsAt(tree, target));
  const [ahead, taken] = other.items.length === 1
    ? [intent.id, `It is the one item of ${other.id}, so for the block the intent itself goes: its state entry and its folder, and its success criteria go into the block. `]
    : ['both', `For the block, take the item out of ${other.id}: its spec, its state entry, its id in the depends_on of the item after it, ` +
      "which takes the item's own depends_on, and the success criterion and Item Map row that it alone delivers, which go into the block. "];
  return `brief: ${other.id}/${item.id} creates ${pieces} and reads nothing else of ${other.id}; plan it as a direct: block on the base ` +
    `ahead of ${ahead} and drop the edge, or name why the edge stays in its builds_on keep: line. ${taken}` +
    `In ${intent.id}, drop the edge and the builds_on entry, and give ${from.join(' and ')} a probes: line on the piece, so its dispatch shows ` +
    `a block that has not landed${missing.length > 0 ? `; until it has, cite the folder of ${missing.join(' and ')} in place of the file` : ''}`;
}

/** One line per piece an edge to an open intent waits for, with everything of that intent the wait spans. No finding. */
function edgeLines(ledger, intent, manifests) {
  const standing = intentStanding(ledger);
  const lines = new Set();
  for (const id of intent.depends_on_intents.filter((one) => one !== intent.id && standing(one) === 'open')) {
    const other = lib.findIntent(ledger, id);
    for (const entry of entriesOn(manifests, id)) {
      const place = other.items.findIndex((item) => item.id === entry.item) + 1;
      const head = `EDGE ${intent.id} on ${id} for ${pieceOf(entry)}: `;
      const rest = 'its intent review, its gate and its ship';
      if (other.items.length === 0) lines.add(`${head}${id} has no work item yet; the edge waits for its plan, its items, ${rest}`);
      else if (place > 0) {
        lines.add(`${head}${id}/${entry.item} is item ${place} of ${other.items.length}; ` +
          `the edge waits for ${other.items.filter(isOpen).length} open items of ${id}, ${rest}`);
      }
    }
  }
  return [...lines];
}

/**
 * One line per item that waits on another open intent while items behind it wait for that alone. No finding: the order
 * may be right. An item behind it that waits on the same intents of its own is not held by it.
 */
function holdLines(tree, ledger, intent, manifests) {
  const standing = intentStanding(ledger);
  const started = startedItems(tree, intent.id, intent.items);
  const waits = new Map([...manifests].filter(([id]) => !started.has(id)).map(([id, manifest]) =>
    [id, [...new Set(buildsOn(manifest).map((entry) => entry.intent))].filter((other) => other !== intent.id && standing(other) === 'open')]));
  return [...waits].flatMap(([id, on]) => {
    const behind = [...waits].filter(([other, own]) => on.some((one) => !own.includes(one)) && dependencies(other, intent.items).has(id)).length;
    if (behind === 0) return [];
    const [count, they] = behind === 1 ? ['1 item waits', 'that item reads'] : [`${behind} items wait`, 'they read'];
    return [`hold ${id} waits for ${on.join(' and ')}, and ${count} behind it: put it last in its chain unless ${they} what it makes`];
  });
}

/**
 * What one intent still waits on, in the words of select's blocked line: each id of `unmet`, and behind it what
 * is open there and the paths this intent's items build on, and for each of `never`, which nobody will build, what
 * ends that. A spec that is gone or cannot be read, and an edge no item names, leave the id alone: select never
 * fails on a plan.
 */
function waitWords(root, ledger, intentId, unmet, never = []) {
  const entries = lib.findIntent(ledger, intentId).items.filter(isOpen).flatMap((item) => {
    try {
      return buildsOn(lib.readItemSpec(root, intentId, item.id).manifest || {});
    } catch (error) {
      return [];
    }
  });
  const open = unmet.filter((id) => !never.some((one) => one.id === id)).map((id) => {
    const other = ledger.intents.find((entry) => entry.id === id);
    const paths = new Set(entries.filter((entry) => entry.intent === id && entry.path).map((entry) => entry.path));
    if (!other || paths.size === 0) return id;
    return `${id} (${other.items.filter(isOpen).length} of ${other.items.length} items open) for ${[...paths].join(' and ')}`;
  });
  return [...(open.length > 0 ? [`waiting on ${open.join(', ')}`] : []), ...(never.length > 0 ? [neverWords(never, intentId)] : [])].join('; ');
}

/** Every finding on the edges of one intent. `manifests` holds the manifest of each open item by its id. */
function edgeFindings(tree, ledger, intent, manifests) {
  const standing = intentStanding(ledger);
  const open = (id) => standing(id) === 'open';
  const named = new Set([...manifests.values()].flatMap((manifest) => buildsOn(manifest).map((entry) => entry.intent)));
  const findings = [];
  for (const id of new Set(intent.depends_on_intents)) {
    if (standing(id) === null) {
      findings.push(`brief: depends on ${id}, which neither the ledger nor the archive holds; fix the name in depends_on_intents, or drop the edge`);
    } else if (standing(id) === 'never') {
      findings.push(`brief: depends on ${id}, which is ${lib.findIntent(ledger, id).status}, so nobody builds it; drop the edge, or plan the piece in an item of this intent`);
    } else if (open(id) && id !== intent.id && !named.has(id)) {
      findings.push(`brief: depends on ${id}, but no item names it in builds_on (entries of intent, item, path and symbol); ` +
        `add the entry to the item that reads what ${id} creates, or drop the edge: a shared file, list, pin or manifest is a fold, never an edge`);
    }
  }
  const cycle = waitsOn(ledger, open, intent.id, intent.id);
  if (cycle) {
    findings.push(`brief: depends_on_intents closes a cycle, ${cycle.join(' -> ')}, so none of them can start; ` +
      'drop the edge whose items read nothing the other creates');
  }
  // An item a builder took stands on the tree after its own build, so only its naming counts.
  const started = startedItems(tree, intent.id, intent.items);
  const creatorOf = creatorReader(tree);
  const wrong = new Set();
  for (const item of intent.items.filter((one) => manifests.has(one.id) && !started.has(one.id))) {
    const manifest = manifests.get(item.id);
    const shape = shapeFindings(manifest.builds_on);
    const whole = buildsOn(manifest).filter((entry) => shapeFindings([entry]).length === 0);
    const judged = whole.flatMap((entry) => {
      const finding = entryFinding(tree, ledger, intent, manifest, entry, standing);
      if (finding) wrong.add(entry.intent);
      return finding ? [finding] : [];
    });
    const owned = ownedFindings(tree, ledger, intent, manifests, open, item, creatorOf);
    findings.push(...[...shape, ...judged, ...owned].map((finding) => `${item.id}: ${finding}`));
  }
  // Whether a piece can land first is asked of an edge whose every entry holds.
  for (const id of new Set(intent.depends_on_intents)) {
    const entries = entriesOn(manifests, id);
    if (entries.length === 0 || wrong.has(id) || !open(id)) continue;
    const finding = extractionFinding(tree, intent, lib.findIntent(ledger, id), entries, manifests, standing);
    if (finding) findings.push(finding);
  }
  return findings;
}

module.exports = { edgeFindings, edgeLines, formErrors, holdLines, waitWords };
