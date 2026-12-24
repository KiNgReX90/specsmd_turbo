'use strict';

// A dispatch-log that joins accepted dispatches says what the join would leave outside before it is
// signed. The joined history starts at the oldest baseline, so it can take in a change no item reads
// outside on its own, and no call undoes a join. The refusal names the path and the item whose
// baseline brings it in, writes nothing, and --accept-outside signs the join all the same.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { fixture } = require('./run-attribution-fixture.cjs');

const ITEMS = { old: ['p/'], repair: ['p/', 'q.cjs'], other: ['i.cjs'], late: ['late.cjs'] };

const join = (f, ...more) => f.call('dispatch-log', 'alpha', '--items', 'old,repair', '--no-builder', ...more, '--tree', f.root);
const read = (f) => f.verify('--items', 'old,repair');

/** The records, log lines and sequence under the fixture's cache. */
const written = (f) => fs.readdirSync(f.cache, { recursive: true }).map((name) => path.join(f.cache, name))
  .filter((file) => /dispatch/.test(file) && fs.statSync(file).isFile() && !/(index|owner)\.json$/.test(file))
  .map((file) => [file, fs.readFileSync(file, 'utf8')]).sort();

/** One build of `item`: `files` written with `value` and accepted. */
function build(f, item, files, value) {
  const id = f.start('--item', item);
  for (const file of files) f.write(file, value);
  f.accepted(id, files);
}

/** `during` changes the tree while item old is at work, then repair writes a file under old's folder, so old is refused on its own. */
function joinable(t, during, accept = (f, id) => f.accepted(id, ['p/old.cjs'])) {
  const f = fixture(t, ITEMS);
  const old = f.start('--item', 'old');
  f.write('p/old.cjs', 'old\n');
  during(f);
  accept(f, old);
  build(f, 'repair', ['p/one.cjs'], 'repaired\n');
  assert.equal(f.verify('repair').code, 0, 'the younger item alone passes');
  assert.match(f.verify('old').out, /DISPATCH_PROOF\] dispatch ownership overlaps at p\/one\.cjs/);
  return f;
}

/** The join is refused at `file`, brought in by old, and leaves the cache as it was. */
function refused(f, file) {
  const before = written(f);
  const result = join(f);
  assert.equal(result.code, 2, result.out);
  assert.ok(result.out.includes(`DISPATCH_PROOF] dispatch-log old, repair: as one dispatch these items read ${file} outside, which none of them does on its own`), result.out);
  assert.ok(result.out.includes(`The first baseline of old (seq 1) brings in ${file}. Keep the items apart, or sign the join all the same with --accept-outside`), result.out);
  assert.deepEqual(written(f), before);
}

test('a join that takes in a put-back made while the older item was at work is refused naming it, and --accept-outside signs it', (t) => {
  const f = joinable(t, (g) => {
    build(g, 'other', ['i.cjs'], 'built\n');
    g.write('i.cjs', 'module.exports = 1;\n');
  });
  refused(f, 'i.cjs');
  const signed = join(f, '--accept-outside');
  assert.equal(signed.code, 0, signed.out);
  f.accepted(signed.data.dispatch_id, []);
  assert.deepEqual(read(f).data.outside, ['i.cjs']);
});

test('a path the older item claimed outside its ownership is refused the same way', (t) => {
  const f = joinable(t, (g) => g.write('z.cjs', 'beyond\n'), (g, id) => g.acceptedPast(id, ['p/old.cjs', 'z.cjs']));
  refused(f, 'z.cjs');
});

test('a path one of the items reads outside on its own, or none does joined, refuses no join', (t) => {
  const f = joinable(t, () => {});
  const id = f.start('--item', 'repair');
  f.write('p/one.cjs', 'repaired again\n');
  f.write('i.cjs', 'an escape\n');
  f.accepted(id, ['p/one.cjs']);
  assert.deepEqual(f.verify('repair').data.outside, ['i.cjs']);
  assert.equal(join(f).code, 0);
  assert.equal(join(joinable(t, () => {})).code, 0);
});

test('a path an open dispatch may still explain is left to its accept, and one no open dispatch explains is refused beside it', (t) => {
  for (const [first, code] of [[true, 0], [false, 2]]) {
    const f = joinable(t, (g) => {
      if (first) g.start('--item', 'late');
      g.write('i.cjs', 'by the builder of late, or by hand\n');
    });
    if (!first) f.start('--item', 'late');
    const result = join(f);
    assert.equal(result.code, code, result.out);
  }
});

test('a joined history verify-item refuses whole is signed as before, and a correction of one record is never read', (t) => {
  const f = joinable(t, (g) => g.write('i.cjs', 'by hand\n'));
  f.start('--item', 'old');
  const g = fixture(t, { ...ITEMS, other: ['i.cjs', 'p/one.cjs'] });
  const old = g.start('--item', 'old');
  const beside = g.startOverlapping('other');
  g.write('p/one.cjs', 'by other\n');
  g.write('x.cjs', 'by hand\n');
  g.accepted(beside, ['p/one.cjs']);
  g.acceptedPast(old, []);
  g.accepted(g.start('--item', 'repair'), []);
  const result = join(g);
  assert.equal(result.code, 0, result.out);
  g.accepted(result.data.dispatch_id, []);
  assert.match(read(g).out, /overlaps at p\/one\.cjs/);
});

test('a restart of an open dispatch that takes in one accepted item joins no two accepted ones, and is signed as before', (t) => {
  const f = fixture(t, ITEMS);
  f.start('--item', 'late');
  f.write('x.cjs', 'by the builder of late\n');
  build(f, 'other', ['i.cjs'], 'built\n');
  assert.equal(f.call('dispatch-log', 'alpha', '--items', 'late,other', '--tier', 'strong', '--agent', 'builder', '--tree', f.root).code, 0);
});
