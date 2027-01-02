'use strict';

/**
 * A guard on what the code reads or shows, written as a list of what may not.
 *
 * What may not be read or shown has no end: the next name stands on no list, and the guard stays green. So such a guard is a closed list of
 * what may, red on anything else. Which one a test holds is read by its words (`openGuards`), in any language of a host as far as these go:
 *   - a list under a name that says it, as `FORBIDDEN = ['a', 'b']`;
 *   - a text that may not match one of several words, as `doesNotMatch(text, /a|b/)` or `not.toMatch(/a|b/)`;
 *   - a walk over a list whose every entry may not be there, as `for (const name of NAMES) expect(text).not.toContain(name)`.
 * A single name that may not stand there is a check of that name and no list, and so is a walk that refuses what stands on no list of what
 * may. What is missed or found too much costs a line: it goes to the contract reader (run-facts.cjs), who judges it. This file loads nothing.
 */

/** A longer line is no test a person wrote, and the patterns below are read over a line at a time. */
const LONGEST = 1000;
/** How many lines a call that is still open at the end of a line goes on, and how many a walk. */
const [CALL, WALK] = [4, 6];

const WORD = '[\\p{L}\\p{N}_$]';
const SAYS = '(?:forbidden|banned|denied|disallowed|prohibited|blacklist|denylist|blocklist|not_?allowed|may_?not|must_?not)';
/** What may stand between the name and its list: the call or the type that makes one of it. */
const MAKES = '(?:new )?&?(?:[\\p{L}.]{0,30}(?:set|list|of|freeze|array|vec)!?(?:<[^>]{0,40}>)? ?\\(?)? ?';
/** A name that says so, and the list of quoted words it is given, or a pattern of several. */
const NAMED = new RegExp(`(?<!${WORD})${WORD}*${SAYS}${WORD}*[^=]{0,40}=(?![=>]) ?${MAKES}(?:[\\[({] ?['"\`]|/[^/]*\\|)`, 'iu');
/** A text that may not match one of several words. */
const MATCHED = /(?:\bdoesNotMatch|\bassertNotRegex|\bassertDoesNotMatch|\brefute_match|\.not ?\.toMatch) ?\([^;]*[\p{L}\p{N}_)\]]\|[\p{L}\p{N}_(\\[]/u;

/** The head of a walk over a list, with the name of one entry. */
const ENTRY = '([\\p{L}_$][\\p{L}\\p{N}_$]*)';
const WALKS = [
  new RegExp(`\\bfor ?\\(? ?(?:(?:const|let|var) )?${ENTRY} (?:of|in) `, 'u'),
  new RegExp(`\\.(?:forEach|every)\\( ?\\(? ?${ENTRY}`, 'u'),
  new RegExp(`\\.each\\b.*[(,] ?(?:async )?\\(? ?${ENTRY} ?\\)? ?=>`, 'u'),
];
const NONE = new RegExp(`! ?(?:[\\p{L}\\p{N}_$.]+|\\[[^\\]]*\\]) ?\\.some\\( ?\\(? ?${ENTRY}`, 'u');

const HOLDS = '\\.(?:includes|has|contains|match|test)\\( ?';
/** Whether `body` refuses a text or a set that holds the entry `name`. */
function refuses(body, name) {
  const entry = `(?:new RegExp\\( ?)?${name.replace(/\$/g, '\\$')}(?!${WORD})`;
  return new RegExp([
    `\\.not ?\\.to\\p{L}+\\( ?${entry}`,
    `doesNotMatch\\([^,]+, ?${entry}`,
    `(?:\\bassert(?:\\.ok)?\\(|=>) ?! ?[\\p{L}\\p{N}_$.()]+${HOLDS}${entry}`,
    `${HOLDS}${entry} ?\\) ?(?:, ?false|\\) ?\\.to(?:Be|Equal)\\( ?false)`,
    `\\bassert ${entry} not in `,
  ].join('|'), 'u').test(body);
}
const holdsOne = (body, name) => new RegExp(`${HOLDS}(?:new RegExp\\( ?)?${name.replace(/\$/g, '\\$')}(?!${WORD})`, 'u').test(body);

/** The lines of `text` that hold such a guard, counted from 1. */
function openGuards(text) {
  const lines = text.split('\n').map((line) => (line.length > LONGEST ? '' : line.trim().replace(/\s+/g, ' ')));
  const from = (at, count) => lines.slice(at, at + count).join(' ').slice(0, LONGEST);
  /** The line at `at`, and the ones a call left open at its end goes on over. */
  const call = (at) => {
    let end = at + 1;
    while (end < at + CALL && /[[({,=]$/.test(lines[end - 1])) end += 1;
    return from(at, end - at);
  };
  const isGuard = (at) => {
    const own = lines[at];
    const open = call(at);
    const starts = (pattern) => {
      const found = pattern.exec(open);
      return found !== null && found.index < own.length ? found : null;
    };
    if (starts(NAMED) || starts(MATCHED)) return true;
    const none = starts(NONE);
    if (none && holdsOne(from(at, WALK), none[1])) return true;
    return WALKS.some((walk) => {
      const found = starts(walk);
      return found !== null && refuses(from(at, WALK).slice(found.index), found[1]);
    });
  };
  return lines.flatMap((line, at) => (line !== '' && isGuard(at) ? [at + 1] : []));
}

module.exports = { openGuards };
