'use strict';

/**
 * What of the code a statement reaches, read by a script before any intent exists: folders and files of the tree, each
 * because the statement says so. Nothing here judges; a scout does that with the part it gets (run-scout.cjs).
 *
 * The statement says it in three ways. A path: a folder, a file, or a file still to come, whose folder then counts. A
 * name: what is written as code, what stands in backticks, a label in quotes, and the name of a file it names, so the
 * files that use that one come along. And a plain word, or two in a row, that is the name of a folder or a file. A doc
 * the statement names is part of the statement: its paths and names count, its plain words do not, and it is no code.
 *
 * Each name and word is asked of the host's code map first (`knowledge.index`): a line that holds it, under its heading,
 * gives the paths on it, and those of the page it links. What the map is silent on is looked up in the tree. A name or
 * a word that stands nearly everywhere says nothing about where the work lands, so it picks only what is named after it,
 * and each such case is a note, which the call prints and the brief holds: a scout greps it then.
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');

/** The most files a name or a word may stand in and still say where the work lands. */
const COMMON = 30;
/** The most names one call greps for, each a walk over the tree. */
const MOST_NAMES = 60;
/** A word of the code map says nothing either where more than this share of its lines holds it, and more than three do. */
const MAP_SHARE = 4;

const FLOW_FOLDER = /^\.(?:specs-inferno|specsmd|claude|codex|agents)\//;
/** What a machine wrote or only a machine reads, which no scout opens. */
const MADE = /(?:^|\/)(?:package-lock\.json|npm-shrinkwrap\.json|pnpm-lock\.yaml|go\.sum)$|\.(?:lock|map|snap|svg|csv|tsv|min\.(?:js|css|mjs))$/i;
const PROSE = /\.(?:md|mdx|markdown|txt|rst|adoc)$/i;
/** Docs of the whole project: a statement that names one asks for a line in it, and not for all it speaks of. */
const WHOLE_PROJECT = /(?:^|\/)(?:agents|changelog|claude|contributing|license|readme)\b[^/]*$/i;

/** Words that name a layer in every project, or nothing at all, by their folded form. */
const STOP = new Set(('about after again also because been before being both code common component config could does done each every existing '
  + 'file folder from give have here index instead into intent just like line made main make model more most must need only other over page plan '
  + 'please public same script server service shared should show some source statement still such take test than that their them then there these '
  + 'they thing this those type under used user util utility very view want were what when where which while will with within without work would your')
  .split(' '));

const unique = (list) => [...new Set(list)];
const stemOf = (file) => path.posix.basename(file).replace(/(?<=.)\..*$/, '');
const textOf = (file) => {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch (error) {
    return '';
  }
};

/** One form for a name in the code, a folder and a word of a person: letters and digits alone, in lower case, without the s of a plural. */
const fold = (text) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '').replace(/(?<=...)s$/, '');

/** The plain words of a text that may name something, and each two in a row as one. */
function plainWords(text) {
  const all = text.match(/\p{L}[\p{L}\p{N}]*/gu) || [];
  const says = (word) => !STOP.has(fold(word)) && !STOP.has(word.toLowerCase());
  const pairs = all.slice(1).map((word, at) => [all[at], word]).filter((pair) => pair.every((word) => word.length >= 3 && says(word)));
  return { pairs, singles: all.filter((word) => word.length >= 4 && says(word)) };
}

/** A text less what is no plain word in it: its code, its paths and its links. */
const proseOf = (text) => text.replace(/`[^`\n]*`/g, ' ').replace(/\S*(?:\/|\.[A-Za-z])\S*/g, ' ');

const WRITTEN_AS_CODE = /^(?:\w*[a-z\d][A-Z]\w*|\w*[A-Za-z\d]_[A-Za-z\d]\w*)$/;

/** The names a text gives outside its links: a span in backticks that is one name, a word written as code, a label in quotes. */
function namesIn(text) {
  const clean = text.replace(/[a-z][a-z+.-]*:\/\/\S+/gi, ' ');
  const spans = [...clean.matchAll(/`([^`\n]+)`/g)].map(([, span]) => span.trim().replace(/\([^()]*\)$/, ''));
  const labels = [...clean.matchAll(/["“]([^"“”\n]{3,60})["”]/g)].map(([, label]) => label.trim());
  return unique([
    ...spans.filter((span) => /^[A-Za-z_$][\w$]*(?:-[\w$]+)*$/.test(span) && span.length > 2),
    ...(clean.match(/[A-Za-z_]\w*/g) || []).filter((word) => WRITTEN_AS_CODE.test(word)),
    ...labels.filter((label) => /\p{L}/u.test(label)),
  ]);
}

/** What a text holds that reads as a path, as written and without the marks around it. */
function pathsIn(text) {
  return text.replace(/\]\(/g, ' ').split(/[\s`"'“”<>,;|]+/).filter((token) => /\/|\.[A-Za-z]/.test(token))
    .map((token) => [token, token.replace(/^[([{*]+/, '').replace(/[)\]}.:!?*]+$/, '').replace(/(?::\d+(?:-\d+)?|#L?\d+(?:-L?\d+)?)$/, '')]);
}

/** The tree as the reading asks it: its files, one not committed yet among them, its folders, and both by the folded name they carry. */
function treeOf(root) {
  const tracked = unique(lib.gitLines(root, ['ls-files', '--cached', '--others', '--exclude-standard'])).filter((file) => !FLOW_FOLDER.test(file) && !MADE.test(file));
  const folders = new Set();
  const named = new Map();
  const at = (key) => named.get(key) || named.set(key, { folders: new Set(), files: new Set() }).get(key);
  for (const file of tracked) {
    for (let dir = path.posix.dirname(file); dir !== '.' && !folders.has(dir); dir = path.posix.dirname(dir)) {
      folders.add(dir);
      at(fold(path.posix.basename(dir))).folders.add(dir);
    }
    if (!PROSE.test(file)) at(fold(stemOf(file))).files.add(file);
  }
  return { root, tracked, known: new Set(tracked), folders, named };
}

/** The files of code under a folder, or all of them under one that holds no code. */
function under(tree, folder) {
  const all = tree.tracked.filter((file) => file.startsWith(`${folder}/`));
  const code = all.filter((file) => !PROSE.test(file));
  return code.length > 0 ? code : all;
}

/** Whether a folder of `held` files is the app itself more than a part of it. */
const holdsTheApp = (tree, held) => held > COMMON && held > tree.tracked.length / 4;

const inTree = (name) => name !== '' && name !== '.' && !name.startsWith('..');
const plainPath = (tree, token) => path.posix.normalize(token.startsWith(`${tree.root}/`) ? token.slice(tree.root.length + 1) : token)
  .replace(/^\/+/, '').replace(/\/+$/, '');

/** The folder or file a path names as it stands, `from` a folder it may be relative to, as `{ folders, files }`, or null. */
function exact(tree, token, from) {
  const bare = plainPath(tree, token);
  for (const name of (from ? [path.posix.join(from, bare), bare] : [bare]).filter(inTree)) {
    if (tree.known.has(name)) return { folders: [], files: [name] };
    if (tree.folders.has(name)) return { folders: [name], files: [] };
  }
  return null;
}

/** What a path that names nothing as it stands may mean: a pattern, the end of a path, or a file still to come. */
function meant(tree, token) {
  const bare = plainPath(tree, token);
  if (!inTree(bare)) return null;
  if (/[*?]/.test(bare)) {
    const files = bare.includes('/') ? tree.tracked.filter((file) => lib.globToRegExp(bare).test(file)) : [];
    return files.length > 0 ? { folders: [], files } : null;
  }
  // The end of a path, as a person writes it, where the tree holds few that end so.
  const ends = (list) => list.filter((one) => one.endsWith(`/${bare}`));
  const files = ends(tree.tracked);
  const folders = bare.includes('/') ? ends([...tree.folders]) : [];
  if (files.length + folders.length > 0) return files.length + folders.length <= COMMON ? { folders, files } : null;
  const parent = path.posix.dirname(bare);
  if (!path.posix.extname(bare) || !tree.folders.has(parent)) return null;
  return { folders: [], files: tree.tracked.filter((file) => path.posix.dirname(file) === parent) };
}

/** Every path a text names that the tree holds. */
const placesIn = (tree, text, from) => pathsIn(text)
  .map(([raw, bare]) => exact(tree, raw, from) || exact(tree, bare, from) || meant(tree, bare)).filter(Boolean);

/** A place less its docs. */
const codeOf = ({ folders, files }) => ({ folders, files: files.filter((file) => !PROSE.test(file)) });

/** The host's code map as `{ keys, places }` per line that leads somewhere, or null where there is none. `config` is the host's, its keys checked. */
function mapOf(tree, config, notes) {
  const index = config.knowledge && config.knowledge.index;
  if (!index) return null;
  const file = path.resolve(tree.root, index);
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
    notes.push(`knowledge.index names ${index}, which is not there, so every name was looked up in the code`);
    return null;
  }
  const folderOf = (page) => path.posix.dirname(path.relative(tree.root, page).split(path.sep).join('/'));
  const inPage = (page) => placesIn(tree, textOf(path.join(tree.root, page)), path.posix.dirname(page));
  let heading = '';
  const rows = [];
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    if (/^#+ /.test(line)) heading = line;
    const places = placesIn(tree, line, folderOf(file));
    if (places.length === 0) continue;
    const label = `${heading}\n${line}`;
    const { pairs, singles } = plainWords(label);
    const pages = places.flatMap((place) => place.files).filter((one) => PROSE.test(one) && path.resolve(tree.root, one) !== file);
    rows.push({
      keys: new Set([...singles.map(fold), ...pairs.map((pair) => fold(pair.join(''))), ...namesIn(label).map(fold)]),
      places: () => [...places, ...pages.flatMap(inPage)].map(codeOf),
    });
  }
  return rows;
}

/**
 * What the statement reaches: `folders` and `files` of the tree, the docs it cites, and what the reading has to say.
 */
function reachOf(root, statement, config = {}) {
  const tree = treeOf(root);
  const notes = [];
  const reach = { folders: new Set(), files: new Set() };
  const wide = new Map();
  const take = (place) => {
    for (const folder of place.folders) {
      const held = under(tree, folder).length;
      if (holdsTheApp(tree, held) && !reach.folders.has(folder)) wide.set(folder, held);
      else reach.folders.add(folder);
    }
    for (const file of place.files) reach.files.add(file);
  };
  /** A path to most of the app says where the work lands only where nothing read so far says it closer. */
  const settleWide = () => {
    const alone = reach.folders.size + reach.files.size === 0;
    for (const [folder, held] of wide) {
      if (alone) reach.folders.add(folder);
      else notes.push(`${folder} holds ${held} of the ${tree.tracked.length} files of the tree, so beside what else the statement reaches it picks no part`);
    }
    wide.clear();
  };
  const map = mapOf(tree, config, notes);

  const own = placesIn(tree, statement);
  const cited = unique(own.flatMap(({ files }) => files.filter((file) => PROSE.test(file)))).sort();
  const docs = cited.filter((file) => !WHOLE_PROJECT.test(file)).map((file) => textOf(path.join(root, file)));
  const texts = [statement, ...docs];
  const places = [...own, ...docs.flatMap((text) => placesIn(tree, text))].map(codeOf);
  places.forEach(take);

  /** The lines of the map that hold a key, or null where it holds none, or so many that they say nothing. */
  const mapped = (key) => {
    const rows = (map || []).filter((row) => row.keys.has(key));
    return rows.length === 0 || rows.length > Math.max(3, map.length / MAP_SHARE) ? null : rows;
  };
  /** Takes the folders and files that carry a key as their name, less a folder that is the app itself, and says whether there are any. */
  const takeNamed = (key, name) => {
    const found = tree.named.get(key) || { folders: [], files: [] };
    const folders = [...found.folders].filter((folder) => {
      const files = under(tree, folder);
      if (files.every((file) => PROSE.test(file))) return false;
      if (!holdsTheApp(tree, files.length)) return true;
      notes.push(`${name} names the folder ${folder}, which holds ${files.length} of the ${tree.tracked.length} files of the tree, so it picks no part`);
      return false;
    });
    const count = folders.length + [...found.files].length;
    if (count > COMMON) notes.push(`${name} names ${count} folders and files, more than say where the work lands`);
    else take({ folders, files: found.files });
    return count > 0;
  };

  // A file named by itself is a name too, which the files that use it hold.
  const stems = places.flatMap(({ folders, files }) => (folders.length === 0 && files.length === 1 ? files : []))
    .map(stemOf).filter((stem) => stem.length > 2 && !STOP.has(fold(stem)));
  const names = unique([...texts.flatMap(namesIn), ...stems]);
  if (names.length > MOST_NAMES) notes.push(`the statement gives ${names.length} names, and only the first ${MOST_NAMES} were looked up`);
  for (const name of names.slice(0, MOST_NAMES)) {
    const rows = mapped(fold(name));
    if (rows) {
      rows.flatMap((row) => row.places()).forEach(take);
      continue;
    }
    const hits = lib.gitLines(root, ['grep', '--untracked', '-l', '-I', '-w', '-F', '-e', name], { tolerate: true }).filter((file) => tree.known.has(file) && !PROSE.test(file));
    if (hits.length <= COMMON) take({ folders: [], files: hits });
    else notes.push(`${name} stands in ${hits.length} files, more than say where the work lands: only what is named after it counts`);
    if (!/\s/.test(name) && !STOP.has(fold(name))) takeNamed(fold(name), name);
  }

  // A folder the person wrote as a path gives way to a closer path and to a name, and to no plain word.
  settleWide();
  const { pairs, singles } = plainWords(proseOf(statement));
  const told = new Set();
  const look = (text, key) => {
    const rows = mapped(key);
    if (rows) {
      rows.flatMap((row) => row.places()).forEach(take);
      return true;
    }
    return takeNamed(key, text);
  };
  for (const pair of pairs) if (look(pair.join(' '), fold(pair.join('')))) pair.forEach((word) => told.add(fold(word)));
  for (const word of unique(singles.filter((one) => !told.has(fold(one))))) look(word, fold(word));

  settleWide();
  const folders = [...reach.folders].sort();
  return {
    folders,
    files: unique([...folders.flatMap((folder) => under(tree, folder)), ...reach.files]).sort(),
    cited,
    notes: unique(notes),
  };
}

module.exports = { COMMON, reachOf };
