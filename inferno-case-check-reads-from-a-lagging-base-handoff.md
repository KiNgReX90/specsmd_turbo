# Handoff: integrate and the gate measure the branch from the local base, so while that lags its origin another landing's `Cases:` line answers for the branch, and only the push refuses it

Row 0dh. Met on the first host on 2026-12-14 at the ship of `the-inventory-wears-signal-arc`, and measured there twice, apart. Reproduced at `915c1677`, whose code this branch holds.

`S/` below is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`.

## What is wrong

1. **The range starts at the local base.** `mergeBase` (`S/run-gate.cjs:67-69`) asks git for the merge base of HEAD and the local base branch. `foldBase` (`:80-107`) has just fetched origin and folded both `<base>` and `origin/<base>` into the branch. When the local base lags, the branch holds origin's newer commits and the merge base stays behind them. `mergeBase..HEAD` then holds every landing since.
2. **An answer in that range counts, whoever gave it.** The case check reads the `Cases:` lines of every commit in the range (`S/run-cases.cjs:233`). A landing already on origin's base that read a case for its own change answers it for this branch. `casesRefusal` (`S/run-gate.cjs:154`) and integrate (`S/run-integrate.cjs:274`) both ask over that range, so both pass.
3. **The push is the first to see it.** It sends `origin/<base>..HEAD`. A host that asks the same check there refuses, after the gate is green.
4. **The other readers of `mergeBase` do too much.** With a lagging base the lanes' changed paths (`S/run-gate.cjs:260`, `:287`, `:402`), integrate's scoped commands (`S/run-integrate.cjs:236`), the first intent review (`S/run-intent-review.cjs:238`) and both scans (`S/run-scan.cjs:125`, `S/run-scan-item.cjs:89`) read landed work as the branch's.

## Evidence

- The gate of 2026-12-14 on Alpha (`gate-20261214T101152Z`) was green at 10:33Z on `46a675287`. That clone's local main stood at `a72731a66`, the merge of 2026-12-09, until ship fast-forwarded it at 10:34:47Z. The branch already held origin's `8236cc762`.
- The push at 10:35Z was refused over `8236cc762..38c85d03d`, with TC-158, TC-265, TC-274 and TC-289 unanswered. The intent had changed the test block of each in `integration/smallest-window.test.mjs`.
- Replayed on the host's own commits, with its config. This is the failing case:

  | Range | `run.cjs cases` |
  | --- | --- |
  | `a72731a66..46a675287`, what the gate read | exit 0 |
  | `8236cc762..46a675287`, what the push sends | exit 2, the four cases |

- In the wider range `373da0b89` names TC-265, TC-274 and TC-289 on its `Cases:` line, and five commits name TC-158, `8c918884a` the newest. All six were on origin's main, and none is the intent's.
- Cost: about 6 minutes, from the refusal to the push that went through at 10:41Z with the answers (`bcc49f058`). The gate did not run again. The larger cost is that a green gate stands over cases nobody read.

## How to fix

1. `mergeBase` measures from the newest base the tree knows. `baseRefs` (`S/run-intent-fold.cjs:23`) already answers that for the intent's own files: of the local base and `origin/<base>` the one that holds the other, both when they diverged, and the local one without an origin. When they diverged it takes `origin/<base>`, since the push sends from there.
   One more reader takes the merge base from the local branch by itself: `forkPoint` (`S/run-review.cjs:75-80`), whose range then starts too early. It takes the last of `baseRefs` too. The try below did not hold it.

   **`readsBase` stays as it is** (`S/run-proofs.cjs:139-142`). It keys the proof of a `base_scoped` command by the merge base that command reads, and the command is the host's: a ratchet run with `--base main` reads the local `main`. A key taken from `origin/<base>` would file its green under a base it never compared with.
2. Every caller in point 4 above reads it through the same function and needs no change of its own.

## Does any check run on less

For the cases, more: an answer another landing gave no longer counts. For the scoped commands and the lanes, less in one state only. While the local base lags, they run today for files other landings changed, and after this they run for the branch's own files alone. That is what they do whenever the local base is level. Those files were proven by the gate of the landing that brought them, and this branch's gate still runs every finalize command on the folded tree.

## Neighbours

Row 0ar needs the same answer where no local base exists at all, which `baseRefs` gives already. One function owns it for both rows, so this row is built first and row 0ar's `baseRef` is this one. Row 0dk changes the callers of `readsBase` and not its base.

Tried in a scratch worktree, not committed here: `mergeBase` that takes the last of `baseRefs(tree, base)` turns the test below green. The 46 test files of the case check, the gate, integrate, the folds, the lanes, the scans, the intent review and ship stay green with it. `run-gate.cjs` then needs `baseRefs` exported, two changed lines and one new one in all.

The test, in `S/run-gate-cases.test.cjs`. Today its first step refuses, and integrate and the gate both exit 0:

```js
test("while the local base lags its origin, another landing's Cases line answers nothing for the branch", (t) => {
  const f = fixture(t, `${config({ smoke: "0" })}${CASES}`);
  const block = (want) => `test("TC-1 the card page shows the balance", () => {\n  shows("${want}");\n});\n`;
  git(f.tree, "checkout", "-q", "main");
  write(f.tree, "integration/TEST-CASES.md", "### TC-1 The gift card balance\nThe card page shows 25.\n");
  write(f.tree, "integration/card.test.mjs", block("25"));
  commit(f.tree, "the case and its test");
  const lagging = git(f.tree, "rev-parse", "HEAD");
  // Another landing reaches origin's main. It read TC-1 for its own change and says so.
  write(f.tree, "src/other.txt", "other\n");
  git(f.tree, "add", "-A");
  git(f.tree, "commit", "-q", "-m", "another landing", "-m", "Cases: TC-1");
  git(f.tree, "update-ref", "refs/remotes/origin/main", "HEAD");
  git(f.tree, "reset", "-q", "--hard", lagging);
  // The branch holds origin's main, changes the case's test and answers nothing.
  git(f.tree, "checkout", "-q", BRANCH);
  git(f.tree, "merge", "-q", "--no-edit", "origin/main");
  write(f.tree, "integration/card.test.mjs", block("30"));
  commit(f.tree, "balance");

  for (const step of [["cases", "--range", "origin/main..HEAD"], ["integrate"], ["gate"]]) {
    const asked = run(f, ...step);
    assert.equal(asked.code, 2, `${step[0]}: ${asked.out}${asked.err}`);
    assert.match(asked.out, /^unanswered TC-1 /m, step[0]);
  }
});
```

With the local base level with origin the same three steps refuse today, so only the lag hides the case.

## Which part is the flow and which the host

The flow's. The host's push hook asks the right range and has no defect.

## Until it is built

Before each integrate and each gate a session fetches origin, fast-forwards the local base to `origin/<base>`, and reads `run.cjs cases --range origin/<base>..HEAD`, which must exit 0.
