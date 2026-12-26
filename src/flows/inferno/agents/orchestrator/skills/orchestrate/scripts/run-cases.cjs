'use strict';

/**
 * `run.cjs cases --range <from>..<to>`: the tester cases a range changes the truth of, refused at
 * every landing until each is edited or answered. The cases drifted from main while every rule
 * about them was text (43 of 342 cases and hand checks stale on 2026-10-19), so a sweep reported
 * defects that were not there.
 *
 * Three rules over the range, printed together, exit 2 on any:
 * 1. stale: a case at the range end names a label a removed source line declared and no source
 *    declares any more. An edit of the case answers it, or a `Case-words: <id> "<label>"` line of one of
 *    the range's commits, which claims that this case only shares the label's words, for that id and that
 *    label alone; its reviewers read the claim (run-case-words.cjs). A case that quotes the label itself
 *    names the control, so only an edit answers it. A `Cases:` line never does.
 * 2. unanswered: a case the range reaches, neither edited in the range nor named on a `Cases:`
 *    line of one of its commits. A case is reached when a changed `test(` block of a proving test
 *    names its id, when its text names a label a changed source line declares, or when a test id,
 *    id prefix or catalogue key a changed source line declares is named in a proving test's block
 *    that names its id. A key named outside every block reaches every id in that file.
 * 3. expectations: the range modified or deleted lines of a test that existed at its start, edited
 *    no case, and no commit carries a `Cases:` line. `Cases: none` answers this rule only.
 * With `proves`, the gate adds: each case id the brief's `Tester proves:` line names is edited or named (run-cases-proves.cjs).
 *
 * Config `cases:` (absent: no-op): `files` (path, `case` opener regex with the id in group 1, and
 * `rules: [stale]` for a file that joins rule 1 only), `tests`, `sources`, `expectations` (globs).
 * Labels and keys are read by run-real-app-keys.cjs, the text shapes by run-cases-blocks.cjs.
 * Zero dependencies, like every script beside it.
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const { declared, finder, names } = require('./run-real-app-keys.cjs');
const realApp = require('./run-real-app.cjs');
const { blockAt, caseBlocks, labelPattern, namesId, pair, quotesLabel, testBlocks, trailers } = require('./run-cases-blocks.cjs');
const { idShape, otherTokens, testerProves, tokens } = require('./run-cases-proves.cjs');
const { ownPart } = require('./run-fold.cjs');
const { resolveBase } = require('./run-base.cjs');

const { RunError } = lib;

const USAGE = 'usage: node run.cjs cases --range <from>..<to> [--tree <dir>] [--config <file>]';
/** The changed test titles a refusal shows before it counts the rest. */
const SHOWN_TITLES = 8;
const KEY_KINDS = new Set(['testid', 'prefix', 'copy']);
/** The most cases one key may reach before it counts as a shared step that reaches none. */
const MAX_DRIVEN = 3;
const HOST_CONFIG = 'the host config';

const globs = (value) => (value === undefined || value === '' ? [] : Array.isArray(value) ? value : [value]);

/** The validated `cases:` section, or null when the host configures none. */
function casesConfig(config, label) {
  const section = config.cases;
  if (section === undefined || section === null || section === '') return null;
  const bad = (what) => new RunError(
    `cases in ${label} ${what}: "cases:" then "files:" listing "- path: integration/TEST-CASES.md" with ` +
      '"case: \'^### (TC-\\d+)\'" under it, and "tests", "sources" and "expectations" as glob lists.',
    'BAD_CONFIG'
  );
  if (typeof section !== 'object' || Array.isArray(section)) throw bad('must be a map');
  const files = globs(section.files);
  if (files.length === 0) throw bad('lists no files');
  const parsed = files.map((entry) => {
    if (!entry || typeof entry !== 'object' || typeof entry.path !== 'string' || typeof entry.case !== 'string') {
      throw bad('needs a path and a case opener on every file');
    }
    let opener;
    try {
      opener = new RegExp(entry.case);
    } catch (error) {
      throw bad(`has a case opener that is no regex: ${entry.case}`);
    }
    const rules = globs(entry.rules);
    if (rules.some((rule) => rule !== 'stale')) throw bad('names a rule other than stale');
    return { path: entry.path, opener, staleOnly: rules.length > 0 };
  });
  const lists = {};
  for (const key of ['tests', 'sources', 'expectations']) {
    lists[key] = globs(section[key]);
    if (!lists[key].every((glob) => typeof glob === 'string' && glob.trim())) throw bad(`has a ${key} entry that is no glob`);
  }
  return { files: parsed, ...lists };
}

function commitOf(tree, ref) {
  const sha = lib.git(tree, ['rev-parse', '--verify', '--quiet', `${ref}^{commit}`], { tolerate: true });
  if (!sha) throw new RunError(`cases: ${ref} names no commit in ${tree}`, 'BAD_ARGS');
  return sha;
}

/** The text of each file at `rev`, by path. */
function textsAt(tree, rev, files) {
  const specs = files.map((file) => `${rev}:${file}`);
  return new Map(realApp.blobs(tree, specs).map(({ file, text }) => [file, text]));
}

/** The lines the range changed in `file`, as old-side and new-side line numbers. */
const changedLines = (diff, file) => ({ old: diff.removedAt.get(file) || new Set(), now: diff.added.get(file) || new Set() });

function caseState(tree, from, to, settings, diff) {
  const paths = settings.files.map((entry) => entry.path);
  const before = textsAt(tree, from, paths);
  const after = textsAt(tree, to, paths);
  const files = settings.files.map((entry) => {
    const old = caseBlocks(before.get(entry.path) || '', entry.opener);
    const now = caseBlocks(after.get(entry.path) || '', entry.opener);
    const lines = changedLines(diff, entry.path);
    const edited = new Set([
      ...old.filter((block) => [...lines.old].some((line) => block.start <= line && line <= block.end)),
      ...now.filter((block) => [...lines.now].some((line) => block.start <= line && line <= block.end)),
    ].map((block) => block.id));
    return { ...entry, old, now, edited };
  });
  const full = files.filter((entry) => !entry.staleOnly);
  const ids = new Set(full.flatMap((entry) => [...entry.old, ...entry.now].map((block) => block.id)));
  const edited = new Set(full.flatMap((entry) => [...entry.edited]));
  return { files, full, ids, edited };
}

/** Rule 1: every case at the range end naming a label the range took away, and whether it quotes the label itself. */
function staleCases(state, gone) {
  const labels = gone.filter((entry) => entry.kind === 'label').map((entry) => ({ key: entry.key, pattern: labelPattern(entry.key) }))
    .filter((entry) => entry.pattern);
  const stale = [];
  for (const file of state.files) {
    for (const block of file.now) {
      for (const label of labels) if (label.pattern.test(block.text)) stale.push({ case: block.id, file: file.path, key: label.key, quoted: quotesLabel(block.text, label.key) });
    }
  }
  return stale;
}

/**
 * The first line of a source at `to` one of whose strings still holds each label's words, as `file:line` by
 * label. A string is a quoted one or an element text, the parts `finder` splits a line into. It says why a
 * case may only share the words, and decides nothing.
 */
function stringsHolding(tree, to, sources, keys) {
  const found = new Map();
  const open = new Map(keys.map((key) => [key, labelPattern(key)]));
  if (open.size === 0) return found;
  for (const [file, text] of textsAt(tree, to, sources)) {
    text.split('\n').forEach((row, index) => {
      const parts = [...row.split(/["'`]/).slice(1, -1), ...[...row.matchAll(/>([^<>{}]+)</g)].map((match) => match[1])];
      for (const [key, pattern] of open) {
        if (!parts.some((part) => pattern.test(part))) continue;
        found.set(key, `${file}:${index + 1}`);
        open.delete(key);
      }
    });
    if (open.size === 0) break;
  }
  return found;
}

/** A stale case as the refusal prints it: the label, the string that still holds its words, and what answers it. */
function staleLines(entry, held) {
  return [
    `stale ${entry.case} in ${entry.file} names label "${entry.key}" that the range removed`,
    ...(held ? [`  which ${held} still holds`] : []),
    entry.quoted
      ? '  it quotes the label itself, so only an edit of the case answers it'
      : `  edit the case, or when it only shares these words, answer: Case-words: ${entry.case} "${entry.key}"`,
  ];
}

/**
 * Rule 2: each case the range reaches, with the first reason it was reached. A pair of `shared`, a stale
 * hit a `Case-words:` line answered, is no reason; any other one still is.
 */
function reachedCases(tree, from, to, settings, diff, state, isSource, shared) {
  const reached = new Map();
  const reach = (id, why) => {
    if (state.ids.has(id) && !reached.has(id)) reached.set(id, why);
  };
  const idsIn = (text) => [...state.ids].filter((id) => namesId(text, id));
  const proving = [...diff.changed].filter((file) => lib.matchesAny(file, settings.tests));
  const before = textsAt(tree, from, proving);
  const after = textsAt(tree, to, proving);
  for (const file of proving) {
    const lines = changedLines(diff, file);
    for (const [text, changed] of [[before.get(file), lines.old], [after.get(file), lines.now]]) {
      if (!text) continue;
      const rows = text.split('\n');
      for (const block of testBlocks(text)) {
        if (![...changed].some((line) => block.start <= line && line <= block.end)) continue;
        for (const id of idsIn(rows.slice(block.start - 1, block.end).join('\n'))) reach(id, `its test block in ${file} changed`);
      }
    }
  }

  const keys = new Map();
  const labels = new Map();
  for (const [file, lines] of [...diff.removed, ...[...diff.addedText].map(([file, set]) => [file, [...set]])]) {
    if (!isSource(file)) continue;
    for (const line of lines) {
      for (const entry of declared(line, file)) {
        if (KEY_KINDS.has(entry.kind)) keys.set(`${entry.kind}\0${entry.key}`, entry);
        else if (entry.kind === 'label') labels.set(entry.key, labelPattern(entry.key));
      }
    }
  }
  for (const file of state.full) {
    for (const block of file.now) {
      for (const [key, pattern] of labels) {
        if (pattern && !shared.has(pair(block.id, key)) && pattern.test(block.text)) reach(block.id, `names label "${key}" a changed source line declares`);
      }
    }
  }
  if (keys.size === 0) return reached;
  const find = finder([...keys.values()]);
  const tests = lib.gitLines(tree, ['ls-tree', '-r', '--name-only', to]).filter((file) => lib.matchesAny(file, settings.tests));
  const drivenBy = new Map();
  for (const [file, text] of textsAt(tree, to, tests)) {
    const blocks = testBlocks(text);
    const rows = text.split('\n');
    rows.forEach((row, index) => {
      for (const entry of find(row).filter((hit) => names(row, hit))) {
        const block = blockAt(blocks, index + 1);
        const scope = block ? rows.slice(block.start - 1, block.end).join('\n') : text;
        const at = `${entry.kind}\0${entry.key}`;
        if (!drivenBy.has(at)) drivenBy.set(at, { entry, file, ids: new Set() });
        for (const id of idsIn(scope)) drivenBy.get(at).ids.add(id);
      }
    });
  }
  // A key the tests of many cases drive is a step on the way to them, such as the button that
  // opens a screen, and says nothing about which of them the change alters.
  for (const { entry, file, ids } of drivenBy.values()) {
    if (ids.size > MAX_DRIVEN) continue;
    for (const id of ids) reach(id, `its test in ${file} drives ${entry.kind} ${entry.key} a changed source line declares`);
  }
  return reached;
}

/** Rule 3: the title of each test the range modified or deleted lines in, as it stood at the start. */
function changedExpectations(tree, from, settings, diff) {
  const files = [...diff.removedAt.keys()].filter((file) => lib.matchesAny(file, settings.expectations));
  const texts = textsAt(tree, from, files);
  const out = [];
  for (const file of files.sort()) {
    const blocks = testBlocks(texts.get(file) || '');
    const seen = new Set();
    for (const line of [...diff.removedAt.get(file)].sort((a, b) => a - b)) {
      const block = blockAt(blocks, line);
      const title = block ? block.title : null;
      if (seen.has(title)) continue;
      seen.add(title);
      out.push({ file, title, line });
    }
  }
  // A test's own title first; a file changed only in its shared setup comes after every title.
  const rank = (entry) => (entry.title === null ? 1 : 0);
  return out.sort((a, b) => rank(a) - rank(b) || a.file.localeCompare(b.file) || a.line - b.line).map(({ file, title }) => ({ file, title }));
}

function cases(options, config) {
  const tree = options.tree || lib.repoRoot(options.cwd);
  const host = config || lib.readConfig(tree, options.config);
  const settings = casesConfig(host, options.config || path.join(lib.SPECS_DIR, 'config.yaml'));
  if (!settings) return { exit: 0, payload: { ok: true, skipped: true, stale: [], unanswered: [], expectations: [] }, out: [] };
  if (!options.range) throw new RunError(USAGE, 'BAD_ARGS', 1);
  const [fromRef, toRef] = options.range.includes('..') ? options.range.split(/\.{2,3}/) : [options.range, 'HEAD'];
  const first = commitOf(tree, fromRef);
  const to = commitOf(tree, toRef || 'HEAD');
  // The run's own part of the range when a landing rides in it (`refusal`), else the range as it stands.
  const { start: from, landed } = options.own || { start: first, landed: new Set() };

  const special = (file) => settings.files.some((entry) => entry.path === file) ||
    lib.matchesAny(file, settings.tests) || lib.matchesAny(file, settings.expectations);
  const isSource = (file) => lib.matchesAny(file, settings.sources) && !special(file) && realApp.screenSource(file, () => false);
  const diff = realApp.diffOf(tree, from, to);
  const state = caseState(tree, from, to, settings, diff);
  const listed = lib.gitLines(tree, ['ls-tree', '-r', '--name-only', to]);
  const gone = realApp.goneKeys(tree, to, listed, diff, (file) => !isSource(file), isSource);
  const answers = trailers(lib.git(tree, ['log', '--format=%H%n%B%x00', `${first}..${to}`]).split('\0')
    .filter((entry) => !landed.has(entry.trim().split('\n')[0])));
  const hits = staleCases(state, gone);
  const claimed = (entry) => !entry.quoted && answers.words.has(pair(entry.case, entry.key));
  const stale = hits.filter((entry) => !claimed(entry));
  const shared = new Set(hits.filter(claimed).map((entry) => pair(entry.case, entry.key)));
  const answered = (id) => state.edited.has(id) || answers.ids.has(id);
  const staleIds = new Set(stale.map((entry) => entry.case));
  const reached = reachedCases(tree, from, to, settings, diff, state, isSource, shared);
  // A case the brief names and the branch never wrote is unanswered too, so it is reached whether or not it exists.
  for (const id of options.proves || []) if (!reached.has(id)) reached.set(id, "the brief's Tester proves line names it");
  const fileOf = (id) => (state.full.find((file) => [...file.now, ...file.old].some((block) => block.id === id)) || state.full[0] || {}).path;
  const unanswered = [...reached].filter(([id]) => !answered(id) && !staleIds.has(id)).sort(([a], [b]) => a.localeCompare(b))
    .map(([id, why]) => ({ case: id, file: fileOf(id), why }));
  const expectations = changedExpectations(tree, from, settings, diff);
  const refused = expectations.length > 0 && state.edited.size === 0 && !answers.any;

  const held = stringsHolding(tree, to, stale.length > 0 ? listed.filter(isSource) : [], stale.map((entry) => entry.key));
  const out = [
    ...stale.flatMap((entry) => staleLines(entry, held.get(entry.key))),
    ...unanswered.map((entry) => `unanswered ${entry.case} in ${entry.file}: ${entry.why}`),
  ];
  if (refused) {
    out.push('expectations changed while no case was edited or answered:');
    out.push(...expectations.slice(0, SHOWN_TITLES).map((entry) => `  ${entry.file}: ${entry.title === null ? '(its shared setup, outside any test)' : entry.title}`));
    if (expectations.length > SHOWN_TITLES) out.push(`  and ${expectations.length - SHOWN_TITLES} more`);
  }
  if (stale.length > 0) {
    out.push('answer: edit each stale case so it names what the screen shows now, or put its Case-words line on an unpushed commit, ' +
      'beside the other trailers of its last paragraph; a reviewer reads that claim, and a Cases line never answers a stale case.');
  }
  if (unanswered.length > 0 || refused) {
    out.push('answer: edit each case the change alters, or put a "Cases: <ids>" line on the unpushed commit naming the cases ' +
      `you read that still hold${refused ? ' ("Cases: none" when the change alters no case)' : ''}.`);
  }
  const ok = out.length === 0;
  return { exit: ok ? 0 : 2, payload: { ok, range: options.range, stale: stale.map(({ quoted, ...entry }) => entry), unanswered, expectations, refused }, out };
}

/**
 * The check a landing runs over `range`, with the ids the brief's `Tester proves:` line names when
 * an intent gate passes its brief: null when it holds, else the result whose lines refuse. A landing
 * that rides in the branch (`ownPart` in run-fold.cjs, read against `base`) answers for its own change
 * alone, so the branch's own part is asked without it once the whole range holds. A script of the host
 * calls this too, and one that names no base gets the base a step of this runner reads for `tree`.
 */
function refusal(tree, config, range, brief, base) {
  if (!config.cases) return null;
  const shape = idShape(casesConfig(config, HOST_CONFIG));
  const proves = brief && fs.existsSync(brief) ? testerProves(fs.readFileSync(brief, 'utf8'), shape) : [];
  const whole = cases({ tree, range, proves }, config);
  if (whole.exit !== 0) return whole;
  const own = ownPart(tree, base || resolveBase(config, null, tree), ...range.split('..'));
  const part = own ? cases({ tree, range, proves, own }, config) : whole;
  if (part.exit === 0) return null;
  const names = own.tips.map((tip) => lib.git(tree, ['rev-parse', '--short', tip])).join(', ');
  const [ride, their] = own.tips.length > 1 ? ['landings', 'their'] : ['landing', 'its'];
  return { ...part, payload: { ...part.payload, landings: own.tips }, out: [`without what the ${ride} ${names} in this branch answered for ${their} own change:`, ...part.out] };
}

/**
 * The plan lint's finding on a brief whose `Tester proves:` line names a token of no case-id
 * shape, with the shape it wants; `configOf` is read only when the line names a token.
 */
function provesFindings(text, configOf) {
  if (tokens(text).length === 0) return [];
  const shape = idShape(casesConfig(configOf(), HOST_CONFIG));
  const other = shape ? otherTokens(text, shape) : [];
  if (other.length === 0) return [];
  const which = other.length === 1 ? 'is no case id' : 'are no case ids';
  return [`brief: the Tester proves line names ${other.map((token) => `"${token}"`).join(', ')}, which ${which} of the shape /${shape.source}/; it names case ids alone, or reads \`None.\` when the intent has no tester case`];
}

module.exports = { USAGE, cases, casesConfig, provesFindings, refusal, testerProves };
