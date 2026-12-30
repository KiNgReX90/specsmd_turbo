'use strict';

// What the texts say that a step stands behind (run-test-behind.cjs), each by itself: the rows of a loop, how surely a head keeps a step from being done,
// and what stands around a call in one statement.

const assert = require('node:assert/strict');
const test = require('node:test');

const { MAY, NOT, SURE, aroundCall, aroundOf, asksIn, bind, fieldIn, handedTo, kindOf, paramsOf, rowsOf, skipsBy, turnsOf } = require('./run-test-behind.cjs');

/** A text as its tokens, and values as one text each. */
const cut = (text) => text.split(' ');
const flat = (found) => Object.fromEntries([...found].map(([name, tokens]) => [name, tokens.join(' ')]));
/** What some names stand for: `valueOf` of a file that says these. */
const SAID = { ALL: "[ 'a' , 'b' ]", ONE: 'ALL', TEN: '10', MANY: '3', 'WORDS.all': "[ 'c' ]", true: "'no'" };
const valueOf = (path) => (SAID[path.join('.')] ? { tokens: cut(SAID[path.join('.')]), valueOf } : null);
const rowsIn = (text, given = []) => rowsOf(text, given, valueOf)?.map(flat) ?? null;
const each = (name, ...values) => values.map((value) => ({ [name]: value }));

test('a loop over a list gives its name each value that shows', () => {
  for (const [list, expected] of [
    ['ALL', each('what', "'a'", "'b'")], ['ONE', each('what', "'a'", "'b'")], ['WORDS . all', each('what', "'c'")], ['( ALL )', each('what', "'a'", "'b'")],
    ['[ 20 , TEN ]', each('what', '20', '10')], ['[ true , TEN ]', each('what', 'true', '10')], ["[ ( ) => land ( ) , 'b' ]", [{}, { what: "'b'" }]],
    ['[ . . . ALL , TEN ]', each('what', "'a'", "'b'", '10')], ['[ . . . later , TEN ]', [{}, { what: '10' }]], ['[ . . . later ]', null], ['[ ]', []],
    ['later', null], ['later . all', null], ['ALL . filter ( land )', null], ['later . slice ( 1 )', null], ['[ . . . later , TEN ] . slice ( 1 )', null], ['[ TEN ] [ 0 ]', null],
    ['ALL . reverse ( )', each('what', "'b'", "'a'")], ['ALL . reverse ( ) . slice ( - 1 )', each('what', "'a'")], ['ALL . slice ( )', each('what', "'a'", "'b'")], ['ALL . slice ( TEN )', null],
    ['ALL . keys ( )', each('what', '0', '1')], ['Object . keys ( { one : 1 , two : 2 } )', each('what', "'one'", "'two'")], ['Object . values ( { one : 1 , two : 2 } )', each('what', '1', '2')],
    ['Object . keys ( { one : 1 , . . . later } )', null], ['Object . keys ( later )', null],
  ]) assert.deepEqual([list, rowsIn(`for ( const what of ${list} ) {`)], [list, expected]);
  assert.deepEqual(rowsIn('for ( const at in { one : 1 , two : 2 } ) {'), each('at', "'one'", "'two'"));
  assert.deepEqual(rowsIn('for ( const [ at , what ] of ALL . entries ( ) ) {'), [{ at: '0', what: "'a'" }, { at: '1', what: "'b'" }]);
  assert.deepEqual(rowsIn('for ( const [ at , what ] of [ TEN , . . . later ] . entries ( ) ) {'), [{ at: '0', what: '10' }, {}]);
  assert.deepEqual(['ALL . forEach ( ( what ) => {', 'await Promise . all ( ALL . map ( ( what ) => {', 'if ( page . wide ) {', 'later ( ( what ) => {'].map((text) => rowsIn(text)), [each('what', "'a'", "'b'"), each('what', "'a'", "'b'"), null, null]);
});

test('a loop that counts gives its name each number, where it goes up by one and not far', () => {
  for (const [count, expected] of [
    ['0 ; at < 2 ; at + +', each('at', '0', '1')], ['0 ; at < 2 ; + + at', each('at', '0', '1')], ['0 ; at < 2 ; at + = 1', each('at', '0', '1')], ['1 ; at <= 2 ; at + +', each('at', '1', '2')],
    ['1 ; at < MANY ; at + +', each('at', '1', '2')], ['0 ; at < ALL . length ; at + +', each('at', '0', '1')], ['0 ; at < 4 ; at + = 2', [{}]], ['2 ; at > 0 ; at - -', [{}]],
    ['0 ; at < 21 ; at + +', [{}]], ['2 ; at < 1 ; at + +', []], ['0 ; at < later ; at + +', null], ['0 ; at < later . length ; at + +', null], ['0 ; page . wide ; at + +', null],
  ]) assert.deepEqual([count, rowsIn(`for ( let at = ${count} ) {`)], [count, expected]);
});

test('a table gives each parameter a value of its row', () => {
  assert.deepEqual(rowsIn("test . each ( [ [ 'a' , 1 ] , [ 'b' , 2 ] ] ) (", [['what'], ['size']]), [{ what: "'a'", size: '1' }, { what: "'b'", size: '2' }]);
  assert.deepEqual(rowsIn("test . each ( [ [ 'a' , 1 ] ] ) (", [['what']]), each('what', "'a'"));
  assert.deepEqual(rowsIn("test . for ( [ [ 'a' , 1 ] ] ) (", [['what']]), each('what', "[ 'a' , 1 ]"));
  assert.deepEqual(rowsIn('test . each ( ALL ) (', [['what']]), each('what', "'a'", "'b'"));
  assert.deepEqual(rowsIn('test . each ( ALL ) ('), [{}, {}]);
});

test('a head gives its function names, and a name what stands in its place', () => {
  assert.deepEqual(['async ( page , what ) => {', '( { page , what } : Shop = { } ) => {', 'page => {', '( [ , size ] , . . . more ) => {', "function land ( page , what = 'Till' ) {", 'land', 'async ( ) => {'].map((text) => paramsOf(text).map((one) => one.join(' '))),
    [['page', 'what'], ['{ page , what }'], ['page'], ['[ , size ]', '.'], ['page', 'what'], [], []]);
  const [, till] = paramsOf("function land ( page , what = 'Till' ) {");
  assert.deepEqual([bind(till, ["'Bill'"]), bind(till, ['undefined']), bind(till, null), bind(['what'], ['undefined'])].map(flat), [{ what: "'Bill'" }, { what: "'Till'" }, { what: "'Till'" }, {}]);
  for (const [param, given, expected] of [['[ at , size ]', '[ 10 , 20 ]', { at: '10', size: '20' }], ['[ , size ]', '[ 10 , 20 ]', {}], ['[ at ]', 'rows', {}], ['{ page , what : other }', "{ page : desk , what : 'x' }", { page: 'desk', other: "'x'" }],
    ['{ page , what }', '{ page , . . . more }', { page: 'page' }], ['{ land }', '{ land ( ) { } }', {}]]) assert.deepEqual([param, flat(bind(cut(param), cut(given)))], [param, expected]);
  assert.deepEqual(['for ( const [ at , { label : what } ] of WORDS ) {', 'WORDS . forEach ( ( what ) => {', 'if ( page . wide ) {', 'for ( const what of WORDS )'].map(turnsOf), [['at', 'label', 'what'], ['what'], null, null]);
  assert.deepEqual(["later ( 'one' , ( ) => {", "desk . later ( 'one' , ( ) => {", "desk ?. later ( 'one' , ( ) => {"].map(handedTo), [{ name: 'later', at: 1 }, null, null]);
});

test('a value is taken out of what holds it by a name or a place', () => {
  for (const [value, field, expected] of [["[ 'a' , 'b' ]", '1', "'b'"], ["( [ 'a' ] )", '0', "'a'"], ["[ 'a' ] . at ( 0 )", '0', null], ["( [ 'a' ] ) . concat ( [ 'b' ] )", '0', null], ["Object . freeze ( { all : 'a' } )", 'all', "'a'"],
    ["{ all : 'a' } as const", 'all', "'a'"], ["{ 'all' : 'a' }", 'all', "'a'"], ['{ all }', 'all', 'all'], ['{ all ( ) { } }', 'all', null], ["[ 'a' ]", 'length', null], ["{ all : 'a' } . more", 'all', null]]) {
    assert.deepEqual([value, fieldIn(cut(value), field)?.join(' ') ?? null], [value, expected]);
  }
});

test('a text tells how surely it keeps a step from being done', () => {
  for (const [kind, texts] of [
    [NOT, ['async function land ( ) {', "test . step ( 'it' , async ( ) => {", '{ skip : false }', '{ timeout : 10 }', 'const land = ( ) => 1', 'const page = 1', 'describe ( {', 'const land = ( ) => { return 1 }']],
    [MAY, ['try {', "later ( 'it' , ( ) => {", "if ( wide ) throw new Error ( 'x' )"]],
    [SURE, ['if ( wide ) {', 'else {', 'test . skip (', 'test . skipIf ( wide ) (', '{ skip : wide }', '{ skip : wide ? 1 : 2 }', '{ timeout : wide ? 1 : 2 }', 'return', 'if ( wide ) return', "throw new Error ( 'x' )", 'test . skip ( )', 'process . exit ( 1 )']],
    [null, ['for ( const what of ALL ) {', 'test . each ( ALL ) (', 'land ( page )', 'ALL . map ( ( what ) => { return what } )', 'ALL . map ( ( what ) => land ( what ) )', 'later ( ( ) => test . skip ( ) )', 'later ( function ( ) { return 1 } )']],
  ]) for (const text of texts) assert.deepEqual([text, kindOf(text)], [text, kind]);
  for (const [text, free, given] of [['skip ( )', SURE, NOT], ['pending ( )', SURE, NOT], ['await skip ( )', NOT, NOT], ['tc . skip ( )', MAY, MAY], ['if ( wide ) skip ( )', MAY, NOT], ['skipWide ( )', MAY, NOT], ['maySkip ( )', MAY, NOT], ['route ( ( ) => skip ( ) )', NOT, NOT], ['all ( ( ) => one ( ) , skip ( ) )', MAY, NOT], ['land ( )', NOT, NOT]]) {
    assert.deepEqual([text, skipsBy(cut(text), () => false), skipsBy(cut(text), () => true)], [text, free, given]);
  }
  assert.deepEqual(["if ( how === 'card' ) {", 'if ( isShown ( page , label ) ) {', 'if ( ! ( how ) ) {', 'if ( isShown ( page ) && how ) {'].map((text) => [...asksIn(text)]), [['how'], ['isShown'], ['how'], ['isShown', 'how']]);
});

test('a call says what stands around it in its statement', () => {
  const around = (text, name = 'land', beside = []) => { const tokens = cut(text); const at = tokens.indexOf(name); return aroundOf(tokens, at, tokens.indexOf(')', at), beside); };
  for (const [text, expected] of [
    ['wide && land ( )', ['if ( wide && ) {']], ['wide ? land ( ) : sail ( )', ['if ( wide ? ) {']], ['wide && ( land ( ) )', ['if ( wide && ) {']], ['sail ( wide ? 1 : 2 , land ( ) )', []], ['if ( land ( ) ) sail ( )', []], ['later ( ( ) => land ( ) )', ['later ( ( ) => {']],
    ['land ( ) . catch ( ( ) => { } )', ['catch ( land ) {']], ['land ( ) . catch ( ( error ) => { throw error } )', []], ['land ( ) . then ( ( ) => 1 , ( ) => 2 )', ['catch ( land ) {']], ['land ( ) . then ( ( ) => 1 )', []],
    ['land ( ) . then ( ( ) => 1 ) . catch ( ( ) => { } )', ['catch ( land ) {']], ['Promise . race ( [ land ( ) , sail ( ) ] )', ['catch ( Promise . race ) {']], ['Promise . all ( [ land ( ) , sail ( ) ] )', []], ['Promise . all ( [ land ( ) ] ) . catch ( ( ) => { } )', ['catch ( Promise . all ) {']],
  ]) assert.deepEqual([text, around(text)], [text, expected]);
  assert.deepEqual(around('if ( land ( ) ) sail ( )', 'sail').length, 1);
  const HEAD = 'land ( ) . catch ( ( error ) => {';
  assert.deepEqual([[{ key: 'throw error', waits: [HEAD] }], [{ key: 'throw error', waits: ['sail ( ) . catch ( ( error ) => {'] }], [{ key: 'sail ( )', waits: [HEAD] }]].map((beside) => around(HEAD, 'land', beside).length), [0, 1, 1]);
  for (const [text, expected] of [['later ( land )', ['later ( ( ) => {']], ['later ( page , land )', ['later ( page , ( ) => {']], ['wide && land ( ) , land ( )', []], ['wide && land ( )', ['if ( wide && ) {']], ['if ( land ) sail ( )', []], ['later ( land . all )', []], ['later ( desk . land )', []], ['[ land ]', []]]) {
    assert.deepEqual([text, aroundCall(cut(text), ['land'], [])], [text, expected]);
  }
});
