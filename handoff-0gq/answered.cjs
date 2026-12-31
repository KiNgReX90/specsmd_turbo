'use strict';
// answered.cjs <flow tree> <battery.cjs> ...: the batteries of mutes (matrix, matrix2 and own of install-20261228/judge, ways.cjs and matrix-held.cjs here), each shape asked as verify-item asks it, and where its line is held once more with an answer.
// MAIN=held: main's own skipped test says what stands under the skip already, and the item changes another row of it. OLD=1: a version that takes no answer, OFF where it holds the line.
// A line a shape: HELD (no answer opens it), LOST (free, and told as surely lost, first), VERY (free, told next: may be lost, and stands there in its very words), TOLD (free, a place that may be it). Of LOST and VERY only those places are printed, QUIET (free with an answer, and nothing is told), SHOWN or SILENT (never held, so no answer was asked).
const fs = require('fs'); const path = require('path'); const [tree, ...batteries] = process.argv.slice(2); const old = Boolean(process.env.OLD);
const S = path.join(path.resolve(tree), 'src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts'); const { answersOver } = old ? {} : require(`${S}/run-test-answer.cjs`);
const given = () => answersOver({ put_backs: ['web/cart.test.js: the Dutch list'], becauses: ['each was held against what stands now'] }, []);
global.asked = (testsChanged, ...of) => { const bare = testsChanged(...of); if (old || bare.switched_off.length === 0) return bare; const got = testsChanged(...of, given()); return { ...got, was: bare.switched_off }; };
global.verdict = (off, guarded) => {
  if (old) return off.length ? 'OFF' : guarded.length ? 'SHOWN' : 'SILENT';
  if (off.length > 0) return `HELD ${off.map(({ unanswered }) => (unanswered ?? 'no answer was taken').replace(/\s+/g, ' ').slice(0, 170)).join(' ; ')}`;
  const answers = guarded.flatMap(({ answer }) => (answer ? [answer] : [])); if (answers.length === 0) return guarded.length ? 'SHOWN' : 'SILENT';
  const may = answers.flatMap((one) => one.may ?? []); return may.length === 0 ? 'QUIET' : `${may.some(({ lost }) => lost) ? 'LOST' : may.some(({ very }) => very) ? 'VERY' : 'TOLD'} ${(may.some(({ lost, very }) => lost || very) ? may.filter(({ lost, very }) => lost || very) : may).map(({ at, step }) => `${at.line}: ${step.slice(0, 50)}`).join(' ; ').slice(0, 170)}`;
};
/** The rows of a file of tests as its blocks: each from a row that opens one to the row that closes it. */
const blocks = (rows) => { const all = []; for (const row of rows) { const open = all.at(-1); if (open && !open.done) { open.rows.push(row); open.done = /^\}\)?;?$/.test(row); } else all.push({ rows: [row], done: !/[{(]$/.test(row) }); } return all.map((one) => one.rows); };
const isOurs = (rows) => /^test(?:\.\w+(?:\(.*?\))?)?\('the Dutch list'/.test(rows[0]);
global.heldMain = (main, now) => {
  if (process.env.MAIN !== 'held' || !Array.isArray(main) || !Array.isArray(now)) return main;
  const [theirs, ours] = [blocks(main), blocks(now)]; const own = ours.find(isOurs); if (!own || !theirs.some(isOurs)) return main;
  const above = ours.filter((rows) => !/^(?:test|describe)\b/.test(rows[0]) && !theirs.some((each) => each.join('\n') === rows.join('\n')));
  return [...above, ...theirs.map((rows) => (isOurs(rows) ? (own.length > 1 ? [...own.slice(0, -1), '  old();', own.at(-1)] : own) : rows))].flat();
};
process.argv.splice(3); // a battery reads its own words there
const VERDICT = "off.length ? 'OFF' : guarded.length ? 'SHOWN' : 'SILENT'";
for (const one of batteries) {
  const text = fs.readFileSync(one, 'utf8').replace("process.argv[2]", JSON.stringify(path.resolve(tree))).replace("return testsChanged(git, DIFF, from, changed, [], [tip], ['a']);", "return asked(testsChanged, git, DIFF, from, changed, [], [tip], ['a']);")
    .replace('function judge({ main, start, now, since = [] }) {', 'function judge({ main: theirs, start, now, since = [] }) { const main = heldMain(theirs, now);').replaceAll(VERDICT, 'verdict(off, guarded)').replace("${off.length ? 'OFF   ' : shown.length ? 'SHOWN ' : 'SILENT'}", '| ${verdict(off, guarded)} |').replaceAll("o.gone || []", '[]');
  const file = path.join(path.dirname(path.resolve(one)), `asked-${process.pid}-${path.basename(one)}`); fs.writeFileSync(file, text); console.log(`== ${path.basename(one)}`); try { require(file); } finally { fs.rmSync(file); }
}
