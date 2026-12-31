'use strict';

// What the tokens of a step say where a name in them has a value (run-test-values.cjs), and whether one text may stand for another by that
// (run-test-lost.cjs, run-test-may.cjs), each by itself.

const assert = require('node:assert/strict');
const test = require('node:test');

const { mayBeSaid, mayMean, placeIn, tells } = require('./run-test-lost.cjs');
const { handsIn, joined: joinedIn, openIn } = require('./run-test-may.cjs');
const { allIn, among, isChain, joined, namesIn, ofOwn, pathsIn, putIn, putValues } = require('./run-test-values.cjs');

/** A text as its tokens, and values by name as one text each. */
const cut = (text) => text.split(' ');
const given = (values) => new Map(Object.entries(values).map(([name, text]) => [name, cut(text)]));

test('a name that is said by itself has its value there, and a field of it what that holds', () => {
  const values = { what: "'All'", one: "{ all : { it : 'It' } , more : 'More' }", rows: "[ 'Row' ]", desk: 'page' };
  for (const [text, expected] of [
    ['clicks ( page , what )', "clicks ( page , 'All' )"], ['clicks ( desk , now . what )', 'clicks ( page , now . what )'], ['{ what : 1 , to : what }', "{ what : 1 , to : 'All' }"], ['one . more', "'More'"], ['one ?. more', "'More'"],
    ["one [ 'more' ]", "'More'"], ['rows [ 0 ]', "'Row'"], ['rows [ at ]', "[ 'Row' ] [ at ]"], ['one . all . it', "'It'"], ['desk ( )', 'page ( )'], ['desk . all', 'page . all'],
    ['one . less', `${values.one} . less`], ['one . less . it', `${values.one} . less . it`], ['one . more ( )', `${values.one} . more ( )`],
  ]) assert.deepEqual([text, putIn(cut(text), given(values)).join(' ')], [text, expected]);
  const tokens = cut('clicks ( page )');
  assert.equal(putIn(tokens, new Map()), tokens);
});

test('a template says what its holes come to, as a text where all of them say a value', () => {
  for (const [template, all, expected] of [
    ['`Send ${all}`', "'both'", "'Send both'"], ['`Send ${all}`', '2', "'Send 2'"], ['`Send ${all}`', 'both', '`Send ${both}`'], ['`Send ${all}`', '- 1', '`Send ${- 1}`'], ['`Send ${all} of ${more}`', "'both'", '`Send both of ${more}`'],
    ['`Send ${more}`', "'both'", '`Send ${more}`'], ['`Send \\${all}`', "'both'", '`Send \\${all}`'], ['`Send $all`', "'both'", '`Send $all`'], ['`Send {all}`', "'both'", '`Send {all}`'], ["`Send ${'x' + all}`", "'both'", "'Send xboth'"],
    ['`Send ${all.it}`', "{ it : 'It' }", "'Send It'"], ['`Send ${lands({ to: all })} $`', "'both'", "`Send ${lands ( { to : 'both' } )} $`"], ["`Send ${'all'}`", "'both'", "`Send ${'all'}`"],
  ]) assert.deepEqual([template, putIn([template], given({ all }))], [template, [expected]]);
});

test('a value that shows by itself is put only where nothing is asked or called of it', () => {
  for (const [text, expected] of [['LABELS . all', "'All'"], ['LABELS . all . length', null], ['LABELS . all ( )', null], ['asked . push ( one )', null], ['asked', '[ ]'], ['desk . asked', null], ["clicks ( LABELS [ 'all' ] )", "clicks ( 'All' )"]]) {
    assert.deepEqual([text, putValues(cut(text), given({ 'LABELS . all': "'All'", asked: '[ ]' })).join(' ')], [text, expected ?? text]);
  }
  const tokens = cut('asked');
  assert.equal(putValues(tokens, new Map()), tokens);
});

test('what tokens name, by itself and as a path, also in a template', () => {
  for (const [tokens, names, paths] of [
    [cut('clicks ( desk . page , { all : what , more } )'), ['clicks', 'desk', 'what', 'more'], ['desk . page', 'what', 'more']], [cut('await land ( )'), ['land'], []], [cut("rows [ 0 ] . all"), ['rows'], ['rows . 0 . all']], [cut('rows [ at ]'), ['rows', 'at'], ['at']],
    [['`a ${one.two} ${{ three : 3 }}`', "'${four}'"], ['one'], ['one . two']],
  ]) assert.deepEqual([tokens, [...namesIn(tokens)], [...pathsIn(tokens).keys()]], [tokens, names, paths]);
  assert.deepEqual([['desk'], ['desk', '.', 'page'], ['desk', '?.', 'page'], ['desk', '.'], ['desk', 'page'], cut('opens ( )'), ["'desk'"], ['.', 'desk']].map(isChain), [true, true, true, false, false, false, false, false]);
  assert.deepEqual([allIn(['`a ${one.two}`', 'x']), allIn(['`a`', 'x'])], [['`a ${one.two}`', 'x', 'one', '.', 'two'], ['`a`', 'x']]);
  assert.deepEqual([...among(given({ one: '1', two: '2' }), new Set(['two', 'three']))], [['two', ['2']]]);
  for (const [text, expected] of [['this . page . goto ( )', 'page . goto ( )'], ['this . goto ( )', 'this . goto ( )'], ['clicks ( this , this . page )', 'clicks ( this , page )'], ['page . this', 'page . this']]) assert.equal(ofOwn(cut(text)).join(' '), expected);
});

test('a text in parts is one text, and what is taken there and then of an object is that', () => {
  for (const [text, expected] of [
    ["'Sa' + 've'", "'Save'"], ["'Sa' + 've' + 'd'", "'Saved'"], ["all + 've'", null], ["'Sa' + all", null], ["1 + 've'", null], ["'Sa' , 've'", null], ["'Sa' - 've'", null],
    ["Number ( '10' )", '10'], ["parseFloat ( '1.5' )", '1.5'], ["lands ( '10' )", null], ["Number ( 'ten' )", null], ["Number ( '10' , 2 )", null],
    ["{ all : 'Send' } . all", "'Send'"], ["{ all : 'Send' } . more", null], ["lands ( { all : 'Send' } . all )", "lands ( 'Send' )"], ["{ all : 'Send' } ?. all", null],
  ]) assert.deepEqual([text, joined(cut(text)).join(' ')], [text, expected ?? text]);
  assert.deepEqual(["'Sa' + 've'", "all + 've'", "'Sa' + all"].map((text) => joinedIn(cut(text)).join(' ')), ["'Save'", "all + 've'", "'Sa' + all"]);
});

test('a step tells what a test does where it says a value or a name of the project', () => {
  const entry = (text, mean = []) => ({ tokens: cut(text), mean, step: { said: cut(text), key: text } });
  const telling = ['const page = opens ( )', "const word = 'Send'", 'const { one } = rows', 'return lands ( )', "return 'Send'", 'land ( )', 'desk . land ( )', 'page . waitForTimeout ( lands ( 10 ) )'];
  const silent = ['const rows = [ ]', 'let count = 0', "let word = ''", 'const on = true', 'return page', 'return page . all', 'return', 'test . setTimeout ( 60000 )', 'page . waitForTimeout ( 10 )', 'land', 'Promise . all ( [ ] )', 'console . log ( )'];
  assert.deepEqual([telling, silent].map((some) => some.filter((text) => tells(entry(text)))), [telling, []]);
  assert.deepEqual([tells(entry('Promise . all ( [ ] )', ["'x'"])), tells(entry('land', ["'x'"]))], [true, false]);
});

test('a text may be what another said where no value of them differs', () => {
  for (const [now, was, expected] of [
    ["clicks ( page , t ( 'all' ) )", "clicks ( page , 'All' )", true], ['clicks ( page , all )', "clicks ( page , 'All' )", true], ["clicks ( page , 'All' )", 'clicks ( page , all )', true], ["clicks ( desk , 'All' , 1 )", "clicks ( page , 'All' )", true], ["clicks ( page , [ all ] )", "clicks ( page , [ 'All' ] )", true],
    ["clicks ( all ) . first ( )", "clicks ( 'All' ) . first ( )", true], ['land', 'land', true],
    ["clicks ( page , 'Later' )", "clicks ( page , 'All' )", false], ['clicks ( page )', "clicks ( page , 'All' )", false], ["sends ( page , 'All' )", "clicks ( page , 'All' )", false], ['clicks ( page , - 1 )', 'clicks ( page , 1 )', false], ['clicks ( page , true )', 'clicks ( page , false )', false],
    ["clicks ( page , [ 'One' ] )", "clicks ( page , [ 'All' ] )", false], ["clicks ( 'All' ) . first ( )", "clicks ( 'All' ) . last ( )", false], ['land', 'sail', false],
  ]) assert.deepEqual([now, was, mayMean(cut(now), cut(was))], [now, was, expected]);
  assert.deepEqual(['opens ( shop )', 'await opens ( shop )', 'desk . opens ( shop )', 'desk ?. opens ( shop )', 'desk . opens ( shop ) , opens ( shop )'].map((text) => placeIn(text, 'opens ( shop )')), [0, 6, -1, -1, 24]);
  const having = mayBeSaid(['clicks ( all )', 'clicks ( more )', 'sends ( all )'].map((full) => ({ words: [full], full })));
  assert.deepEqual(['clicks ( all )', 'clicks ( more )', 'sends ( all )', 'clicks ( none )'].map((full) => having({ words: [full], full }).map((one) => one.full)), [['clicks ( all )', 'clicks ( more )'], ['clicks ( more )'], ['sends ( all )'], []]);
});

test('a step says which of its names have no one value, and which it hands to a call', () => {
  const step = (mean, said = mean) => ({ said: cut(said), mean: () => cut(mean) });
  for (const [mean, said, expected] of [['await clicks ( page , label )', undefined, ['clicks', 'page', 'label']], ['clicks ( page , label )', 'clicks ( page )', ['clicks', 'page']], ['clicks ( { label : one } )', undefined, ['clicks', 'one']], ['/ab/ . test ( page )', undefined, ['test', 'page']]]) assert.deepEqual([mean, openIn(step(mean, said))], [mean, expected]);
  for (const [text, expected] of [['desk . row ( one ) . first ( )', ['one']], ['clicks ( page . row ( one ) )', ['clicks', 'page', 'row', 'one']], ['[ one , two ]', ['one', 'two']], ['desk . row ( one . all )', ['one', 'all']]]) assert.deepEqual([text, [...handsIn(step(text))].filter((token) => /^\w/.test(token))], [text, expected]);
});
