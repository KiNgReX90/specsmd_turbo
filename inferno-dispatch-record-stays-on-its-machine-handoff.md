# Handoff: a dispatch record is signed with its machine's own proof-key and stays in that machine's cache, and verify-item's fallback `--since` counts the item's grants and the base's fold as outside, so an item reviewed on one machine cannot be proven on another

Row 0bm. Met on the first host on 2026-11-24 on Delta, by a session that resumed an intent from the run branch Omega had paused, on the build installed there, `a8873ebb`. Corrected on 2026-12-25 against the tip `dc180384`, and every line number below is that tip's. Groups 1 to 11 landed after it. So the planner reads the named code at the tip first, rows 0dm, 0cq, 0cz and 0cv above all, and fits this text to it before an item is written.

**Build it as two items.** Item 1, `--since`, is small and can be built now: it needs `foldReader` (row 0cn) and the ledger rule of row 0cw, and both are built. Item 2, the carry, is medium. It comes after item 1. Rows 0cq and 0dm, which changed the format it reads and writes, are built.

`S/` below is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`.

## What is wrong

1. **The record and its key stay on the machine that dispatched.** `key` (`S/run-dispatch.cjs:32-47`) writes 32 random bytes to `<cache>/proof-key` once per machine, and `signature` (`:49-51`) signs each dispatch record with HMAC-SHA256 under that key. The records live in that machine's cache, under the hash of the tree's real path (`dispatchDirectory`, `S/run-snapshot.cjs:62-64`). The run branch carries the ledger, the specs and the review files to another machine. It carries no record, and no step moves one or signs one again.
2. **The refusal sends the session to `--since`.** A machine whose dispatch log names the item says "dispatch <id> for <item> was logged, but <tree> has no record of it: pass the --tree its dispatch-log used, or name a baseline with --since if the record left the cache" (`S/run-attribute.cjs:168-171`, `DISPATCH_PROOF`). A machine that never logged it says "no dispatch recorded for <item>: run dispatch-log before the builder starts and accept-dispatch on its result, or name a baseline with --since" (`S/run-dispatch.cjs:251-252`). The log is in the cache too, so a new machine gives the second.
3. **`--since` drops what the record answered for.** Under `--since`, verify-item skips attribution (`S/run-item-proof.cjs:384`), so `outside` is every path changed since the named baseline that the specs do not own (`sinceOutside`, `:345-349`, called at `:390`). Three kinds of path that attribution excuses are then outside:
   - the item's grants, also when a signed record in this tree holds them (`grantedPaths`, read at `S/run-attribute.cjs:74`);
   - every path a fold of the base brought in after the baseline (`foldReader`, `S/run-fold.cjs:210-237`, used at `S/run-attribute.cjs:101`);
   - every path a later commit of a sibling changed (`siblingCommits`, `S/run-sibling.cjs:81-105`), since `changedPaths` (`S/run-gate.cjs:64-68`) takes the whole of `<since>` to the tree.
4. **A mistyped `--since` passes.** `changedPaths` tolerates a ref git cannot read, so `verify-item a --since nosuch` exits 0 with nothing outside and a proof without a diff.

## Evidence

- **The FLOW line**, Delta outbox line 352, 2026-11-24, session `vuln-policy`, intent `the-vulnerability-policy-prints-each-commitment-on-its-own-answer`, verbatim: "a reviewed item resumed on another machine has no dispatch record (records are HMAC-signed with the machine's own proof-key, so Omega's cannot move), and verify-item --since is barred for an item that holds grants, so the item cannot be proven | evidence: verify-item vhp-third-party-components-are-checked-with-recorded-criteria exit 2 DISPATCH_PROOF, then --since 8234f6319 lists main's fold as outside | workaround: fresh dispatch-log a4bf4116 at HEAD b63861ed1, its 11 earlier grants re-granted (paths from 8234f6319..e3af2a041 outside the spec), accept-dispatch [], verify-item exit 0; the delta review over the fold follows".
- **The item's work.** From `8234f6319` (2026-11-21 12:41:21Z, the previous item's completion, its baseline) to `e3af2a041` (13:35:41Z, one commit, 34 files, 871 lines in and 327 out), built and reviewed on Omega, on the run branch `inferno-intent/the-vulnerability-policy-prints-each-commitment-on-its-own-answer-2026112...` on origin.
- **Known before, met now.** The first host's recipe of 2026-11-19 for moving a running intent from Delta to Alpha read this limit in the code and worked around it: an item built but not integrated could not move, since verify-item needs its record. This is the first session that met it.
- **A halted item, read and replayed on 2026-12-02.** For the first host's question whether a halted intent can resume on another machine, read at `a8873ebb` and replayed on Alpha between 11:51Z and 12:02Z with the flow's own fixture (`S/run-fixture.cjs`, intent `gamma`). A halted item's started record stays behind as well. Its fresh `dispatch-log` on the new machine finds no current record (`planned`, `S/run-dispatch.cjs:156-163`, lines here at the tip), so its `beforeSnapshot` (`:188`) holds the partial edits the move restored before it. `accept-dispatch` then refused a partial file the builder kept: `ERROR [DISPATCH_PROOF] accepted paths have no dispatch patch: src/g.ts` (`:238`). `verify-item` printed `ownership clean` over the item's edit outside its `editable`, `src/b.ts` (`S/run-attribute.cjs:103-107`). The dispatching tree, and a second machine whose `dispatch-log` ran before the restore, both printed `outside g-one ownership.editable: src/b.ts`. The halted item's grants stay behind too, since a new dispatch inherits only the grants of the current records it supersedes (`S/run-dispatch.cjs:162`).
- **Met again on one machine, 2026-12-08.** Delta, intent `settings-and-its-pop-ups-wear-signal-arc`: a fix whose six paths were granted on a fresh dispatch (`bae91a02`, 09:17:31Z to 09:18:55Z) was proven with `verify-item --since 998d8de52`, since row 0cw refused the plain call. The proof, finished at 09:25:38Z after a 396 s real-app prove, reads `passed: false` with exactly those six granted paths as `outside`. So the `--since` half of this row binds without any move, whenever another refusal leaves `--since` as the only way on.
- **A sibling's later commit, the same intent, 2026-12-08 about 11:27Z.** Its outbox #30, verbatim: "verify-item --since diffs since..HEAD whole, so an item whose fix is followed by another item's commit reads that commit as outside its ownership (press item at --since 2ecbfae1a: outside updates-installed-render.test.ts only)." The press item's fix is `4bed698ed`, and `3764ce06c` after it is the updates item's, one test file. To pass, the session proved the updates item `--since 1d5b113c2` and the press item and six spec-only items `--since HEAD`. Their proofs on Delta, written from 11:27:42Z to 11:28:00Z, read `passed: true`, and the press item's holds `diff.paths: []`: the proof on record binds none of its fix's 12 files (row 0cv's proof of nothing). Row 0cw is why `--since` was the only way on.

- **Run on 2026-12-25 at the tip, with the flow's own fixture** (`S/run-attribution-fixture.cjs`) in a scratch folder. Under `--since`, a grant on a signed record, a fold and a sibling's commit each read as outside with exit 2, and the mistyped ref passed. With the record gone, a fresh `dispatch-log`, the grant again and `accept-dispatch []`, the plain verify-item exits 0 on a proof whose `diff.paths` is empty. So the workaround of 2026-11-24 proves nothing of the item's diff by itself, and its delta review did.

## Item 1: `--since` keeps the grants, the fold and the siblings (small)

1. **One reader for the paths the specs do not own.** A new file, `S/run-since-outside.cjs`, since `S/run-item-proof.cjs` stands at 488 lines. `verified` calls it in place of `sinceOutside` at `:390` when `options.since` is given. The legacy path of `:385-388`, which has no `--since`, keeps `sinceOutside`. It resolves the ref first with `sinceCommit` (`S/run-since.cjs`), which refuses a ref that names no commit with `BAD_REF`. For each changed path outside the ledger that no spec of the items owns, the first that holds explains it:
   - **Granted.** A current dispatch of a reviewed item in this tree was granted it. Take `currentRecords`, keep those of the item's intent that cover the item, and drop each one `validateDispatch(tree, record, {}, false)` refuses, since `currentRecords` checks no signature. A started record counts as an accepted one does.
   - **Fold.** `foldReader(tree, base)(before, now, file)` says yes. `now` is `captureSnapshot(tree)`. `before` is the named commit written as a snapshot, `{ head_sha, files }`, with each path's `kind`, the sha256 of its blob and `executable`, a submodule by its commit, and a path the commit lacks left out.
   - **Sibling.** `siblingCommits(tree, { assignment: { intent, items }, acceptedSnapshot: before }, file, base)` returns commits, with `items` every item under review. It works on that object unchanged. It also explains a path that both a sibling and a clean fold changed. A batch over two intents asks for no sibling.
   - Anything else is outside, as today.
2. **A grant whose record is gone is signed again here.** `dispatch-log` for the item, `grant` for each path, `accept-dispatch []`, then `verify-item --since <the item's first baseline>`. No new flag. Once item 2 stands, this is the way on only when the old machine is gone.
3. **Every excused path is said.** verify-item prints `GRANTED <paths>`, one `SIBLING <short sha> of <items>: <paths>` per commit and `FOLD <n> paths of the base: <paths>`, each with at most ten paths, since `capLines` cuts the output at 30 lines. The payload and the proof hold them all under `explained: { granted, siblings, folded }`, and the header comment of `S/run-item-proof.cjs` names the field. `proofAtHead` returns it, and `lensDispatch` prints it in short on one line under `proof` (`S/run-review.cjs:181`), only when it holds something.
4. **Nothing changes in what the proof binds.** Its paths already hold every grant and claim on record (`dispatchClaims` at `S/run-item-proof.cjs:399`, `itemFiles` at `:319-324`). A folded path or a sibling's path enters the diff only where the item owns or claims it, as today.

**What still catches what `--since` now lets through.**

- A granted path stands in the proof's diff, so the item's own reviewer reads it. A record edited by hand grants nothing.
- A sibling's path counts only when every commit that changed it names siblings that own it, by spec or by grant, or is a clean fold, and nothing uncommitted lies on it. The sibling's own review reads that path, and a false trailer leaves the sibling's review owed, as with attribution today.
- A folded path counts only while the tree holds the fold's bytes. An edit on top of a fold is outside.

**What must not change.** verify-item without `--since`. The refusal of a sibling's uncommitted edit under `--since`, and of a commit without an `Item:` trailer. An untracked link stays outside (`S/run-attribution.test.cjs`, "--since reports an untracked symlink leaving the tree as outside instead of crashing").

**The red tests**, in a new `S/run-since-outside.test.cjs` with `S/run-attribution-fixture.cjs`. Items `a` and `b` own `a.cjs` and `b.cjs`, and `a` is granted `g.cjs` and lands. Every call is `verify-item a --since <the commit before a's dispatch>`:

- "a grant on a signed record is the item's own under --since": exit 0, `GRANTED g.cjs`, and `diff.paths` is `a.cjs` and `g.cjs`. Red on the tip.
- "a fold after the baseline is the base's": the base changes one file and adds one. Exit 0. Red on the tip.
- "a sibling's later commit is the sibling's": `b.cjs` committed with `Item: b`. Exit 0 and a `SIBLING` line. A second case has a clean fold change the same file after it. Both red on the tip.
- "a mistyped --since is refused": `BAD_REF`. Red on the tip.
- "a grant signed again here clears the path": the cache is removed, then point 2's calls. Exit 0, and `diff.paths` holds both files. Red on the tip.
- "what nothing explains stays outside", green on the tip for these paths and kept so: an edit on top of a folded path, `b.cjs` committed with no trailer, a path `b` does not own committed with `Item: b`, and a grant written into the record file by hand.
- In `S/run-review-proof.test.cjs`: the contract dispatch prints the short line for such a proof, and no line for a proof with nothing explained.

**Neighbours.** Row 0cz plans a case, "under --since a grant reads outside, so the prove walks and the review goes out on that proof". When 0cz is built first, this item turns that case: exit 0 and nothing outside. 0cz's stop may then cover `--since` too, and leaving it off is safe. Row 0cv's point 3 still refuses a settle on a proof whose diff misses the correction, so `--since HEAD` settles nothing.

## Item 2: the carry (medium)

What a record holds, field by field (`recordDispatch` `S/run-dispatch.cjs:181-189`, `acceptDispatch` `:239-244`, `captureSnapshot` `S/run-snapshot.cjs:128-137`):

| Field | On the new machine |
| --- | --- |
| `version`, `dispatchId`, `phase`, `previous`, `assignment` with its grants, `completion` | the same |
| `tree` | this tree's real path, which `validateSigned` compares (`S/run-dispatch.cjs:86-94`) |
| `signature` | signed again with this machine's key by `saveDispatch` |
| `beforeSnapshot` and `acceptedSnapshot`: `head_sha`, `seq` | the same, and the tree's `sequence` file is raised to the highest `seq` |
| their `files`, a sha256 per path of the bytes on disk | built again from git at `head_sha`, with the carried differences over it |
| their `digest`, the hash of `files` | computed again |
| their `hidden`, the paths this clone's `info/exclude` hides | the carried ones, with the paths hidden here added |

No field points at a blob or a patch. The file names in the dispatch folder are hashes of ids, so they stay the same. The folder's own name is the hash of the tree's path. `index.json`, `proof-key`, `sequence.lock` and the item proofs are the machine's own and never move: an item is proven again where it lands.

1. **`run.cjs carry <intent> --out <file> [--tree <dir>]`, on the machine that dispatched.** It takes every record of the intent in the tree's folder, superseded and started ones too, and refuses one `validateSigned` refuses, by its id. It writes one JSON file, mode 0600, and refuses a path inside the tree. The file holds the intent, the commit HEAD stands on, the lines of `dispatch/<intent>.log`, and the records without `tree` and `signature`. Each snapshot travels as `{ head_sha, seq, hidden, differs }`. `differs` holds only the paths whose entry is not what `head_sha` holds, as git stores the bytes or as a checkout writes them (the rule of `holds`, `S/run-fold.cjs:177-183`), with null for a path that was gone. It prints the file and its sha256: `digest <sha256>`.
2. **`run.cjs carry <intent> --in <file> --digest <sha256> [--tree <dir>]`, on the new machine.** It checks everything before it writes anything, and each refusal is `DISPATCH_PROOF` and names what failed:
   - the file's sha256 is the digest. The refusal does not print the file's own hash, since that would be pasted back;
   - the file is for this intent;
   - the commit the old tree stood on is in this tree's HEAD, else the run branch is to be pushed there and pulled here first;
   - every `head_sha` is a commit here, else the refusal names it, to be fetched from the old machine;
   - every record already in this tree's folder is in the file, and the file's copy has its accept and its grants. So a second run of the same import passes, and so does an intent that comes back to its first machine.
3. **Then it writes, under the tree's sequence lock** (`withSequenceLock`, to be exported from `S/run-snapshot.cjs`). First `sequence`, the higher of its own value and the highest carried `seq`, so the next snapshot here comes after every carried one. Then the records through `saveDispatch`, in rising order of `beforeSnapshot.seq`: `saveDispatch` writes each item's `current-` file too, so the last one written must be the newest attempt. Last the log: the union of both files' lines, sorted, since each starts with its ISO time.
4. **How `files` is built again.** A path that HEAD holds with the same mode and blob as `head_sha`, and that is clean in the tree, takes the entry `captureSnapshot` reads here. Every other path of `head_sha` takes the sha256 of its bytes as a checkout here writes them, in one `git cat-file --batch --filters` call. Then `differs` goes over it. One listing per commit is enough.
5. **`hidden`.** Add each path this clone's `info/exclude` hides now, except one that a carried `differs` names, and print how many with the first five. Without this, `newlyHidden` (`S/run-attribute.cjs:50-58`) refuses every carried item on a machine whose exclude file hides a file of its own. A line added there later is still caught.
6. **The way to it.** Both refusals of point 2 of "What is wrong" name the carry before `--since`. The second keeps its first words, "no dispatch recorded", since `recordFor` matches them (`S/run-attribute.cjs:165`). `worktree` (`S/run-intents.cjs`), when it opens a tree on a run branch that already existed and this machine holds no `dispatch/<intent>.log`, prints one line: carry the records in before the first `dispatch-log` here. A halted item meets no refusal, so that line is where its session hears it. No role text changes, since the word ceilings are full.
7. **Where the code goes.** A new `S/run-carry.cjs`, loaded in `COMMANDS` as `grant` is (`S/run.cjs:191`), with two lines in `USAGE` (`:51-143`). `--out`, `--in` and `--digest` take a value, so `FLAGS` stays as it is, and `carry` is no step of `OWNING` (`:198`), as `grant` is none. The reading of a tree's records belongs in `S/run-dispatch.cjs` beside `currentRecords`, and `validateSigned` is exported. The carry touches no record file itself. So row 0dm's stored snapshots stay behind those functions, and 0dm's writer must take a snapshot that already has its `seq`.

The session still moves uncommitted edits itself. The file holds their hashes, never their bytes, and they may come before or after the import.

**What the key protects and what stands in for it.** The key refuses a record file edited by hand, a stale copy and a record of another tree. It does not stop a builder who sets out to read it, as the file's own comment says. The old machine checks each record with its key before it leaves. The digest then binds every byte of the file to what that machine wrote, because the session takes it from the output of `--out` and not from the file. Git answers for every path that `head_sha` explains. The new machine's key takes over from there. No key leaves its machine, the digest is no secret, and nothing of it goes into git.

**What must not change.** A record copied by hand into another tree is still refused (`S/run-dispatch.test.cjs:141`), and so is one rewritten without the key (`:132`). An escape on the old machine is still outside on the new one. The import never overwrites an accept or a grant this tree holds and the file lacks.

**A known limit.** An uncommitted difference travels as the hash of its bytes on disk. Where the two machines check that path out in different bytes, LF on one and CRLF on the other, plain verify-item refuses with "accepted dispatch bytes changed at <file>". It asks for more and excuses nothing, and `verify-item --since` with the carried grants proves the item. Paths nobody changed are not affected.

**The red tests**, in a new `S/run-carry.test.cjs`, with a clone of the fixture's repository and a cache of its own as the second machine:

- "a reviewed item with a grant verifies on the second machine": `b` starts and edits, `a` starts on that uncommitted baseline, is granted `g.cjs`, and both land. After the carry both verify with exit 0 and the grant stands. The second clone's `info/exclude` hides a file of its own. The next `dispatch-log` there takes a higher `seq`, and the log holds the carried lines and the new one.
- "a clone that checks out CRLF takes the same carry": the import passes, no untouched path is outside, and `verify-item a --since` exits 0.
- "a carry altered on the way is refused": one byte changed, and the call without `--digest`. No file of the dispatch folder changes.
- "a tree that dispatched on its own first is refused by the dispatch's id", and the same import twice passes.
- "a tree without the run branch's head, or without a baseline's commit, is refused by that commit".
- "a halted item's escape is still its own": a started record and a partial edit on `a.cjs` and on `other.cjs`. After the carry, a fresh `dispatch-log` and `accept-dispatch ["a.cjs"]` pass, and verify-item names `other.cjs` outside.
- "an item taken back and corrected keeps the newest attempt current": two attempts carried, and verify-item reads the second.

## Decided

- **The import checks a digest, not the blobs.** Rejected: each tracked path's hash equals the blob at the baseline. An honest baseline holds a sibling's uncommitted edit, and a checkout may write other bytes than git stores.
- **The digest goes from session to session.** Rejected: a copied `proof-key`, or a secret made for the carry, since either is a secret that travels. Rejected: a digest inside the file, since whoever edits the file can write it again.
- **Snapshots travel as differences from their commit.** Rejected: the whole records. On the first host one record is 5.6 MB and one intent had 61 (row 0dm), and whole hashes read every file as changed on a machine that checks out other bytes.
- **A tree that already dispatched on its own refuses the carry.** Rejected: renumbering its records after the carried ones. The records do not prove which came first, and a wrong order gives one item's change to another. Item 1 is that tree's way on.
- **No `--granted <path>` on verify-item**, which this file asked for before. The review's paths and `proofAtHead` read grants from signed records alone (`dispatchClaims`, `S/run-review-span.cjs:65-79`), so a path stated by a flag would leave a later correction round unread. The signed grant of item 1's point 2 does the same work.
- **A hand-resolved fold conflict counts as the fold's**, as `foldReader` reads it today.

## What was run and what was only read

Run on 2026-12-25, on a scratch copy of the tip with both items as small prototypes:

- Item 1: the outcome of every red test above, except the review line and the `explained` field.
- Item 2: the outcome of every red test above, and an intent carried to a second machine, worked on there and carried back. The carry of two records was 2,210 bytes.

Only read: `explained` and the review line, the `worktree` line, the new refusal texts, the refusal of a file inside the tree, and how row 0dm's format meets the carry. The time an import takes on a tree of 15,000 paths was not measured. The flow's own suite was not run on either item. The tests that call `verify-item --since` were read, and none was found that turns red.

## Until it is built

Before a paused machine's intent moves, its session integrates every reviewed item there when the machine still runs. An item that moved reviewed and unintegrated gets a fresh `dispatch-log` at HEAD, every earlier grant granted again (the paths of the item's commits outside its spec), `accept-dispatch []`, then `verify-item`, and a delta review over any fold since its baseline. That proof has an empty diff, so it carries no evidence of the item's work: the review on record and the delta review do. A halted item moves with a clean tree: its `dispatch-log` runs on the new machine before its partial edits are restored, and its grants are granted again after it.
