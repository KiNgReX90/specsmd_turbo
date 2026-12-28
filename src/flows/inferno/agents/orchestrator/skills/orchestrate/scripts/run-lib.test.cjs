const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync, spawnSync } = require("node:child_process");

const { tempDir } = require("./test-temp.cjs");
const { writeFile } = require("./test-write.cjs");
const lib = require("./run-lib.cjs");

function tempdir(prefix) {
  return tempDir(prefix);
}

// The assertions about one host project's own `.specs-inferno/config.yaml` (its
// finalize commands, its finalize_scopes globs, no per-item browser run) name
// that project's scripts and live in that repo's copy of this suite. This is the
// flow source, which ships into any project, so it asserts only the library.

// --- a work item's finalize_check reaching the shell ------------------------

const CHECK = '"test -z \\"$(grep -n forbidden-literal fixture.txt)\\""';

/** A work-item spec the way the planner's template renders one. */
function itemSpec(check) {
  return `---
id: probe
title: "Probe"
intent: demo
kind: behavior
complexity: low
status: pending
depends_on: []
---

# Work Item: probe

## Execution Manifest

context:
  required:
    - path: fixture.txt
      reason: the file the check reads
ownership:
  editable:
    - fixture.txt
finalize_check: ${check}

## Technical Notes

(none)
`;
}

/** A git-free tree holding the item and the fixture its check greps. */
function probeTree(literalPresent) {
  const dir = tempdir("inferno-lib-check-");
  const spec = path.join(dir, ".specs-inferno", "intents", "demo", "work-items", "probe.md");
  fs.mkdirSync(path.dirname(spec), { recursive: true });
  writeFile(spec, itemSpec(CHECK), "utf8");
  writeFile(path.join(dir, "fixture.txt"), literalPresent ? "keep\nforbidden-literal\n" : "keep\nallowed\n", "utf8");
  return dir;
}

/** wrap: false keeps the run off the machine's build wrapper, which queues on a lock. */
function check(dir) {
  const spec = lib.readItemSpec(dir, "demo", "probe");
  return {
    command: spec.manifest.finalize_check,
    run: lib.runShell(spec.manifest.finalize_check, dir, path.join(dir, "log", "check.log"), { wrap: false }),
  };
}

test("a finalize_check with escaped quotes passes on a tree that meets it", () => {
  const clean = check(probeTree(false));
  assert.equal(clean.command, 'test -z "$(grep -n forbidden-literal fixture.txt)"');
  assert.equal(clean.run.code, 0);
});

test("the same finalize_check fails on a tree that carries the forbidden literal", () => {
  const dirty = check(probeTree(true));
  assert.notEqual(dirty.run.code, 0);
});

// --- git's own quoting -----------------------------------------------------

test("a path git quoted with its C escapes loses the quotes and keeps its bytes", () => {
  const dir = tempdir("inferno-lib-status-");
  execFileSync("git", ["init", "-q", "-b", "main", dir], { stdio: ["ignore", "pipe", "pipe"] });
  writeFile(path.join(dir, "caf\u00e9.txt"), "x\n", "utf8");

  const paths = lib.statusPaths(dir);
  assert.equal(paths.length, 1);
  assert.ok(paths[0].startsWith("caf"), `expected the quoted path, got ${paths[0]}`);
  assert.ok(!paths[0].startsWith('"'), `expected the quotes gone, got ${paths[0]}`);
});

// --- the config shape ------------------------------------------------------

test("selected host config inherits only missing project-wide sections", () => {
  const dir = tempdir("inferno-lib-host-config-");
  const configDir = path.join(dir, ".specs-inferno");
  fs.mkdirSync(configDir);
  writeFile(
    path.join(configDir, "config.yaml"),
    `verification:
  finalize:
    - echo default
  integrate:
    - echo default integrate
worktree:
  bootstrap:
    - echo default bootstrap
  preserve: true
recovery:
  idle_minutes: 45
halt:
  flag_file: .specs-inferno/halt.yaml
delivery:
  base_branch: default
`,
    "utf8",
  );
  const selectedFile = path.join(configDir, "config.codex.yaml");
  writeFile(
    selectedFile,
    `verification:
  finalize:
    - echo host
delivery:
  base_branch: host
`,
    "utf8",
  );

  const selected = lib.readConfig(dir, ".specs-inferno/config.codex.yaml");
  assert.deepEqual(selected.verification, { finalize: ["echo host"] });
  assert.deepEqual(selected.worktree, {
    bootstrap: ["echo default bootstrap"],
    preserve: "true",
  });
  assert.deepEqual(selected.recovery, { idle_minutes: "45" });
  assert.deepEqual(selected.halt, { flag_file: ".specs-inferno/halt.yaml" });
  assert.deepEqual(selected.delivery, { base_branch: "host" });

  writeFile(
    selectedFile,
    `verification:
  finalize:
    - echo host
worktree:
  bootstrap: []
delivery:
  base_branch: host
`,
    "utf8",
  );
  const explicit = lib.readConfig(dir, ".specs-inferno/config.codex.yaml");
  assert.deepEqual(explicit.worktree, { bootstrap: [] });

  writeFile(
    selectedFile,
    `autonomy:
  mode: autopilot
`,
    "utf8",
  );
  const hostOnly = lib.readConfig(dir, ".specs-inferno/config.codex.yaml");
  assert.equal(hostOnly.verification, undefined);
  assert.equal(hostOnly.delivery, undefined);
  assert.deepEqual(hostOnly.worktree, {
    bootstrap: ["echo default bootstrap"],
    preserve: "true",
  });
});

test("a verification block that is not a map of command lists is refused with the reason", () => {
  const dir = tempdir("inferno-lib-badconfig-");
  fs.mkdirSync(path.join(dir, ".specs-inferno"));
  writeFile(path.join(dir, ".specs-inferno", "config.yaml"), "verification: yes\n", "utf8");

  assert.throws(
    () => lib.readConfig(dir),
    (error) => {
      assert.equal(error.code, "BAD_CONFIG");
      assert.match(error.message, /verification/);
      return true;
    },
  );
});

test("a config declares its host as claude or codex, and any other host is refused", () => {
  const dir = tempdir("inferno-lib-host-");
  fs.mkdirSync(path.join(dir, ".specs-inferno"));
  const file = path.join(dir, ".specs-inferno", "config.yaml");
  writeFile(file, "host: codex\n", "utf8");
  assert.equal(lib.readConfig(dir).host, "codex");
  writeFile(file, "host: gemini\n", "utf8");
  assert.throws(
    () => lib.readConfig(dir),
    (error) => error.code === "BAD_CONFIG" && /host in .* must be claude or codex, not gemini/.test(error.message),
  );
});

test("an integrate list holding something other than commands is refused", () => {
  const dir = tempdir("inferno-lib-badlist-");
  fs.mkdirSync(path.join(dir, ".specs-inferno"));
  writeFile(
    path.join(dir, ".specs-inferno", "config.yaml"),
    "verification:\n  integrate: npm test\n",
    "utf8",
  );

  assert.throws(() => lib.readConfig(dir), (error) => error.code === "BAD_CONFIG");
});

test('native integration verification uses the build wrapper', (t) => {
  const dir = tempdir('inferno-lib-cap-');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const wrapper = path.join(dir, 'claude-build');
  writeFile(wrapper, '#!/bin/sh\nprintf "%s\\n" "$@"\n');
  fs.chmodSync(wrapper, 0o755);
  const original = process.env.PATH;
  process.env.PATH = `${dir}${path.delimiter}${original}`;
  t.after(() => { process.env.PATH = original; });
  for (const command of ['npm run verify:integration', 'node verify-integration.mjs']) {
    assert.equal(lib.isHeavy(command), true);
    const log = path.join(dir, 'wrapped.log');
    const result = lib.runShell(command, dir, log);
    assert.equal(result.wrapped, true);
    assert.equal(result.code, 0);
    assert.ok(fs.readFileSync(log, 'utf8').includes(`--\nbash\n-c\n${command}\n`));
  }
  assert.equal(lib.isHeavy('npm run check:secrets'), false);
});

test('the shell builtin test is a probe, never a heavy command for the wrapper queue', () => {
  // A probe like `test -f src/a.ts` is a shell builtin; wrapping it makes every probe wait
  // behind whatever cargo build holds the machine lock.
  assert.equal(lib.isHeavy('test -f src/a.ts'), false);
  assert.equal(lib.isHeavy('test -f src/board/tile.ts && echo yes'), false);
  assert.equal(lib.isHeavy('[ -e dist/app.js ]'), false);
  assert.equal(lib.isHeavy('npm test'), true);
  assert.equal(lib.isHeavy('cargo test --lib mcp::tools'), true);
  assert.equal(lib.isHeavy('node --test scripts/x.test.mjs'), true);
  assert.equal(lib.isHeavy('test -f src/a.ts && npm run build'), true);
});

test('an ownership entry written as a folder with a trailing slash owns the files under it', () => {
  // verify-item held `src/scan/` against `src/scan/mod.rs` as outside ownership, because its
  // own copy of this check tested for `src/scan//`.
  assert.equal(lib.ownedBy('src/scan/mod.rs', ['src/scan/']), true);
  assert.equal(lib.ownedBy('src/scan/deep/a.rs', ['src/scan']), true);
  assert.equal(lib.ownedBy('src/scan', ['src/scan']), true);
  assert.equal(lib.ownedBy('src/scanner.rs', ['src/scan/']), false);
  assert.equal(lib.ownedBy('src/scanner.rs', ['src/scan']), false);
  assert.equal(lib.ownedBy('src/a.rs', undefined), false);
});

// A scope decides whether the gate reruns a command, so one that cannot match a path reuses
// the command's first proof forever. Each shape is refused with the entry and its fix.
function scopedConfig(scope) {
  const dir = tempdir("inferno-lib-scope-");
  fs.mkdirSync(path.join(dir, ".specs-inferno"));
  writeFile(
    path.join(dir, ".specs-inferno", "config.yaml"),
    `verification:\n  finalize:\n    - echo a\n  integrate:\n    - echo i\n  finalize_scopes:\n${scope}\n`,
    "utf8",
  );
  return dir;
}

function refusesScope(scope, reason) {
  assert.throws(
    () => lib.readConfig(scopedConfig(scope)),
    (error) => error.code === "BAD_CONFIG" && reason.test(error.message) && /finalize_scopes "echo [ab]"/.test(error.message),
  );
}

test("a finalize_scopes entry holding one glob instead of a list is refused", () => {
  refusesScope('    "echo a": src/**', /must be a list of path globs, none blank: write "echo a": \["src\/\*\*"\]/);
});

test("a finalize_scopes entry holding a blank glob is refused", () => {
  refusesScope('    "echo a":\n      - "src/**"\n      - ""', /must be a list of path globs, none blank/);
});

test("a finalize_scopes entry holding no glob is refused", () => {
  refusesScope('    "echo a": []', /must be a list of path globs, none blank/);
});

test("a finalize_scopes key naming no finalize or integrate command is refused", () => {
  refusesScope('    "echo b": ["src/**"]', /names no command in verification\.finalize or verification\.integrate/);
});

test("finalize_scopes keyed by a finalize or an integrate command reads", () => {
  const config = lib.readConfig(scopedConfig('    "echo a": ["src/**"]\n    "echo i": ["docs/**"]'));
  assert.deepEqual(config.verification.finalize_scopes, { "echo a": ["src/**"], "echo i": ["docs/**"] });
});

// --- git's output past Node's default buffer --------------------------------

const FILES = 20000;

/** A repository whose HEAD lists 20,000 paths, about 1.3 MB of them, with nothing checked out. */
function wideRepo() {
  const root = tempdir("inferno-lib-wide-");
  const git = (args, input = "") => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...args], { cwd: root, input, encoding: "utf8" }).trim();
  git(["init", "-q"]);
  const blob = git(["hash-object", "-w", "--stdin"]);
  const entry = (at) => `100644 ${blob}\tgift-cards/${"catalogue-".repeat(4)}${String(at).padStart(5, "0")}.txt`;
  git(["update-index", "--add", "--index-info"], `${Array.from({ length: FILES }, (_, at) => entry(at)).join("\n")}\n`);
  git(["update-ref", "HEAD", git(["commit-tree", git(["write-tree"]), "-m", "wide"])]);
  git(["read-tree", "HEAD"]);
  return root;
}

/** What `expression` gives in a child node with no NODE_OPTIONS, since a preload there can lift the cap this reads. */
function inPlainNode(root, expression, env = {}) {
  const script = `const lib = require(${JSON.stringify(path.join(__dirname, "run-lib.cjs"))});
    const tree = ${JSON.stringify(root)};
    let seen;
    try { seen = { value: ${expression} }; } catch (error) { seen = { name: error.name, code: error.code, message: error.message }; }
    process.stdout.write(JSON.stringify(seen));`;
  const result = spawnSync(process.execPath, ["-e", script], { encoding: "utf8", env: { ...process.env, ...env, NODE_OPTIONS: "" } });
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout);
}

test("a tree that lists more than 1 MiB of tracked paths is read whole, from its commit and from its index", () => {
  const root = wideRepo();
  const listed = execFileSync("git", ["ls-files"], { cwd: root, maxBuffer: 64 * 1024 * 1024 }).length;
  assert.ok(listed > 1024 * 1024 + 64 * 1024, `${listed} bytes`);
  for (const args of [["ls-tree", "-r", "--name-only", "HEAD"], ["ls-files"]]) {
    for (const options of [{}, { tolerate: true }]) {
      const seen = inPlainNode(root, `lib.gitLines(tree, ${JSON.stringify(args)}, ${JSON.stringify(options)}).length`);
      assert.deepEqual(seen, { value: FILES }, `${args[0]} ${JSON.stringify(options)}`);
    }
  }
});

test("a status of more than 1 MiB is read whole too, by the ledger's writers and by the mutants", () => {
  const root = wideRepo();
  assert.deepEqual(inPlainNode(root, "lib.dirtyPaths(tree).length"), { value: FILES });
  const from = (name) => `require(${JSON.stringify(path.join(__dirname, name))})`;
  assert.deepEqual(inPlainNode(root, `${from("run-mutate-seal.cjs")}.changedPaths(tree).length`), { value: FILES });
  assert.match(inPlainNode(root, `${from("run-mutant-runs.cjs")}.busy(tree, []).why`).value, /^the tree holds uncommitted work in gift-cards\//);
});

test("a read past the cap throws and names ENOBUFS, also where git's own failure is tolerated", () => {
  const root = tempdir("inferno-lib-cap-");
  const git = (...args) => execFileSync("git", args, { cwd: root });
  git("init", "-q");
  for (const name of ["a", "b", "c"]) writeFile(path.join(root, `${name.repeat(40)}.txt`), `${name}\n`);
  git("add", "-A");
  // git is done before the kill reaches it on a listing this short, so its exit is often 0. The read is cut all the same.
  for (const tolerate of [true, false]) {
    const seen = inPlainNode(root, `lib.git(tree, ["ls-files"], { maxBuffer: 64, tolerate: ${tolerate} })`);
    assert.equal(seen.code, "GIT", JSON.stringify(seen));
    assert.equal(seen.message, `git ls-files failed in ${root}: ENOBUFS`);
  }
  assert.deepEqual(inPlainNode(root, 'lib.git(tree, ["rev-parse", "HEAD:absent"], { tolerate: true })'), { value: null });
});

test("a listing names a file with a letter git quotes as the tree has it", () => {
  const root = tempdir("inferno-lib-quoted-");
  const git = (...args) => execFileSync("git", ["-c", "user.name=Fixture", "-c", "user.email=fixture@example.test", ...args], { cwd: root, stdio: "ignore" });
  git("init", "-q");
  // The user's own setting is no reason to read other names.
  git("config", "core.quotePath", "true");
  writeFile(path.join(root, "prijs-é.txt"), "one\n");
  assert.deepEqual(lib.statusPaths(root), ["prijs-é.txt"]);
  git("add", "-A");
  git("commit", "-qm", "one");
  assert.deepEqual(lib.gitLines(root, ["ls-tree", "-r", "--name-only", "HEAD"]), ["prijs-é.txt"]);
  assert.throws(() => lib.gitLines(root, ["ls-tree", "none"]), { message: /^git ls-tree none failed in / });
});

test("a failed git is named by its own first line, and by the signal that ended it where it printed none", () => {
  const root = tempdir("inferno-lib-signal-");
  assert.match(inPlainNode(root, 'lib.git(tree, ["rev-parse", "HEAD"])', { LC_ALL: "C" }).message, /^git rev-parse HEAD failed in \S+: fatal: .+$/);
  writeFile(path.join(root, "git"), `#!${process.execPath}\nprocess.kill(process.pid, "SIGTERM");\nsetTimeout(() => {}, 60000);\n`, { mode: 0o755 });
  const env = { PATH: `${root}${path.delimiter}${process.env.PATH}` };
  const seen = inPlainNode(root, 'lib.git(tree, ["ls-files"])', env);
  assert.equal(seen.message, `git ls-files failed in ${root}: SIGTERM`);
  assert.deepEqual(inPlainNode(root, 'lib.git(tree, ["ls-files"], { tolerate: true })', env), { value: null });
});

test("a glob that starts with a slash names the root file alone", () => {
  const named = (glob) => ["package.json", "site/package.json"].filter((file) => lib.matchesAny(file, [glob]));
  assert.deepEqual(named("package.json"), ["package.json", "site/package.json"]);
  assert.deepEqual(named("/package.json"), ["package.json"]);
  assert.equal(lib.matchesAny("src/a.ts", ["/src/**"]), true);
  assert.equal(lib.matchesAny("src/a.ts", ["/src/"]), true);
  assert.equal(lib.matchesAny("web/src/a.ts", ["/src/"]), false);
  // The root itself is every file, never a scope that binds none.
  assert.deepEqual(named("/"), ["package.json", "site/package.json"]);
});

test("a glob is compiled once, however many paths are asked of it", () => {
  const first = lib.globToRegExp("src/**/*.ts");
  for (const file of ["src/a.ts", "src/b/c.ts", "web/a.ts"]) lib.matchesAny(file, ["src/**/*.ts"]);
  assert.equal(lib.globToRegExp("src/**/*.ts"), first);
  assert.notEqual(lib.globToRegExp("/src/**/*.ts"), first);
  // Asked twice, it answers the same: a RegExp that kept its place would miss the second time.
  assert.deepEqual([first.test("src/a.ts"), first.test("src/a.ts"), first.test("web/a.ts")], [true, true, false]);
});
