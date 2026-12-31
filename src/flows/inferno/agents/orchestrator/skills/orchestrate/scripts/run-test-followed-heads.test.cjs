'use strict';

// What a name does not lead to (run-test-followed.cjs), where a file of the item holds a check that no test runs any more: a skipped test that takes
// something else of that file runs no such check, and its answer frees the line. And which function a head opens, by the name it is followed by.

const assert = require('node:assert/strict');
const test = require('node:test');

const followed = require('./run-test-followed.cjs');
const { followedOver, insideOf, namesOf, opensOf, tokensOf } = followed;
let last = null;
followed.followedOver = (states, near) => {
  last = { states, ...followedOver(states, near) };
  return last;
};
const { JS, answeredOver } = require('./run-test-changes-fixture.cjs');

for (const [text, name] of [
  ['function land ( page ) {', 'land'], ['export async function land ( page ) {', 'land'], ['async function * land ( ) {', 'land'], ['function land ( page ) : Promise < void > {', 'land'],
  ["function land ( ) : Promise < Map < string , 'one' | T [ ] > > {", 'land'], ['land ( page ) {', 'land'], ['async land ( page ) {', 'land'], ['land : ( page ) => {', 'land'], ['land : async ( page ) => {', 'land'],
  ["'land' : async page => {", 'land'], ['land : function ( ) {', 'land'], ['land : async function ( ) {', 'land'], ['const land = ( page ) => {', 'land'], ['export const land = async ( page ) => {', 'land'],
  ['const land = page => {', 'land'], ['const land : Step = async ( page ) => {', 'land'], ['const land = ( page ) : Promise < void > => {', 'land'], ['const land = async function ( ) {', 'land'], ['this . land = async ( ) => {', 'land'],
  ['exports . land = ( ) => {', 'land'], ['module . exports . land = ( ) => {', 'land'], ['module . exports = ( ) => {', ''],
  ['later ( ( ) => {', ''], ['later ( async page => {', ''], ['later ( function ( ) {', ''], ['later ( function done ( ) {', ''], ['later ( one , async function done ( ) {', ''], ['return ( ) => {', ''],
  ['if ( page ) {', null], ['for ( const one of all ) {', null], ['while ( page ) {', null], ['switch ( page ) {', null], ['} catch ( error ) {', null], ['try {', null], ['else {', null], ['class Desk {', null], ['if ( page )', null],
]) test(`the function that \`${text}\` opens is ${name === null ? 'none' : name === '' ? 'one with no name' : name}`, () => {
  assert.equal(opensOf(text), name);
});

test('a step stands in the functions around it, but in none by the name it is asked for by, and not in what makes an object', () => {
  const step = { head: 'const till = ( page ) => {', waits: ['if ( page ) {', 'land ( ) {', 'constructor ( page ) {', 'later ( ( ) => {', 'exports . sail = ( ) => {'] };
  assert.deepEqual(insideOf(step), ['till', 'land', 'sail']);
  assert.deepEqual(insideOf(step, 'land'), ['till', 'sail']);
  assert.deepEqual(insideOf(step, 'exports sail'), ['till', 'land']);
});

test('a name stands for something where it is no field, no key, no flag and no word of the language', () => {
  assert.deepEqual(namesOf(tokensOf("await land ( cart . sail , { till : 1 , more } , [ ... desk ] , /kilo/ i )")), ['land', 'cart', 'more', 'desk']);
});

const NONE = ['// Nothing.'];
const [HELP, DESK] = ['web/helpers.js', 'web/desk.js'];
const PLAIN = "test('plain', () => { plain(); });";
const back = (...rows) => ["test.skip('the Dutch list', async () => {", ...rows.map((row) => `  ${row}`), '});'];
const tested = (...rows) => ["test('sells', () => {", '  begins(9);', '  sells(8);', ...rows.map((row) => `  ${row}`), '});', PLAIN];
const MORE = ['export function read() { reads(1); }', 'export function land() { waits(1); }'];
const CJS = ['function read() { reads(1); }', 'function land() { waits(1); }', 'module.exports = { read, land };'];
/** The skipped test says `rows`, behind `head`, and the new files of the item give `more` and `desk`. */
const answered = (head, rows, more = MORE, desk = NONE) => answeredOver({ main: { [JS]: [PLAIN, ...back('read();')] }, start: { [JS]: [...tested('waits(1);'), "test('counts', () => { counts(9); lends(9); });"] },
  now: { [JS]: [...head, ...tested(), ...back(...rows)], [HELP]: more, [DESK]: desk } }, [[`${JS}: the Dutch list`, 'held side by side']]);

for (const [what, head, rows, more, desk] of [
  ['the other fields of all that is taken', ["import * as how from './helpers';"], ['how.read();']],
  ['the other fields, where one is said as a text', ["import * as how from './helpers';"], ["how['read']();"]],
  ['the other fields of an import in the test', [], ["(await import('./helpers')).read();"]],
  ['the other fields of a require', ["const read = require('./helpers').read;"], ['read();']],
  ['the other names that a file hands on one by one', ["const { read } = require('./helpers');"], ['read();'], ['exports.read = () => reads(1);', 'exports.land = () => waits(1);']],
  ['the other names that a file hands on one by one, in a block', ["const { read } = require('./helpers');"], ['read();'], ['module.exports.read = () => {', '  reads(1);', '};', 'module.exports.land = () => {', '  waits(1);', '};']],
  ['the other names of a file that the one it takes spreads', ["const { read } = require('./helpers');"], ['read();'], ["module.exports = { more: 1, ...require('./desk') };"], CJS],
  ['the other names of a file that the one it takes spreads by a name', ["const { read } = require('./helpers');"], ['read();'], ["const desk = require('./desk');", 'module.exports = { more: 1, ...desk };'], CJS],
  ['the name that something else has here', [], ["const { read: land } = await import('./helpers');", 'land();']],
  ['a key of its name', ["import { land, read } from './helpers';"], ['read({ land: true });']],
  ['a field of its name on a thing of the test', ["import { land, read } from './helpers';"], ['read(two.land);']],
]) test(`a skipped test runs none of ${what}`, () => {
  const { off, guarded } = answered(head, rows, more, desk);
  const may = guarded.flatMap(({ answer }) => answer?.may ?? []);
  assert.deepEqual([off.map(({ unanswered }) => unanswered), may, guarded.length], [[], [], 1]);
});

/** What the skipped test runs where it says `rows`, by the walk that `how` asks of its steps: each file and name there, and whether that is a guess. */
const ranBy = (how, rows, head = [], more = MORE) => {
  const { off, guarded } = answered(head, rows, more);
  assert.equal(off.length + guarded.length, 1);
  const { hooks, steps } = last.states.fileAt('', JS).tests.find(({ title }) => title === 'the Dutch list');
  return last.walk('', JS, ...how([...hooks, ...steps])).map(({ file, name, far }) => `${far ? 'far ' : ''}${file} ${name}`);
};

test('an import in a test that has a name leads to the fields that the steps beside it say of that, and to all of the file where the name stands by itself', () => {
  const ROWS = ["const how = await import('./helpers');", 'how.read();'];
  assert.deepEqual(ranBy((steps) => [steps], ROWS), [`${HELP} read`]);
  assert.deepEqual(ranBy((steps) => [steps.slice(0, 1), null, steps], ROWS), [`${HELP} read`]);
  assert.deepEqual(ranBy((steps) => [steps], [ROWS[0], 'reads(how);']).sort(), [`${HELP} land`, `${HELP} read`]);
});

test('a call that is made elsewhere in the same words is not followed from the test, and every other one by that name is', () => {
  const head = ["import { land, read } from './helpers';"];
  const made = (text) => text === 'land ( 1 )';
  assert.deepEqual(ranBy((steps) => [steps, made], ['land(1);', 'read(1);'], head), [`${HELP} read`]);
  assert.deepEqual(ranBy((steps) => [steps, made], ['land(1);', 'land(2);'], head), [`${HELP} land`]);
});

test('the values of names that give each other are read once, beside those that do show', () => {
  ranBy((steps) => [steps], ['let one = two;', "let two = [one, 'Till'];", 'read(one);']);
  const { steps } = last.states.fileAt('', JS).tests.find(({ title }) => title === 'the Dutch list');
  const found = [];
  assert.deepEqual([last.valuesOf('', JS, 'one', [], steps, found), found], [true, ["'Till'"]]);
});

test('a method runs where something calls it by its name, and one that nothing calls is a guess', () => {
  const METHODS = ['  read() { reads(1); }', '  land() { waits(1); }'];
  for (const [call, rows] of [
    ['new Desk()', ['export class Desk {', ...METHODS, '}']], ['Desk', ['export const Desk = {', ...METHODS.map((row) => `${row},`), '};']], ['Desk', ['export const Desk = {', '  read: () => { reads(1); },', '  land: () => { waits(1); },', '};']],
  ]) {
    const by = (said) => ranBy((steps) => [steps], [`${call}.${said};`], ["import { Desk } from './helpers';"], rows);
    assert.deepEqual(new Set(by('read()')), new Set([`${HELP} Desk`, `far ${HELP} Desk`]), rows.join(' '));
    assert.deepEqual(new Set(by('read().land()')), new Set([`${HELP} Desk`]), rows.join(' '));
  }
});
