# Handoff: a joint verify-item holds the proofs of the items that need no machine behind the queue of the few that do

Row 0fa. Read at the tip `fc6d91b7`, not tried. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts`.

## What is wrong

`verify-item --items` runs the checks in the order of the items (`checksOf`, `S/run-item-check.cjs`) and writes one proof for all of them after the last. A check the host sends to a machine opens a session, and that open waits in the machine's queue. So the items whose own checks run here, in seconds, wait for a queue that is none of theirs, and with them their reviews and their landing.

## Evidence

Delta, `a-scan-finds-what-ships-and-the-check-asks-the-right-question`, mail 50, 2026-12-26: one call over 13 items stood at place 11 of a machine's line for four small checks. The other nine have no check that goes to a machine. The session stopped it after 13 minutes and sent it as nine and four, which worked.

## How to fix

1. Where some of the named items have an own check that `verification.run` sends away and others have none, one call proves the others first and writes their proof, then proves the rest. Which is which, `commandOf` and the session's `match` say already (`runChecks` in `S/run-item-check.cjs`). Each proof names its own items as its unit, as two calls by hand do.
2. The first group's lines are printed before the open of the second starts, also under `--detach`, so the orchestrator can send its reviews.
3. The exit is the worst of the two. A red in the first group does not keep the second from running.
4. Not split: a call with `--since`, one item, and items that owe one real-app walk between them.

The test, in `run-item-check.test.cjs`, with a host whose `verification.run` notes each call: items a and b, a's check bare `git grep`, b's sent away through a wrapper that waits on a file. While b waits, the proof of a stands on disk and names a alone. At `fc6d91b7` it does not.

What must not change: which checks run, their verdicts, and the refusals over ownership, which each group answers for its own items.
