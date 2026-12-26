/**
 * Shared fixture for the suites of a merge over an index another git process holds (run-fold-held*.test.cjs): the held
 * index, a git that answers as 2.43 does, and alpha closed beside a main that moved.
 */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { closed, git, lines, repo, run, write } = require("./run-fixture.cjs");

const REAL = execFileSync("sh", ["-c", "command -v git"], { encoding: "utf8" }).trim();
const shown = (result) => result.out + result.err;
const gitPath = (tree, name) => path.resolve(tree, git(tree, ["rev-parse", "--git-path", name]).trim());
const open = (tree) => fs.existsSync(gitPath(tree, "MERGE_HEAD"));
const text = (root, file) => fs.readFileSync(path.join(root, file), "utf8");
const stash = (root) => lines(git(root, ["stash", "list", "--format=%H"]));

/** Hold the index of `tree`, as another git process does, or one killed over it. */
const hold = (tree) => write(path.dirname(gitPath(tree, "index.lock")), "index.lock", "");

/** Leave a merge of `ref` open in `tree` that holds nothing of it, as one made by hand over a held index. */
const leaveOpen = (tree, ref) => write(path.dirname(gitPath(tree, "MERGE_HEAD")), "MERGE_HEAD", git(tree, ["rev-parse", ref]));

/** An executable `body` at `file` under `dir`. */
function script(dir, file, body) {
  write(dir, file, `#!/bin/sh\n${body}`);
  fs.chmodSync(path.join(dir, file), 0o755);
}

/**
 * The environment with a git of our own first on the PATH. `old` answers a merge over a held index as git 2.43 does,
 * and holds the index itself once `--autostash` put edits aside; `gone` lets the index go before the merge returns,
 * and then stages the file `adds`, as the `git add` that held it does. `late` is a file edited right before the merge.
 * With `theirs` it is a merge of another session that put the edits aside and holds the index, so no line of ours says so.
 */
function gitThat(fixture, { old = false, gone = false, adds = "", late = "", theirs = false }) {
  const bin = path.join(fixture.dir, `bin-${[old, gone, adds, late, theirs].join("-").replaceAll("/", "-")}`);
  script(bin, "git", `git='${REAL}'
{ [ "$1" = merge ] && [ "$2" != --quit ]; } || exec "$git" "$@"
for ref in "$@"; do :; done
lock=$("$git" rev-parse --path-format=absolute --git-path index.lock)
if [ -n "${late}" ]; then echo "a late edit" > "${late}"; fi
if ${old || theirs}; then
  case " $* $("$git" config merge.autoStash && echo --autostash) " in *"--autostash "*) [ -e "$lock" ] || aside=$("$git" stash create autostash);; esac
  if [ -n "$aside" ]; then
    "$git" reset -q --hard; "$git" update-ref MERGE_AUTOSTASH "$aside"; : > "$lock"
    ${theirs} || echo "Created autostash: $("$git" rev-parse --short "$aside")"
  fi
fi
if ${old} && [ -e "$lock" ] && ! "$git" rev-parse --verify --quiet MERGE_HEAD > /dev/null; then
  "$git" rev-parse "$ref^0" > "$("$git" rev-parse --git-path MERGE_HEAD)"
  echo "a merge" > "$("$git" rev-parse --git-path MERGE_MSG)"
  echo no-ff > "$("$git" rev-parse --git-path MERGE_MODE)"
  echo "error: Unable to write index." >&2
  echo "Automatic merge failed; fix conflicts and then commit the result."
  code=1
else
  "$git" "$@"
  code=$?
fi
if ${gone}; then rm -f "$lock"; fi
if [ -n "${adds}" ]; then "$git" add -- "${adds}"; fi
exit $code
`);
  return { env: { PATH: `${bin}${path.delimiter}${process.env.PATH}` } };
}

/** Another git process takes the primary's index right after a merge there put its edits aside. */
const heldOnceAside = (root) => script(path.join(root, ".git"), "hooks/post-index-change",
  '[ -f .git/MERGE_AUTOSTASH ] && [ "$(cat docs/b.md)" = docs ] && : > .git/index.lock && rm -f "$0"\nexit 0\n');

/** The host's post-merge hook of `root`, over which git is killed once: HEAD then holds the merge, and MERGE_HEAD stands. */
const killedOnce = (root) => script(path.join(root, ".git"), "hooks/post-merge", 'rm -f "$0"\nkill -9 $PPID\n');

/** The file a refusal says is held, once it is let go the way the refusal says. */
function letGo(refused, tree) {
  const held = shown(refused).match(/another git process holds (\S+index\.lock), or was killed over it: wait until it is gone, or remove it once no git runs there/);
  assert.ok(held, shown(refused));
  assert.equal(held[1], gitPath(tree, "index.lock"));
  fs.rmSync(held[1]);
}

/** alpha closed and gated. */
function gated() {
  const fixture = repo();
  const made = closed(fixture);
  assert.equal(run(fixture, ["gate", "--tree", made.tree]).code, 0);
  return { fixture, ...made };
}

/** The same, and main moved past it. */
function moved() {
  const { fixture, tree } = gated();
  write(fixture.root, "docs/b.md", "main moved\n");
  git(fixture.root, ["commit", "-qam", "main moved"]);
  git(fixture.root, ["push", "-q", "origin", "main"]);
  return { fixture, tree };
}

/** A commit only origin's main holds, changing `file`. */
function originMoves(fixture, file = "docs/origin.md", body = "origin moved\n") {
  const other = path.join(fixture.dir, "other");
  git(fixture.dir, ["clone", "-q", "-b", "main", fixture.remote, other]);
  git(other, ["config", "user.email", "test@example.com"]);
  git(other, ["config", "user.name", "Test"]);
  write(other, file, body);
  git(other, ["add", "-A"]);
  git(other, ["commit", "-qm", "origin moved"]);
  git(other, ["push", "-q", "origin", "HEAD:main"]);
}

/** Edit `file` and stash it under `message`, as another session does or a merge of its own; returns the entry. */
function putAside(tree, file, message) {
  write(tree, file, "of another session\n");
  git(tree, ["stash", "push", "-q", "-m", message]);
  return stash(tree)[0];
}

/** A `git merge` that failed and says it put the edits of the commit `aside` aside. */
const named = (aside) => ({ status: 1, stdout: `Created autostash: ${aside.slice(0, 7)}\n` });

const SHIP = ["ship", "alpha"];
const STEPS = [SHIP, ["gate"]];

module.exports = {
  SHIP, STEPS, gated, gitPath, gitThat, heldOnceAside, hold, killedOnce, leaveOpen, letGo, moved, named, open, originMoves, putAside, script, shown, stash, text,
};
