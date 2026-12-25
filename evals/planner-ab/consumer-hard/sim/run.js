'use strict';

/**
 * The simulator: `npm run sim`, or `npm run sim -- --seed 17 --trace` to see one run.
 *
 * It first runs a number of seeds with every fault, then one quiet run again and again with the
 * power cut at each of its write points in turn. It ends with what it met, and fails when a kind
 * of trouble never came up: a simulator that meets no trouble proves nothing.
 */

const fs = require('node:fs');
const path = require('node:path');

const { compile } = require('../src/rules/compiler');
const { World } = require('./world');

const RULES = path.join(__dirname, '..', 'rules', 'basin.rules');
const SEEDS = 40;
const MINUTES = 12;
/** The quiet run is just long enough for a few runs of each motor. */
const SWEEP = { seed: 6, minutes: 2.5 };
const WANTED = ['cut', 'torn', 'stall', 'leads', 'follows', 'solo', 'rewound', 'refused pulse OLD_TERM', 'refused pulse LATE',
  'settled done', 'settled short', 'settled not-run'];

function argument(argv, name, fallback) {
  const at = argv.indexOf(name);
  return at < 0 ? fallback : Number(argv[at + 1]);
}

function attempt(options, counts) {
  const world = new World(options);
  try {
    world.run();
  } catch (error) {
    const which = options.cutAt ? `the sweep, cut at write point ${options.cutAt}` : `seed ${options.seed}`;
    const again = options.cutAt ? `--cut ${options.cutAt}` : `--seed ${options.seed}`;
    process.stdout.write(`${which} failed at ${(world.time / 1000).toFixed(2)} s: ${error.stack}\nsee it again: npm run sim -- ${again} --trace\n`);
    process.exitCode = 1;
    return null;
  }
  for (const [name, count] of Object.entries(world.counts)) counts[name] = (counts[name] ?? 0) + count;
  return world;
}

function main(argv) {
  const program = compile(fs.readFileSync(RULES, 'utf8'));
  const trace = argv.includes('--trace') ? (line) => process.stdout.write(`${line}\n`) : null;
  const counts = {};
  const seed = argument(argv, '--seed', null);
  const cutAt = argument(argv, '--cut', null);
  if (seed !== null || cutAt !== null) {
    const options = cutAt === null ? { seed, minutes: MINUTES } : { ...SWEEP, cutAt };
    if (attempt({ ...options, program, trace }, counts)) process.stdout.write(`green: ${JSON.stringify(counts)}\n`);
    return;
  }
  const seeds = argument(argv, '--seeds', SEEDS);
  for (let next = 1; next <= seeds; next += 1) if (!attempt({ seed: next, minutes: MINUTES, program }, counts)) return;
  const quiet = attempt({ ...SWEEP, cutAt: 0, program }, {});
  if (!quiet) return;
  for (let point = 1; point <= quiet.points; point += 1) if (!attempt({ ...SWEEP, cutAt: point, program }, {})) return;
  process.stdout.write(`${seeds} seeds and ${quiet.points} write points are green\n`);
  for (const name of Object.keys(counts).sort()) process.stdout.write(`  ${name}: ${counts[name]}\n`);
  const missing = WANTED.filter((name) => !counts[name]);
  if (seeds >= SEEDS && missing.length > 0) {
    process.stdout.write(`the seeds never met: ${missing.join(', ')}\n`);
    process.exitCode = 1;
  }
}

main(process.argv.slice(2));
