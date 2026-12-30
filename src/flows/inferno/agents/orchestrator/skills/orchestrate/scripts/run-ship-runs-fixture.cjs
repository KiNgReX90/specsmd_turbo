/**
 * Shared fixture of the run-ship-runs suites: a repo with verification.ship_runs whose finalize commands log each run,
 * and alpha taken to the state ship expects.
 */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { CONFIG, closed, git, repo, run, write } = require("./run-fixture.cjs");
const { intentReviewed } = require("./review-fixture.cjs");
const lib = require("./run-lib.cjs");

const SCAN = "node scan.cjs";
const SCOPED = "node scoped.cjs";
const OUTSIDE = 'review:\n  outside: ["kb/**"]\n';

/** A finalize command that logs its name and folder beside the tree, then does what the mode file outside the tree says; " and " parts what it says of each. */
const command = (fixture, name) => `const fs = require("node:fs");
const { execFileSync, spawnSync } = require("node:child_process");
const { writeFile } = require(${JSON.stringify(require.resolve("./test-write.cjs"))});
fs.appendFileSync(${JSON.stringify(fixture.runs)}, "${name} " + process.cwd() + "\\n");
const mode = fs.existsSync(${JSON.stringify(fixture.mode)}) ? fs.readFileSync(${JSON.stringify(fixture.mode)}, "utf8") : "";
const commit = (cwd, file) => {
  writeFile(cwd + "/" + file, "late\\n");
  execFileSync("git", ["add", file], { cwd });
  execFileSync("git", ["commit", "-qm", "late " + file], { cwd });
};
const fails = { "${name} red": "a secret in kb", "${name} refused": "the wrapper refused" }[mode.split(" and ").find((one) => one.startsWith("${name} "))];
if (fails) { writeFile("report.txt", "left behind\\n"); console.log(fails); process.exit(1); }
if (mode === "${name} refuses by hand" && fs.readFileSync(".specs-inferno/state.yaml", "utf8").includes("# by hand")) process.exit(1);
if (mode === "${name} moves the base") commit(${JSON.stringify(fixture.root)}, "kb/late.md");
if (mode === "${name} sees a push") {
  const other = ${JSON.stringify(path.join(fixture.dir, "other"))};
  execFileSync("git", ["clone", "-q", "-b", "main", ${JSON.stringify(fixture.remote)}, other]);
  for (const [key, value] of [["user.email", "test@example.com"], ["user.name", "Test"]]) execFileSync("git", ["config", key, value], { cwd: other });
  commit(other, "kb/late.md");
  execFileSync("git", ["push", "-q", "origin", "main"], { cwd: other });
}
if (mode === "${name} commits here") commit(process.cwd(), "src/late.ts");
if (mode.startsWith("${name} mutates")) {
  const call = ["mutate", "--tree", process.cwd(), "--file", "src/a.ts", "--line", "1", "--replace", "export const a = 8;", "--test", "true"];
  const { status, stdout, stderr } = spawnSync(process.execPath, [${JSON.stringify(require.resolve("./run.cjs"))}, ...call], { encoding: "utf8" });
  writeFile(${JSON.stringify(path.join(fixture.dir, "mutate"))}, status + " " + stdout + stderr);
  if (mode.endsWith("fails")) process.exit(1);
}
`;

/**
 * A repo whose main carries an unscoped finalize command and one that reads only src/, with
 * `ship_runs` naming kb/ and the intent review held through a fold of kb/. `verification` adds
 * lines to that section, `review` replaces the review section, `key` the ship_runs line, `scan` gives the unscoped one a scope, and `scans` is how many such commands there are.
 */
function hosted({ verification = "", review = OUTSIDE, key = '  ship_runs: ["kb/**"]\n', scoped = "src/**", scan = null, scans = 1 } = {}) {
  const more = Array.from({ length: scans - 1 }, (_, at) => `    - ${SCAN} ${at + 1}\n`).join("");
  const config = review + CONFIG.replace("    - echo always\n    - echo scoped\n", `    - ${SCAN}\n${more}    - ${SCOPED}\n`)
    .replace('"echo scoped": ["docs/**"]', `"${SCOPED}": ["${scoped}"]${scan ? `\n    "${SCAN}": ["${scan}"]` : ""}`)
    .replace("verification:\n", () => `verification:\n${key}${verification}`);
  const fixture = repo({ config });
  fixture.scans = scans;
  fixture.mode = path.join(fixture.dir, "mode");
  fixture.runs = path.join(fixture.dir, "runs");
  write(fixture.root, "scan.cjs", command(fixture, "scan"));
  write(fixture.root, "scoped.cjs", command(fixture, "scoped"));
  write(fixture.root, "kb/page.md", "a page about gift cards and how the shop sells them\n");
  landed(fixture, "the checks");
  return fixture;
}

/** Commit what the primary checkout holds on main, and push it. */
function landed(fixture, message) {
  git(fixture.root, ["add", "-A"]);
  git(fixture.root, ["commit", "-qm", message]);
  git(fixture.root, ["push", "-q", "origin", "main"]);
}

/** A commit on main that touches only `rel`. */
function baseCommits(fixture, rel) {
  write(fixture.root, rel, `${rel} on main\n`);
  landed(fixture, `main changed ${rel}`);
}

/** Another intent claimed on main: a commit of the ledger alone, or one with `rel` beside it. */
function baseClaims(fixture, rel) {
  const state = ".specs-inferno/state.yaml";
  write(fixture.root, state, `${fs.readFileSync(path.join(fixture.root, state), "utf8").trimEnd()}
  - id: delta
    title: "Delta"
    status: in_progress
    depends_on_intents: []
    work_items: []
`);
  if (rel) write(fixture.root, rel, `${rel} on main\n`);
  landed(fixture, "another intent claimed");
}

/** Alpha closed, with an intent review recorded under the fixture's own config. */
function reviewed(fixture) {
  const made = closed(fixture);
  intentReviewed(made.tree, "alpha", "verdict: clean\n", lib.readConfig(made.tree));
  return made;
}

/** Alpha closed, reviewed and gated green; the runs log starts empty after it. */
function gated(options) {
  const fixture = hosted(options);
  const made = reviewed(fixture);
  fixture.tree = made.tree;
  const gate = run(fixture, ["gate", "--tree", made.tree]);
  assert.equal(gate.code, 0, gate.out + gate.err);
  const at = fs.realpathSync(made.tree);
  assert.deepEqual(ranSince(fixture), [...Array(fixture.scans).fill(`scan ${at}`), `scoped ${at}`]);
  return { fixture, ...made };
}

/** What the finalize commands logged since the last call of this. */
function ranSince(fixture) {
  const text = fs.existsSync(fixture.runs) ? fs.readFileSync(fixture.runs, "utf8") : "";
  fs.rmSync(fixture.runs, { force: true });
  if (fixture.tree) fs.rmSync(path.join(fixture.tree, "report.txt"), { force: true });
  return text.split("\n").filter(Boolean);
}

const ship = (fixture, tree) => run(fixture, ["ship", "alpha", "--tree", tree]);
const main = (fixture) => git(fixture.root, ["rev-parse", "main"]).trim();

/** Ship ends owing the gate, and the review only when `review` says so: exit 3, nothing merged, the worktree and main as they stood. */
function owesGate(fixture, tree, before, review = false) {
  const result = ship(fixture, tree);
  assert.equal(result.code, 3, result.out + result.err);
  assert.equal(result.out.includes("intent review owed"), review, result.out);
  assert.match(result.out, /^run gate first$/m);
  assert.equal(main(fixture), before, "main stands where it was");
  assert.equal(fs.existsSync(tree), true);
  return result;
}

module.exports = { SCAN, SCOPED, baseClaims, baseCommits, gated, hosted, landed, main, owesGate, ranSince, reviewed, ship };
