'use strict';

// The call verify-item prints to run it again, where a check wrote a file of the item and where the machine gave no verdict, is the
// call it was given: with its answers for a test put back (run-test-answer.cjs) and with what it said of the reading.

const assert = require('node:assert/strict');
const test = require('node:test');

const { NAME, answering, atWork } = require('./run-answer-read-fixture.cjs');

const WRITES = `node -e "require('fs').appendFileSync('web/shop.js', '// ' + Date.now() + String.fromCharCode(10))"`;
/** A host whose wrapper finds no machine for any check. */
const HOST = 'verification:\n  run: "node wrap.cjs {tree} {test}"\n  refused: "^no machine is free$"\n';
const HELD = 'it\'s "held": `one`; $two';
const ANSWERS = `--put-back '${NAME}' --because 'it'\\''s "held": \`one\`; $two' `;

for (const [name, more, code, said] of [
  ['no proof is written', { check: WRITES }, 2, /Run it again: .*?run\.cjs (.*?), then /],
  ['no verdict was given', { config: HOST }, 5, /run the step again: .*?run\.cjs (.*?), then /],
]) {
  test(`the call to run verify-item again where ${name} has the answers and the flags of the call it repeats`, (t) => {
    const w = atWork(t, more);
    w.f.write('wrap.cjs', "console.log('no machine is free');\nprocess.exitCode = 1;\n");
    w.f.land('wrap.cjs');
    w.works();
    for (const [args, flags] of [
      [[], ''], [['--no-prove'], '--no-prove '], [['--base', 'main'], '--base main '], [answering(HELD), ANSWERS], [[...answering(HELD), '--no-prove'], `${ANSWERS}--no-prove `],
    ]) {
      const { code: exit, out } = w.verify(...args);
      assert.equal(exit, code, out);
      assert.equal(said.exec(out)?.[1], `verify-item a ${flags}--detach --tree ${w.f.root}`, out);
    }
  });
}
