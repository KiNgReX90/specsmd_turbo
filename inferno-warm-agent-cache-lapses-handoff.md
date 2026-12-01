# Handoff: a finished builder or contract reviewer that is resumed more than an hour later writes its whole context to the cache again, since nothing the orchestrator does while the review, the prove or the gate runs keeps it warm

Row 0ch. Named by the first host's harness decisions of 2026-12-01 (their section "Cache"), checked again on 2026-12-01 on the host's call data, on the build installed there, `a8873ebb`. The tip holds the same `src/`.

Host paths are under `/home/ruben/.local/share/skoft-agents/Skoft_CRA/` on Alpha. Prices are list prices for Opus 5.5: a cache read 0.20 USD a million tokens, a one-hour cache write 8 USD.

## What is wrong

1. **The flow pays for a warm resume and lets it lapse.** Every finding and every red goes back to the same warm builder (`src/flows/inferno/agents/orchestrator/agent.md:70`, `:76`). The builders and the contract reviewer ask for the one-hour cache because "their warm resumes come after gaps longer than five minutes" (`7b7e1219`, pinned in `src/__tests__/unit/installer/role-pins.test.ts:48-49`).
2. **An hour is shorter than what stands between.** Between a builder's hand-back and its correction run two cold reviews, integrate's checks, the record with its mutants and, on a journey item, the real-app prove, each on machines the item shares with others. When they take more than an hour, the resume writes the whole context at 8 USD a million tokens in place of a read at 0.20.
3. **The orchestrator is awake in that time and does nothing for it.** It wakes at every `--wait` that exits 4. No text tells it to touch an agent it will need again.

## Evidence

- **The misses, recounted.** Over the host's calls from 2026-11-26T00:15Z to 2026-12-01T17:01Z (48,066 calls, 4,103.5 USD), with compactions and the host's weekly stop (2026-11-27 20:51Z to 2026-11-30 08:00Z) left out, 47 calls of builders, escalate builders and both reviewers came more than an hour after the same agent's last call and found no cache:

| Gap | Misses | Written | Saved if warm | Cost of a ping every 55 min |
| --- | --- | --- | --- | --- |
| 60 to 120 min | 29: builder 16, escalate 3, reviewer 4, quality 6 | 40.2 USD | 38.7 USD | 2.2 USD |
| 120 to 240 min | 13: builder 7, reviewer 3, quality 3 | 13.5 USD | 13.0 USD | 2.2 USD |
| over 240 min | 5: builder 5 | 6.4 USD | 6.2 USD | 4.6 USD |
| all, summed before rounding | 47 | 60.0 USD | 57.7 USD | 9.1 USD |

- So 48.7 USD net, 1.2% of the spend. Three quarters of it (36.5 USD) is the first row, where one ping at 55 minutes is enough. The host's report counts up to 2.7% (83 misses, 86.4 USD net of 3,150 USD), a ceiling over transcripts with no measured wait (`tech-lead/harness-spar/data/cache-misses.md`, section 5, item 2).
- **A read renews the hour.** The report took that as inferred. In the same data, 12 times an agent with the one-hour cache made two calls in a row after gaps of 20 to 60 minutes each, over an hour together, and the third call read the prefix of the first every time, 12 of 12 (ten orchestrators, one builder, one contract reviewer). So a ping, which reads the context, keeps it for another hour.
- **A resume is likely.** 37 of 40 first reviews on the host sent the item back (`tech-lead/harness-spar/decisions.md`, change 12). A ping costs about 0.06 USD, a read of about 150k tokens by the agent and one by the orchestrator. A rewrite costs about 1.2 USD. So a ping pays when one resume in twenty follows.
- **Those gaps were measured while the waits themselves idled.** In the same days the orchestrators' own waits ran 47.7 h past the hand-back they waited for (row 0bo, "The orchestrator's wait for a subagent"), and each of those hours lengthened the gap of every other agent. The host has its polling waiter since 2026-12-01.
- Not known: how cache reads and one-hour writes count against a subscription's weekly limit.

## How to fix

**Measure first.** One week after the host's waiter is in every session, count the misses above again with the same rules. Under 1% of spend, strike this row.

1. **One sentence for the orchestrator**, in `agent.md` beside the waiter of row 0bo: "When a wait exits 4 and a builder's item is still in review, record, prove or integrate, send that builder one line before you wait again: `nothing to do yet, {step} of {item} still runs; answer ok and stop`. The same for a contract reviewer until its file is recorded. At most two to one agent before its next work." 60 words, with 249 left under the file's ceiling before row 0bo takes its 35. The waiter of row 0bo exits 4 at 55 minutes at the latest, so the line falls inside the hour.
2. **What it never does.** It goes to no quality reviewer (row 0ci gives that role five minutes), to no builder whose item has landed, and to no reviewer for a later round. The delta review stays a fresh, cold reviewer (`agent.md:75`). Resuming the first one for it saves more tokens and is refused as a proof change, by the host and here. A ping carries no work and no grant, so it needs no `dispatch-log`.
3. **The test.** In `src/__tests__/unit/inferno/inferno-flow.test.ts`: the orchestrator text holds the sentence, and the sentence names neither the quality reviewer nor a delta review.

No proof moves: a ping adds one turn and takes no review, gate or test away.

## Which part is the flow and which the host

The sentence is the flow's. The host's part is its waiter and its launcher's cache variable, both outside this row.

## Until it is built

None. The host's waiter takes the idle hours out of the gaps meanwhile.
