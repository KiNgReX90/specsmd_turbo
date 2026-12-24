# Handoff: the runner's git helper reads git's output with Node's 1 MiB default buffer, so once a tree lists more than about 1 MiB of tracked paths no intent can open its tree, integrate or gate

Row 0cb. Checked again on 2026-12-24 at the tip `1eb4a145`: the lines below hold, and the first host's `main` has passed the cap since. Its `git ls-files` reads 1,215,225 bytes, so every one of its sessions now depends on the preload at the end of this file.

## What is wrong

`git()` in `run-lib.cjs:34-44` calls `spawnSync('git', args, { cwd, encoding: 'utf8' })` with no `maxBuffer` (`:35`). Node's default cap for `spawnSync` is 1 MiB (1,048,576 bytes). Past it Node sets `result.error` to ENOBUFS and sends git SIGTERM, so `result.status` is `null`. The helper reads only `status` (`:36`). It throws `RunError` `GIT` with the first line of git's stderr, which is empty. `run.cjs` then prints `ERROR [GIT] git ... failed in <tree>: ` with nothing after the colon and exits 2, the exit a refusal also uses. Under `tolerate: true` (`:37`) the same failure returns `null`, which a caller reads as no output: an empty list from `gitLines`, an absent file from a `show HEAD:<file>` caller.

Three calls read a whole-tree listing through it, and each grows with every tracked file:

- `run-cases.cjs:230`, `ls-tree -r --name-only <to>`. It runs on every check once the host sets `cases:`. `cases.refusal` runs it at every `integrate` (`run-integrate.cjs:274`) and every `gate` (`run-gate.cjs:154`), and `run.cjs cases` runs it directly.
- `run-cases.cjs:170`, the same listing, when a changed source line of the range declares a key.
- `run-worktrees.cjs:82`, `ls-files`, in `bootstrapInput`. `bootstrap` calls it for every phase (`:119`), and `run.cjs worktree` runs `bootstrap` at every open and resume (`run-intents.cjs:320`) when the host lists `worktree.bootstrap`.

So once a tree's listing passes the cap by about 4 KiB, no intent on that host can open or resume its tree, integrate an item or gate. The scripts beside it that read big output pass their own cap (`run-item-proof.cjs:119`, `run-fold.cjs:111`, `run-proofs.cjs:15`, `run-dirt.cjs:28`, 32 to 256 MiB). Only the shared helper has none.

The tip of `inferno-improvement` holds `run-lib.cjs`, `run-cases.cjs`, `run-worktrees.cjs`, `run-integrate.cjs`, `run-gate.cjs` and `run-intents.cjs` byte for byte as the build at `a8873ebb` installed them on the first host.

## Evidence

Measured on Alpha (Node v24.14.1, git 2.43.0) on 2026-12-01 from 09:30Z to 09:36Z, against the first host's installed scripts of the build at `a8873ebb`.

- The first host's main at `f499dcaa4` tracks 15,037 files. `git ls-tree -r --name-only HEAD | wc -c` reads 1,048,176 bytes, 400 under the cap, and `git ls-files | wc -c` reads the same. The host's intent branches last committed on 2026-11-21 list 1,001,224 to 1,005,978 bytes, so main grew about 4 to 5 KB a day over the ten days since.
- The probe: a `git clone --shared` of that main, and commits on top of `f499dcaa4` that add N empty files under `probe/`, 65 bytes a path. Each line is ten calls of the installed `lib.gitLines(tree, ['ls-tree', '-r', '--name-only', <commit>])`:

| Listing in bytes | Over the cap | Ten calls of `gitLines` |
| --- | --- | --- |
| 1,048,566 | 10 under | 10 return |
| 1,049,487 | 911 | 10 return, though `spawnSync` reports ENOBUFS: git exited 0 before Node's kill, and all 1,049,487 bytes were read |
| 1,050,807 | 2,231 | 10 return |
| 1,052,127 | 3,551 | 10 return |
| 1,052,787 | 4,211 | 9 throw |
| 1,054,768 | 6,192 | 8 throw |
| 1,056,778 | 8,202 | 10 throw |
| 1,064,818 | 16,242 | 10 throw; `spawnSync` reads status `null`, signal SIGTERM, ENOBUFS, 1,052,672 bytes read |
| 2,417,070 | 1,368,494 | 10 throw |

- End to end, `node run.cjs cases --range f499dcaa4..<commit> --tree <clone>` with the host's `.specs-inferno/config.yaml`:
  - Listing 1,115,069 bytes (1,000 files added): exit 2 and `ERROR [GIT] git ls-tree -r --name-only aa7f3b4f26dbf619d883d7e4241f955730c6650b failed in <clone>: ` with nothing after the colon.
  - Listing 2,417,070 bytes (20,000 files added): the same.
  - Both again with `NODE_OPTIONS="--require <the preload under Until it is built>"`: exit 0, `{"ok":true, ..., "refused":false}`.
  - Listings of 1,048,566 and 1,048,631 bytes: exit 0 without the preload.
- The host's own scripts met the same cap that day. An intent that added files turned the host's `test:docs` and `test:definitions` red with `spawnSync git ENOBUFS`; they call `execFileSync`, which throws on the error whatever the status. The host's fix, `c553d6f21` on its branch `direct/git-list-buffer`, caps its own listing at 64 MiB and reaches no flow script.

## How to fix

1. `git()` (`run-lib.cjs:34-44`) passes `maxBuffer` from one named constant of 256 MiB, the cap `run-item-proof.cjs:119` and `run-fold.cjs:111` already use. It takes `options.maxBuffer` over the constant, for the test below.
2. It reads `result.error` before `status`. An ENOBUFS throws whatever `options.tolerate` says, since a read that passed the cap is never git's answer, even when git exited 0. The message names the code: `git ls-tree -r --name-only <sha> failed in <tree>: ENOBUFS`. `tolerate` keeps covering git's own non-zero exit, and other spawn errors keep today's handling.
3. A non-zero status with empty stderr names `result.signal` in the message, so a killed git says SIGTERM instead of nothing.
4. The tests, in `run-lib.test.cjs`:
   - A temp repo whose HEAD lists more than 1 MiB plus 64 KiB of paths: 20,000 entries of one empty blob through `git update-index --add --index-info`, then `write-tree` and `commit-tree`, with no work tree (well under a second on Alpha). `gitLines(tree, ['ls-tree', '-r', '--name-only', 'HEAD'])` returns all 20,000 paths, and `gitLines` of `ls-files` after `read-tree HEAD` returns as many. This case fails today, and with `tolerate: true` the list comes back empty (both run on Alpha, 2026-12-24). It pins `run-cases.cjs:170`, `:230` and `run-worktrees.cjs:82` through the helper they share.
   - In a small repo, `git(tree, ['ls-tree', '-r', '--name-only', 'HEAD'], { maxBuffer: 64, tolerate: true })` throws a `RunError` whose message names ENOBUFS. Today the helper drops the option and returns the listing.
   - **Both run in a child node whose `NODE_OPTIONS` is empty.** On a machine that loads the preload below, the first case passes on today's code, since the preload lifts the cap: 20,000 paths with it, a throw without it.
5. Nothing else changes. The three readers of `git status` with the default cap (`run-lib.cjs:76`, `run-mutant-runs.cjs:41`, `run-mutate-seal.cjs:85`) grow with the uncommitted files and not with the tree, and they throw when git fails.

## Until it is built

The first host's workaround is this preload, loaded into every node a session starts with `NODE_OPTIONS="--require <path>"`. It gives each `spawnSync` call that names no `maxBuffer` a 256 MiB cap and keeps an explicit one. `execFileSync` and `execSync` reach Node's internal `spawnSync`, not the patched export, so the preload changes the flow's helper and other direct `spawnSync` callers only.

```js
'use strict';
const childProcess = require('child_process');
const CAP = 256 * 1024 * 1024;
const original = childProcess.spawnSync;
const capped = (options) => (options && options.maxBuffer !== undefined ? options : { ...options, maxBuffer: CAP });
childProcess.spawnSync = function spawnSync(command, args, options) {
  return Array.isArray(args) ? original.call(this, command, args, capped(options)) : original.call(this, command, capped(args));
};
```

A session that meets `ERROR [GIT] git ls-tree -r --name-only <sha> failed in <tree>:` or `git ls-files failed in <tree>:` with nothing after the colon runs the same call again with that variable set. No session edits an installed `.specsmd/` file. The install of the version that holds this row lifts the preload.
