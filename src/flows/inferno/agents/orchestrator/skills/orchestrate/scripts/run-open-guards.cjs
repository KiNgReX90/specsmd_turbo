'use strict';

/**
 * A guard on what the code reads or shows, written as a list of what may not.
 *
 * What may not be read or shown has no end: the next name stands on no list, and the guard stays green. So such a guard is a closed list of
 * what may, red on anything else. Which one a test holds is read by its words (`openGuards`), in any language of a host as far as these go:
 *   - a list under a name that says it, as `FORBIDDEN = ['a', 'b']`;
 *   - a text that may not match one of several words, as `doesNotMatch(text, /a|b/)` or `not.toMatch(/a|b/)`;
 *   - a walk over a list whose every entry may not be there, as `for (const name of NAMES) expect(text).not.toContain(name)`.
 * A single name that may not stand there is a check of that name and no list. The line is for the contract reader (run-facts.cjs), who judges it.
 * This file loads nothing.
 */

const SAYS = '(?:forbidden|banned|denied|disallowed|prohibited|blacklist|denylist|blocklist|not[_-]?allowed|may[_-]?not|must[_-]?not)';
/** What may stand between the name and its list: the call or the type that makes one of it. */
const MAKES = '(?:new\\s+)?&?(?:[\\p{L}.]*(?:set|list|of|freeze|array|vec)!?(?:<[^>\\n]*>)?\\s*\\(?\\s*)?';
/** A name that says so, and the list it is given, a pattern of several words among them. */
const NAMED = new RegExp(`(?<![\\p{L}\\p{N}])[\\p{L}\\p{N}_]*${SAYS}[\\p{L}\\p{N}_]*[^\\n=]{0,40}=(?![=>])\\s*${MAKES}(?:[\\[({]|/[^/\\n]*\\|)`, 'giu');
/** A text that may not match one of several words. */
const MATCHED = /(?:\.\s*doesNotMatch|\bassertNotRegex|\bassertDoesNotMatch|\brefute_match|\.not\s*\.\s*toMatch)\s*\([^\n]*[\p{L}\p{N}_)\]]\|[\p{L}\p{N}_(\\[]/gu;
/** A walk over a list, with the name of one entry, and what follows it. */
const WALKS = [
  /\bfor\s*\(?\s*(?:const|let|var)?\s*([\p{L}_$][\p{L}\p{N}_$]*)\s+(?:of|in)\s/gu,
  /\.(?:forEach|every)\(\s*\(?\s*([\p{L}_$][\p{L}\p{N}_$]*)/gu,
  /![\p{L}\p{N}_$.]+(?:\[[^\n]*\])?\s*\.some\(\s*\(?\s*([\p{L}_$][\p{L}\p{N}_$]*)/gu,
  /!\s*\[[^\n\]]*\]\s*\.some\(\s*\(?\s*([\p{L}_$][\p{L}\p{N}_$]*)/gu,
];
/** How far behind the head of a walk its check is looked for. */
const BEHIND = 300;

/** Whether the walk in `text` refuses each entry `name`: it is what may not be held. `some` is refused as a whole by the mark before it. */
function refuses(text, name, some) {
  const entry = `\\(\\s*(?:new\\s+RegExp\\(\\s*)?${name.replace(/\$/g, '\\$')}(?![\\p{L}\\p{N}_$])`;
  const held = `\\.\\s*(?:includes|has|contains|match|test|indexOf)${entry}`;
  const behind = new RegExp(some ? held : `\\.not\\s*\\.\\s*to\\w+${entry}|!\\s*[\\p{L}\\p{N}_$.()]+${held}|doesNotMatch\\([^\\n,]+,\\s*(?:new\\s+RegExp\\(\\s*)?${name.replace(/\$/g, '\\$')}(?![\\p{L}\\p{N}_$])|(?<![\\p{L}\\p{N}_$])${name.replace(/\$/g, '\\$')}\\s+not\\s+in\\s`, 'u');
  return behind.test(text);
}

/** The lines of `text` that hold such a guard, counted from 1. */
function openGuards(text) {
  const at = [
    ...[...text.matchAll(NAMED), ...text.matchAll(MATCHED)].map((match) => match.index),
    ...WALKS.flatMap((walk, index) => [...text.matchAll(walk)].filter((match) => refuses(text.slice(match.index, match.index + BEHIND), match[1], index > 1)).map((match) => match.index)),
  ];
  return [...new Set(at.map((index) => text.slice(0, index).split('\n').length))].sort((a, b) => a - b);
}

module.exports = { openGuards };
