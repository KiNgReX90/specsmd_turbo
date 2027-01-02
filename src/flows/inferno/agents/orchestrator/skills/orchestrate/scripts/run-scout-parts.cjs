'use strict';

/**
 * The parts of the app a statement reaches, and the cut of them into what one scout reads (run-scout.cjs).
 *
 * A part is a folder: one the statement reaches whole (run-scout-reach.cjs), with every file under it, or the folder of
 * a file it reaches, with the reached files alone. Its size is the lines of those files, since what must be read decides
 * how many read it. A part past the lines of one scout is cut in the order of its paths, so a folder in it stays
 * together, and small parts share a scout. A file is never cut: whoever reads one end of it greps the other too, so a
 * file alone past the lines goes to one scout whole, who reads line ranges of it.
 */

const fs = require('fs');
const path = require('path');

const { reachOf } = require('./run-scout-reach.cjs');

/** The lines of a text file as the tree holds it now, or null for what is no file here, a link, or no text. */
function linesOf(file) {
  let body;
  try {
    if (!fs.lstatSync(file).isFile()) return null;
    body = fs.readFileSync(file);
  } catch (error) {
    return null;
  }
  if (body.subarray(0, 8000).includes(0)) return null;
  let count = 0;
  for (const byte of body) if (byte === 10) count += 1;
  return body.length > 0 && body[body.length - 1] !== 10 ? count + 1 : count;
}

const total = (files) => files.reduce((sum, one) => sum + one.lines, 0);

/** The parts of the app `statement` reaches in `tree`, each `{ name, files: [{ file, lines }], lines }`, with the docs it cites and the notes of the reading. */
function partsOf(tree, statement, config) {
  const { folders, files, cited, notes } = reachOf(tree, statement, config);
  const groups = new Map();
  for (const file of files) {
    const lines = linesOf(path.join(tree, file));
    if (lines === null) continue;
    // The folders come sorted, so the first that holds the file is the one around every other.
    const name = folders.find((folder) => file.startsWith(`${folder}/`)) || path.posix.dirname(file);
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push({ file, lines });
  }
  const parts = [...groups].map(([name, held]) => ({ name, files: held, lines: total(held) }));
  return { parts, cited, notes };
}

/** A part past the lines of one scout, cut in the order of its paths into pieces of at most `budget` lines, or one file. */
function cutPart(part, budget) {
  const pieces = [];
  for (const one of part.files) {
    const last = pieces[pieces.length - 1];
    if (last && last.lines + one.lines <= budget) {
      last.files.push(one);
      last.lines += one.lines;
    } else pieces.push({ name: part.name, files: [one], lines: one.lines });
  }
  return pieces;
}

/** What each scout reads, `{ parts: [<name>], files, lines }`: every file once, and at most `budget` lines unless it is one file. */
function cutParts(parts, budget) {
  const scouts = [];
  for (const piece of parts.flatMap((part) => (part.lines > budget ? cutPart(part, budget) : [part]))) {
    const fits = scouts.find((scout) => scout.lines + piece.lines <= budget);
    const scout = fits || { parts: [], files: [], lines: 0 };
    if (!fits) scouts.push(scout);
    if (!scout.parts.includes(piece.name)) scout.parts.push(piece.name);
    scout.files.push(...piece.files);
    scout.lines += piece.lines;
  }
  return scouts;
}

/** The cut for at most `most` scouts, `{ scouts, lines }`: where `budget` lines each give more, the lines rise until it fits, so nothing reached is dropped. */
function cutWithin(parts, budget, most) {
  let lines = budget;
  let scouts = cutParts(parts, lines);
  while (scouts.length > most) {
    lines = Math.ceil(Math.max(lines * 1.05, total(parts) / most) / 100) * 100;
    scouts = cutParts(parts, lines);
  }
  return { scouts, lines };
}

module.exports = { cutParts, cutWithin, linesOf, partsOf };
