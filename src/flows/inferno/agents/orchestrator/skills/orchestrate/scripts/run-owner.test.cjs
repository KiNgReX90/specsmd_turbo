const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync, spawn } = require("node:child_process");

const { tempDir } = require("./test-temp.cjs");
const { writeFile } = require("./test-write.cjs");
const owner = require("./run-owner.cjs");

const LINUX = process.platform === "linux" && fs.existsSync("/proc/self/stat");

/** A throwaway repo on a branch, because the record is keyed by the tree's branch. */
function tree() {
  const dir = tempDir("inferno-owner-");
  const root = path.join(dir, "app");
  fs.mkdirSync(root);
  const git = (...args) => execFileSync("git", args, { cwd: root, stdio: ["ignore", "pipe", "pipe"] });
  git("init", "-q", "-b", "inferno-intent/x-20260910T000000Z");
  git("config", "user.email", "t@example.com");
  git("config", "user.name", "T");
  writeFile(path.join(root, "a.txt"), "a\n");
  git("add", "-A");
  git("commit", "-qm", "init");
  return { root, cache: path.join(dir, "cache") };
}

function withCache(fixture, body) {
  const before = process.env.XDG_CACHE_HOME;
  process.env.XDG_CACHE_HOME = fixture.cache;
  try {
    return body();
  } finally {
    if (before === undefined) delete process.env.XDG_CACHE_HOME;
    else process.env.XDG_CACHE_HOME = before;
  }
}

test("a process's start tick is read from /proc, and a pid nobody has is null", { skip: !LINUX }, () => {
  assert.equal(typeof owner.processStart(process.pid), "number");
  assert.equal(owner.processStart(2 ** 22 - 1), null);
});

test("the session is a claude or codex ancestor, or nothing at all, never a guess", { skip: !LINUX }, () => {
  const found = owner.sessionProcess();
  if (found === null) return;
  const program = path.basename(fs.readFileSync(`/proc/${found.pid}/cmdline`, "utf8").split("\0")[0]);
  assert.ok(["claude", "codex"].includes(program), `session ${found.pid} runs ${program}`);
  assert.equal(found.start, owner.processStart(found.pid));
});

test("a recorded owner is read back beside the branch's gate job, and is alive while its process is", { skip: !LINUX }, () => {
  const fixture = tree();
  withCache(fixture, () => {
    const session = { pid: process.pid, start: owner.processStart(process.pid) };
    const record = owner.recordOwner(fixture.root, "frontier", session);
    assert.equal(record.pid, process.pid);
    assert.ok(owner.ownerFile(fixture.root).endsWith("/inferno-intent/x-20260910T000000Z/owner.json"));
    assert.deepEqual(owner.readOwner(fixture.root), record);
    assert.equal(owner.ownerAlive(record), true);
    assert.equal(owner.ownership(fixture.root).kind, "session");
  });
});

test("an owner whose pid is gone, or whose pid was recycled, is not alive", { skip: !LINUX }, () => {
  assert.equal(owner.ownerAlive({ pid: 2 ** 22 - 1, start: 1 }), false);
  assert.equal(owner.ownerAlive({ pid: process.pid, start: owner.processStart(process.pid) + 1 }), false);
  assert.equal(owner.ownerAlive(null), false);
});

test("no session means no record, so a hand-run step never stamps a wrong owner", () => {
  const fixture = tree();
  withCache(fixture, () => {
    assert.equal(owner.recordOwner(fixture.root, "gate", null), null);
    assert.equal(owner.readOwner(fixture.root), null);
    assert.equal(owner.ownership(fixture.root), null);
  });
});

test("a run that ended gives up its own session's record alone, and the next step of that session stamps the tree again", { skip: !LINUX }, () => {
  const fixture = tree();
  withCache(fixture, () => {
    const session = { pid: process.pid, start: owner.processStart(process.pid) };
    const record = owner.recordOwner(fixture.root, "frontier", session);
    for (const [when, other] of [["another session", { pid: process.ppid, start: session.start }],
      ["a session whose pid was taken again", { ...session, start: session.start + 1 }], ["no session", null]]) {
      owner.endRun(fixture.root, other);
      assert.deepEqual(owner.readOwner(fixture.root), record, when);
    }
    owner.endRun(fixture.root, session);
    assert.equal(owner.ownership(fixture.root), null);
    owner.endRun(fixture.root, session);
    owner.recordOwner(fixture.root, "integrate", session);
    assert.equal(owner.ownership(fixture.root).step, "integrate");
  });
  const bare = tree();
  withCache(bare, () => {
    owner.endRun(bare.root, { pid: process.pid, start: owner.processStart(process.pid) });
    assert.equal(fs.existsSync(owner.ownerFile(bare.root)), false, "a tree nobody is on record for gets no record");
  });
});

test("the last work in a tree whose run ended is no sign of a live run, and work after that end is", { skip: !LINUX }, () => {
  const fixture = tree();
  withCache(fixture, () => {
    const session = { pid: process.pid, start: owner.processStart(process.pid) };
    owner.recordOwner(fixture.root, "frontier", session);
    assert.equal(owner.idleSinceEnd(fixture.root), 0, "its run is on");
    owner.endRun(fixture.root, session);
    assert.equal(owner.idleSinceEnd(fixture.root), null);
    const later = Date.now() + 10 * 60000;
    fs.utimesSync(path.join(fixture.root, "a.txt"), (later - 120000) / 1000, (later - 120000) / 1000);
    assert.equal(owner.idleSinceEnd(fixture.root, later), null, "a file git does not list as changed says nothing");
    writeFile(path.join(fixture.root, "a.txt"), "edited since, and longer\n");
    fs.utimesSync(path.join(fixture.root, "a.txt"), (later - 120000) / 1000, (later - 120000) / 1000);
    assert.equal(owner.idleSinceEnd(fixture.root, later), 2);
  });
});

test("a live gate job is ownership too, and a finished one is not", { skip: !LINUX }, async () => {
  const fixture = tree();
  const child = spawn(process.execPath, ["-e", "setTimeout(() => {}, 15000)", "run.cjs"], { stdio: "ignore" });
  await new Promise((resolve) => setTimeout(resolve, 200));
  try {
    withCache(fixture, () => {
      const jobFile = path.join(fixture.cache, "specsmd-inferno", "app", "inferno-intent/x-20260910T000000Z", "gate-job.json");
      fs.mkdirSync(path.dirname(jobFile), { recursive: true });
      writeFile(jobFile, JSON.stringify({ pid: child.pid, started: "2026-09-10T12:47:11Z" }));
      assert.equal(owner.gateJobAlive(fixture.root).pid, child.pid);
      assert.equal(owner.ownership(fixture.root).kind, "gate");
    });
  } finally {
    child.kill("SIGKILL");
  }
  await new Promise((resolve) => child.on("exit", resolve));
  withCache(fixture, () => {
    assert.equal(owner.gateJobAlive(fixture.root), null);
    assert.equal(owner.ownership(fixture.root), null);
  });
});

test("a gate job that ended owns no tree, whatever runner has its pid by now", { skip: !LINUX }, (t) => {
  const fixture = tree();
  const other = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)", "run.cjs"], { stdio: "ignore" });
  t.after(() => other.kill("SIGKILL"));
  withCache(fixture, () => {
    const folder = path.join(fixture.cache, "specsmd-inferno", "app", "inferno-intent/x-20260910T000000Z");
    const result = path.join(folder, "gate-job.result.json");
    fs.mkdirSync(folder, { recursive: true });
    writeFile(result, '{"ok":true}\n');
    const start = String(owner.processStart(other.pid));
    for (const [left, kind] of [[{ start }, "gate"], [{ start: "1" }, undefined], [{ result }, undefined]]) {
      writeFile(path.join(folder, "gate-job.json"), JSON.stringify({ pid: other.pid, ...left, started: "2026-09-10T12:47:11Z" }));
      assert.equal((owner.ownership(fixture.root) || {}).kind, kind, JSON.stringify(left));
    }
  });
});

// --- what a tree without an owner shows ------------------------------------

/** The fixture's tree with `files` committed, its tip commit three hours old, and an editor that stamps a file's age. */
function aged(files) {
  const { root } = tree();
  const then = `@${Math.floor(Date.now() / 1000) - 180 * 60} +0000`;
  const git = (...args) => execFileSync("git", args, {
    cwd: root, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, GIT_COMMITTER_DATE: then },
  });
  for (const file of files) writeFile(path.join(root, file), `${file}\n`);
  git("add", "-A");
  git("commit", "-qm", "files");
  const age = (file, minutes) => {
    const at = Date.now() / 1000 - minutes * 60;
    fs.utimesSync(path.join(root, file), at, at);
  };
  const edit = (file, minutes) => {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFile(path.join(root, file), "edited, and longer than it was\n");
    age(file, minutes);
  };
  return { root, git, age, edit };
}

test("idle minutes read the one unstaged edit, which git lists with a leading space", () => {
  const { root, edit } = aged(["b.txt"]);
  assert.equal(owner.idleMinutes(root), 180, "a clean tree reads its tip commit's age");
  edit("b.txt", 2);
  assert.equal(owner.idleMinutes(root), 2);
});

test("idle minutes read a staged edit of a file with a space in its name", () => {
  const { root, git, edit } = aged(["my notes.txt"]);
  edit("my notes.txt", 2);
  git("add", "-A");
  assert.equal(owner.idleMinutes(root), 2);
});

test("idle minutes read a new file inside a new untracked folder", () => {
  const { root, age, edit } = aged(["b.txt"]);
  edit("fresh/deep.txt", 2);
  age("fresh", 100);
  assert.equal(owner.idleMinutes(root), 2);
});

test("idle minutes pass over a rename's old name and read the change listed after it", () => {
  const { root, git, age, edit } = aged(["Re-notes.txt", "notes.txt", "z.txt"]);
  git("mv", "Re-notes.txt", "a-notes.txt");
  age("a-notes.txt", 100);
  // The old name opens with the letter of a rename, and without its first three characters it
  // is the name of a clean file, touched a minute ago.
  age("notes.txt", 1);
  edit("z.txt", 5);
  assert.equal(owner.idleMinutes(root), 5);
});

test("idle minutes are null in a folder that is no repository", () => {
  assert.equal(owner.idleMinutes(tempDir("inferno-owner-none-")), null);
});

test("a tree without an owner is busy with what it read, or recoverable with why", () => {
  const live = "process 7, 9 in the worktree";
  assert.deepEqual(owner.activity([7, 9], 500, 60), { busy: true, reason: live });
  assert.deepEqual(owner.activity([], 59, 60), { busy: true, reason: "last work 59 min ago, inside the 60 min recovery window" });
  assert.deepEqual(owner.activity([], 60, 60), { busy: false, reason: "no process in the worktree and idle for 60 min" });
  assert.deepEqual(owner.activity([], null, 60), { busy: false, reason: "no process running in the worktree" });
  assert.deepEqual(owner.activity(null, null, 60), { busy: true, reason: "neither a process nor the last work in the worktree can be read here" });
});

test("a process is inside the folder it stands in, not inside another one made at its path since", { skip: !LINUX }, (t) => {
  const copy = path.join(fs.realpathSync(tempDir("inferno-owner-cwd-")), "copy");
  const deep = path.join(copy, "src", "deep (deleted)");
  const make = () => fs.mkdirSync(deep, { recursive: true });
  const stand = (cwd) => {
    const child = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { cwd, stdio: "ignore" });
    t.after(() => child.kill("SIGKILL"));
    return child.pid;
  };
  const inside = (dir) => owner.processesIn(dir).sort((one, other) => one - other);
  make();
  const pids = [stand(copy), stand(path.join(copy, "src")), stand(deep)].sort((one, other) => one - other);
  assert.deepEqual(inside(copy), pids);
  fs.rmSync(path.join(copy, "src"), { recursive: true });
  assert.deepEqual(inside(copy), pids, "one whose own folder went still stands in what is left around it");
  fs.rmSync(copy, { recursive: true });
  assert.deepEqual(inside(copy), []);
  make();
  assert.deepEqual(inside(copy), []);
  const now = stand(deep);
  assert.deepEqual(inside(copy), [now]);
});

test("a process that ended while it was asked stands nowhere", { skip: !LINUX }, () => {
  const dir = fs.realpathSync(tempDir("inferno-owner-gone-"));
  assert.equal(owner.inside({ pid: process.pid, cwd: path.join(dir, "gone") }, dir), true);
  assert.equal(owner.inside({ pid: 2 ** 30, cwd: path.join(dir, "gone (deleted)") }, dir), false);
});

test("a job leaves out the call that started it and what stands above that, and no process that has such a number since", { skip: !LINUX }, (t) => {
  const child = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { stdio: "ignore" });
  t.after(() => child.kill("SIGKILL"));
  const name = "SPECSMD_INFERNO_ASKED_BY";
  t.after(() => delete process.env[name]);
  owner.handOn();
  assert.deepEqual(process.env[name].split(" ").map((one) => Number(one.split(":")[0])).slice(0, 2), [process.pid, process.ppid]);
  assert.equal(owner.isAsking([])(child.pid), false);
  process.env[name] = `${child.pid}:${owner.processStart(child.pid)}`;
  assert.equal(owner.isAsking([])(child.pid), true);
  process.env[name] = `${child.pid}:1`;
  assert.equal(owner.isAsking([])(child.pid), false);
});
