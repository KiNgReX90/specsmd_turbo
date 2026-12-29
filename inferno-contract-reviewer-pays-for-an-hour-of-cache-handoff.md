# Handoff: the contract reviewer pays for an hour of cache that it hardly ever uses

Row 0gh, read at this branch's `98af25c0`. The change is one setting in one role. No text a reviewer reads changes.

## What is wrong

`src/flows/inferno/commands/inferno-reviewer.md` asks for `experimental.cacheTtl: 1h`. A token written into the hour's cache costs 8 dollars a million, one in the five minute cache 5. The hour earns itself back only when a reviewer waits longer than five minutes between two calls, because its context is then read from the cache and not written again.

A contract reviewer starts cold, reads, writes one file and ends. It is hardly ever resumed: a second review goes to a fresh reader. The quality reviewer had the same setting and lost it on 7 December (`e16eb920`), for the same reason.

## Evidence

The first host, every call of `specsmd-inferno-reviewer` on Delta and Omega, 22 December 2026 08:00Z to 29 December 08:00Z. The cost of each call was worked out again from its tokens: 2,664 dollars against 2,664 exported.

| Day | Reviewers | Calls | Waits over five minutes | Cost now | With five minutes |
| --- | --- | --- | --- | --- | --- |
| 22 Dec | 73 | 1,309 | 67 | 250 | 233 |
| 23 Dec | 104 | 2,441 | 47 | 425 | 348 |
| 24 Dec | 158 | 2,854 | 14 | 514 | 385 |
| 25 Dec | 126 | 2,071 | 19 | 374 | 283 |
| 26 Dec | 123 | 2,376 | 75 | 421 | 342 |
| 27 Dec | 96 | 1,716 | 33 | 339 | 265 |
| 28 Dec | 87 | 1,771 | 41 | 341 | 264 |
| Week | 767 | 14,538 | 296 (2%) | 2,664 | 2,121 |

- The second figure holds what those 296 waits would cost: each writes the context again at the five minute price, 156 dollars together.
- It is lower on each of the seven days. The week is 543 dollars lower, 20% of this role and about 3% of all the host spent.
- **The builders keep their hour.** The same count over the week gives 2,465 dollars now and 2,559 with five minutes for the builder, 327 and 341 for the escalate builder. They wait on test runs.

## How to fix

1. `src/flows/inferno/commands/inferno-reviewer.md`, and the agent text it is rendered from if that one holds the key: the two lines `experimental:` and `  cacheTtl: 1h` go.
2. `src/__tests__/unit/installer/role-pins.test.ts`: `reviewer` moves from `CACHE_1H_ROLES` to `CACHE_5M_ROLES`. The title "asks for the 1 hour cache on the builders and the contract reviewer only" loses the reviewer, and the case that pins a model and an effort expects the hour on the builder alone.

**The red test** is that move: `role-pins.test.ts` is red on the present text, once for the hour the reviewer still has.

**What must not change.** The model, the effort, the tools and every word of the reviewer's text. The hour of `builder`, `builder-cheap` and `builder-escalate`.

**Does any check run on less.** No. A cache decides what a token costs and never what a reader is given.

**What a host does until then.** Nothing. It costs money and no quality.

The figures are worked out from the calls of the week, not measured on a run with the change. What shows it: a week after the install the same count over that role, with writes at the five minute price.
