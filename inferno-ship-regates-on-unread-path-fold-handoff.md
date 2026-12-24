# Handoff: a commit to a path no check is meant to read still moves the proof of every unscoped finalize command, so ship's fold of such a commit on the base owes a whole gate again

Row 0bf. Met on the first host on 2026-11-21 by the Delta session of `the-product-page-wears-chapter-arcs` (outbox line 285), on the build at `a8873ebb`, and named again by the host's process review of 2026-11-26 (below); the tip `e360b9a1` holds the same code.

**Proof change, marked on 2026-12-02.** Points 1 and 2 of the fix make a scan walk less, so a Fable oracle judges them before anyone builds them. Point 3 is the form that takes nothing from a check and needs no judge: build that one. Checked on 2026-12-24 at the tip `1eb4a145`: **points 1 and 2 are not part of the row to build**. They stay below as what was weighed.

`S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`.

## What is wrong

1. **Ship re-checks the folded tree.** It folds the base (`S/run-ship.cjs:98-111`), then requires `green` (`:113-117`), which fails when any finalize command has no proof for the tree now (`S/run-gate.cjs`, `green`: `missing`).
2. **An unscoped command reads every path.** A command with no `finalize_scopes` entry hashes the whole tree but the ledger (`scopeHash` with no scope, `S/run-proofs.cjs:27-60`; the ledger is left out by `lib.inLedger`). So a commit on the base that touches only a knowledge folder moves its proof, and ship exits 3.
3. **A host cannot say "no check reads this".** Scopes are allow-lists with no negation (`lib.matchesAny`, `S/run-lib.cjs:312-314`). So an unscoped command that must read nearly everything, such as a secret scan, cannot leave out one folder without listing every other one. A new top-level folder would then escape it.

## Evidence

- The session's WASTE line, verbatim: "WASTE grok commit landing on a closed main | lost: about 0.5 h of Delta gate | fix: grok/wiki pushes take main.lock too, or ship accepts a fold that touches only grok/ and wiki/".
- The host lets its knowledge-base sessions push `grok/` and `wiki/` to `main` past the ship lock on purpose (their commits reach `main` in the same turn, the host's `CLAUDE.md`), so the first half of the session's fix is not open to it.
- The host's finalize commands, read on Alpha 2026-11-21 with the installed `readConfig`: eight carry a scope and none of those scopes, nor the smoke or Windows lane's, names `grok/` or `wiki/`. Three are unscoped: `npm install`, `npm run check:secrets` and `npm run verify:site`. Those three are what the fold moved.

### Named again on the first host, 2026-11-24 to 2026-11-26

- The host's process review of 2026-11-26 (a Fable oracle at effort max, read only, with the host's main at `187e4d124`), verbatim: "a commit no check reads moves every unscoped proof, which is why even a wiki commit costs a gated intent a fold and a new gate" (`/home/ruben/.local/share/skoft-agents/Skoft_CRA/tech-lead/oracle/oracle-process-review-20261126.md`, line 24). It ranks this row fourth by hours on the host.
- The host's main took 27 first-parent commits from 2026-11-24T00:00Z to 2026-11-26T04:00Z. Three touched only `grok/` or `wiki/`: `42ad2e760` (2026-11-24T12:14:39Z), `9a89150e6` (2026-11-25T10:28:25Z) and `187e4d124` (2026-11-25T16:49:48Z). Measured on Alpha on 2026-11-26 with `git log --first-parent` and `git diff-tree` over the host's `origin/main`.
- On 2026-11-25 the host held such a commit back to spare a gated intent the fold. Its lead's log reads at 00:17:30Z "Migration grok flush waits: licence-slot holds main (gate since 23:22Z)", at 03:35:48Z "flush in licence-slot's landing window, not before (a grok commit would fold its gate)", and at 10:28:44Z "grok flush 9a89150e6 pushed". So the decisions it held, four of them by 03:35:48Z, reached the knowledge base the host's bots read from main up to about 10 h late.
- What such a fold moves today: on main `187e4d124` eleven of the twelve finalize commands carry a scope, and none of those scopes reaches `grok/` or `wiki/` (checked on Alpha on 2026-11-26 with the installed `lib.matchesAny` against `grok/besluiten.md`, `wiki/log.md` and `wiki/claims.md`). Only `npm run check:secrets` is unscoped, so a fold of only those folders re-owes that one command and the gate round around it.

## How to fix

1. **Not to build: a host key for paths no check reads.** `verification.unchecked` (a list of globs, default empty): `scopeHash` leaves those paths out for every command, scoped or not, as it leaves out the ledger. So does a lane's proof. A commit that touches only them moves no proof, and ship's `green` after such a fold passes with no gate.
2. **Not to build, it guards point 1: the key is never a hiding place for code.** `plan-lint` and `verify-item` refuse an item that owns a path under it, and `gate` prints `unchecked: <globs>` once per run, so a reader sees what no check read.

3. **Build this one, the form that moves no proof (added 2026-12-02): ship runs what the fold moved.** Under points 1 and 2 a fold that moved only `unchecked` paths would ship without the secret scan ever having read those paths in this tree. The host's rule since 2026-12-01 is that speed never costs proof: no accepted change makes a check, gate, lane, mutant, review or scan walk, assert or compare less (`/home/ruben/.local/share/skoft-agents/Skoft_CRA/tech-lead/harness-spar/decisions.md`, "Rule for every change"). So `unchecked` names the paths whose fold ship may answer itself, and no hash leaves them out. When `green` after ship's fold (`S/run-ship.cjs:113-117`) misses a proof, and every path the fold brought in lies under `unchecked`, ship runs each finalize command without a proof in the tree through `runCommand`, as the gate does, in its own slot and before the merge. A green one mints its proof as in the gate, and ship goes on. A red or a refused one ends ship with exit 3 and merges nothing. A fold that leaves anything else owed, a lane or a review, ends with exit 3 as today and runs nothing. On the host that is `npm run check:secrets` alone, 83 s (its `.specs-inferno/config.yaml:664-665`), in place of a gate round. Every command reads what it reads today, so the key can hide nothing and needs none of point 2's guards.

What point 3 leaves to the builder, settled here:

- **What the fold brought in** is `git diff --name-only --no-renames <HEAD before the fold> HEAD` in the intent tree, so a move out of `unchecked` names both its paths. When the fold brought in nothing, because an earlier ship call already folded, ship ends with exit 3 as today. That is also the way on after a red here: the rerun is a gate's.
- **A red writes the verdict** the gate writes (`settle`, `S/run-gate-rerun.cjs:143-164`), so the gate that follows asks for the rerun's cause.
- **The commands run after `green` said what is owed.** `owed` must be empty and `missing` alone filled (`S/run-gate.cjs:399-411`). An intent review the fold made owed is an exit 3. A host sets `review.outside` when a fold of those paths must not reach its review.
- **`green` is read again** after the commands, and ship goes on only on its exit 0.
- **The key joins `inheritGates`** in `S/run-config-gates.cjs`, so a `--config` file of a machine inherits it. It is described in `src/flows/inferno/agents/orchestrator/config.example.yaml`, `commands/inferno-config.md` and `codex/skills/specsmd-inferno-config/references/procedure.md`. The name `unchecked` belongs to point 1. Call it `verification.ship_runs`, since these paths are checked.
- **Row 0dk comes first**, because ship then mints a proof on its own.

No check runs on less under point 3. The same commands run on the same tree, at the ship in place of the gate.

Tests of point 3, beside `S/run-ship.test.cjs`: with `ship_runs: [kb/**]` and an unscoped finalize command, ship after folding a commit under `kb/` runs that command once in the tree, mints its proof and merges. The same with a red command exits 3 and the base stands where it was. A fold that also brought in `src/x` exits 3 as today and runs nothing. A scoped command whose proof still holds does not run.

Tests of points 1 and 2, not to build, beside `S/run-proofs.test.cjs` and `S/run-ship.test.cjs`:

- With `unchecked: [kb/**]`, a commit under `kb/` keeps the proof of an unscoped command and of a scoped one, and ship after folding it exits 0.
- A commit outside it still moves the unscoped command's proof, and ship exits 3 as today.
- An item that owns `kb/x.md` is refused by `plan-lint`.

## Which part is the flow and which the host

The key is the flow's, and its globs are the host's. The host's own part landed as `a5b86850b` on its main on 2026-11-23: `npm install` and `npm run verify:site` carry the scopes of what they read. So a `grok/` or `wiki/` fold now moves only `npm run check:secrets`, which should keep reading every path: the host gives it no scope on purpose, since it scans the whole tracked tree (`.specs-inferno/config.yaml:539-540`). Under point 1 the host's pre-commit hook would be the only scan a commit to those two folders meets, and a knowledge-base push reaches the host's main with no landing check. That is what the oracle weighs.

## Until it is built

On the host: a ship refused with exit 3 after folding a `main` that moved only by `grok/` or `wiki/` commits owes a gate of only the unscoped commands, and it gates once more as `run.cjs ship` says.
