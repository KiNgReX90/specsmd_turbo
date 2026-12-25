'use strict';

/** Identifier sequences in the ledger, with source locations for surgical edits. */
const {
  TransitionError, findKeyLine, indentOf, isSkippable, setField, stripInlineComment,
} = require('./state-ledger.cjs');

/** An id as a list member: plain when it can be, else double-quoted so the list still parses. */
const scalar = (id) => (/^[a-zA-Z0-9_./-]+$/.test(id) ? id : JSON.stringify(id));

function readList(lines, entry, key) {
  const index = findKeyLine(lines, entry.start, entry.end, entry.keyIndent, key);
  const fail = () => {
    throw new TransitionError(
      `entry ${entry.id} has an invalid ${key} sequence near line ${index + 1}`,
      key === 'tester_cases' ? 'LIST_FORM' : 'DEPENDS_FORM'
    );
  };
  if (index === -1) return { index, form: 'absent', members: [] };
  const scalar = (source) => {
    const value = source.trim();
    let decoded;
    if (/^'(?:[^']|'')*'$/.test(value)) decoded = value.slice(1, -1).replace(/''/g, "'");
    else if (value.startsWith('"')) {
      try { decoded = JSON.parse(value); } catch { fail(); }
    } else if (/^[a-zA-Z0-9_./-]+$/.test(value)) decoded = value;
    else fail();
    if (typeof decoded !== 'string' || !decoded.length) fail();
    return decoded;
  };
  const raw = stripInlineComment(lines[index].slice(entry.keyIndent + key.length + 1)).trim();
  const members = [];
  const form = raw ? 'inline' : 'block';
  if (raw) {
    if (!raw.startsWith('[') || !raw.endsWith(']')) fail();
    const body = raw.slice(1, -1);
    let quote = null;
    let from = 0;
    for (let i = 0; i <= body.length; i++) {
      const char = body[i];
      if (quote) {
        if (quote === '"' && char === '\\') i++;
        else if (quote === "'" && char === "'" && body[i + 1] === "'") i++;
        else if (char === quote) quote = null;
      } else if (char === '"' || char === "'") quote = char;
      else if (char === ',' || i === body.length) {
        const token = body.slice(from, i).trim();
        // YAML allows one trailing comma in a flow sequence.
        if (token) members.push({ value: scalar(token), source: token, line: index });
        else if (i !== body.length) fail();
        from = i + 1;
      }
    }
    if (quote) fail();
  }
  let memberIndent = null;
  for (let i = index + 1; i < entry.end; i++) {
    if (isSkippable(lines[i])) continue;
    const indent = indentOf(lines[i]);
    const sequenceLine = /^ *-\s+/.test(lines[i]);
    if (indent < entry.keyIndent || (indent === entry.keyIndent && !sequenceLine)) break;
    if (form !== 'block' || !sequenceLine) fail();
    if (memberIndent === null) memberIndent = indent;
    if (indent !== memberIndent) fail();
    const source = stripInlineComment(lines[i].slice(indent + 1)).trim();
    members.push({ value: scalar(source), source, line: i });
  }
  if (form === 'block' && !members.length) fail();
  return { index, form, members };
}

function listValues(lines, entry, key) {
  return readList(lines, entry, key).members.map(member => member.value);
}

/** Keep the original form and comments. An exhausted block becomes an explicit []. */
function removeListValues(lines, entry, key, ids) {
  const list = readList(lines, entry, key);
  const removed = list.members.filter(member => ids.has(member.value));
  if (!removed.length) return [];
  const remaining = list.members.filter(member => !ids.has(member.value));
  const header = lines[list.index];
  const commentAt = stripInlineComment(header).length;
  const comment = header.slice(commentAt);
  if (list.form === 'inline' || !remaining.length) {
    lines[list.index] = `${' '.repeat(entry.keyIndent)}${key}: [${remaining.map(m => m.source).join(', ')}]` +
      (comment ? ` ${comment}` : '');
  }
  if (list.form === 'block') {
    for (const member of [...removed].reverse()) {
      const source = lines[member.line];
      const comment = source.slice(stripInlineComment(source).length);
      if (comment) lines[member.line] = `${' '.repeat(indentOf(source))}${comment}`;
      else lines.splice(member.line, 1);
    }
  }
  return removed.map(member => member.value);
}

/**
 * Add each id the list does not hold yet, keeping its form and comments. An entry without the key gets it below its list
 * `under`, when that is named and stands there, else under its status, where a claim writes too. Returns the ids added,
 * so adding one twice changes nothing.
 */
function addListValues(lines, entry, key, ids, under = null) {
  const list = readList(lines, entry, key);
  const held = new Set(list.members.map(member => member.value));
  const added = [...new Set(ids)].filter(id => !held.has(id));
  if (!added.length) return [];
  if (list.form === 'block') {
    const last = list.members.at(-1).line;
    lines.splice(last + 1, 0, ...added.map(id => `${' '.repeat(indentOf(lines[last]))}- ${scalar(id)}`));
    return added;
  }
  const value = `[${[...list.members.map(member => member.source), ...added.map(scalar)].join(', ')}]`;
  const header = list.form === 'inline' ? lines[list.index] : '';
  const comment = header.slice(stripInlineComment(header).length);
  const above = list.form === 'absent' && under ? readList(lines, entry, under) : { form: 'absent' };
  if (above.form === 'absent') setField(lines, entry, key, comment ? `${value} ${comment}` : value);
  else lines.splice((above.form === 'block' ? above.members.at(-1).line : above.index) + 1, 0, `${' '.repeat(entry.keyIndent)}${key}: ${value}`);
  return added;
}

/** Make the list hold exactly `ids`, by the removal and the addition above. True when it changed. */
function setListValues(lines, entry, key, ids) {
  const wanted = new Set(ids);
  const removed = removeListValues(lines, entry, key, new Set(listValues(lines, entry, key).filter(id => !wanted.has(id))));
  const added = addListValues(lines, entry, key, ids);
  return removed.length + added.length > 0;
}

module.exports = { addListValues, readList, listValues, removeListValues, scalar, setListValues };
