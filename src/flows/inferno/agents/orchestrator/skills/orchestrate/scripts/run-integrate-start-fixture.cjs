/** An intent's worktree on one commit of its own, and the landings of it a test holds to what they read or refuse. */
const assert = require("node:assert/strict");
const path = require("node:path");
const { CONFIG, git, opened, repo, run, write } = require("./run-fixture.cjs");

/** One integrate check, over src/ alone. */
const CHECKED = CONFIG.replace(
  '  finalize_scopes:\n    "echo scoped": ["docs/**"]',
  '  integrate:\n    - echo scoped\n  finalize_scopes:\n    "echo scoped": ["src/**"]',
);
const LAND = ["--item", "a-one"];
const shown = (result) => result.out + result.err;
const sha = (tree, ref = "HEAD") => git(tree, ["rev-parse", ref]).trim();
const short = (tree, ref) => git(tree, ["rev-parse", "--short", ref]).trim();

function commit(tree, rel, body, message = `change ${rel}`) {
  write(tree, rel, body);
  git(tree, ["add", "-A"]);
  git(tree, ["commit", "-qm", message]);
  return sha(tree);
}

/** An intent's worktree with one commit of its own to src/a.ts, in the scope of `echo scoped`. */
function working(options = {}, before = () => {}) {
  const fixture = repo({ config: CHECKED, ...options });
  before(fixture);
  const { tree, branch } = opened(fixture);
  return { fixture, tree, branch, work: commit(tree, "src/a.ts", "export const a = 4;\n") };
}
const integrate = (fixture, tree, ...args) => run(fixture, ["integrate", "--tree", tree, ...args]);

function refused(fixture, tree, args, line) {
  const before = sha(tree);
  const result = integrate(fixture, tree, ...args);
  assert.equal(result.code, 1, `${args.join(" ")}: ${shown(result)}`);
  assert.match(shown(result), line);
  assert.doesNotMatch(result.out, /echo scoped/);
  assert.equal(sha(tree), before, "refused before the fold");
  return shown(result);
}

const ran = (out, args) => assert.match(out, /^(PASS|GREEN) \d+s echo scoped/m, `${args.join(" ")} hid the work: ${out}`);

function read(fixture, tree, args) {
  const result = integrate(fixture, tree, ...args);
  assert.equal(result.code, 0, `${args.join(" ")}: ${shown(result)}`);
  ran(result.out, args);
  return result.out;
}

/** The landing of `items` with `args` as a job of its own: what its wait prints. */
function waited(fixture, tree, args, items = []) {
  const started = integrate(fixture, tree, ...items, ...args, "--detach");
  assert.equal(started.code, 0, `${args.join(" ")}: ${shown(started)}`);
  const ended = integrate(fixture, tree, ...items, "--wait", "--minutes", "2");
  assert.equal(ended.code, 0, `${args.join(" ")}: ${shown(ended)}`);
  return ended.out;
}

/** A tree of its own on a new branch `name` at `at`, where a sibling session works. */
function branchTree(fixture, name, at = "main") {
  const tree = path.join(fixture.dir, name.replace(/\//g, "-"));
  git(fixture.root, ["worktree", "add", "-q", "-b", name, tree, at]);
  return tree;
}

/** One build of `item` in `tree`: its dispatch, a commit to `rel`, and the accept. Returns where the dispatch started. */
function build(fixture, tree, item, rel, body, message) {
  const start = sha(tree);
  const sent = run(fixture, ["dispatch-log", "alpha", "--item", item, "--tier", "strong", "--agent", "builder", "--tree", tree, "--json"]);
  assert.equal(sent.code, 0, shown(sent));
  write(tree, rel, body);
  const accepted = run(fixture, ["accept-dispatch", JSON.parse(sent.out).dispatch_id, "--changed-paths", JSON.stringify([rel]), "--tree", tree]);
  assert.equal(accepted.code, 0, shown(accepted));
  git(tree, ["add", rel]);
  git(tree, ["commit", "-qm", message || `build ${item}`, "--", rel]);
  return start;
}

const NONE_OF_MAIN = /is no commit of main\. Read against it this branch changed nothing/;
/** The refusal of a base that holds `commitSha`, which is this branch's own by a record of it. */
const holding = (tree, commitSha) => new RegExp(`holds ${short(tree, commitSha)}, work of this branch that main lacks\\. Read against it that work is no change`);
/** The refusal of one that holds a commit of the branch's own line whose origin no record tells. */
const online = (tree, commitSha) => new RegExp(`holds ${short(tree, commitSha)}, a commit on this branch's own line that main lacks, and no reflog here says that it came from another branch\\. Read against it such work is no change`);

module.exports = { CHECKED, LAND, NONE_OF_MAIN, branchTree, build, commit, holding, integrate, online, ran, read, refused, sha, short, shown, waited, working };
