# INFERNO: what to build next

One row is open, 0h11. The row built last, 0h10, has its lines in `CHANGELOG.md`; its table, its handoff and what of it went in otherwise are in history: `git show be625983:inferno-build-next.md`. The rows before it, 0gs to 0h9, are on main since `03b184bb` with their lines in `CHANGELOG.md`; their table and fits are in history: `git show 0f0d0e5f:inferno-build-next.md`, `git show 55e2c4b8:inferno-build-next.md` and `git show 9583ffc6:inferno-build-next.md`. Older rows: `git show 21bf0449:inferno-build-next.md` and the commits it names.

`S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`.

A new finding from a host gets one handoff file of its own and one row in this file, on the one handoff branch that is open. The next free row is 0h12.

## BUILD NOW: row 0h11

| Row | What | Handoff | Counted by |
| --- | --- | --- | --- |
| 0h11 | An old intent keeps a reader per item for its first reviews, a new intent's joint first review stays within one reader's lines, and the new flags refuse for an old intent. It reaches intents that run today. | `inferno-an-old-intent-keeps-its-first-reviews-and-its-flags-handoff.md` | the first host's judging of `03b184bb`, 2 January |

### What of 0h11 went in otherwise

- **What counts as more than one reader.** The sum is taken per lens, over the items that owe that lens, and the largest decides. As soon as one item of the call owes its first review, the deltas beside it count too. Deltas alone have no limit together, as before.
- **The split** names one call for the deltas, and puts each first review in the first call it still fits. An item that is more than `review.reader_lines` by itself and that no cut makes smaller gets its own `review --item`. Where another item of the call stays its own for some other reason, the rest is named in calls that fit too. Every one of these refusals is `NO_DELTA`, exit 2.
- **The two flags** are refused as `OLD_RULES`, both in one line where both were given, before anything is read from them, also on a dispatch that was accepted before. Four tests gave an old intent a flag and held that it was dropped; they hold the refusal now, or put the list on the record by hand.
- **Not built:** `dispatch-log --sweep` is dropped without a word for an old intent in the same way. The handoff names the two flags of `accept-dispatch` alone.
- **Words cut for the ceiling.** The orchestrator's text says which first reviews go out together now. "A criterion whose limb still stands stays" went for it, since the sentence before it says which one is struck.
- **A slip of row 0h10.** The cut in the planner's text took a word of "before you return a plan or a repair", which a test outside the script suites holds. It is back, and "it finds" became "found" for it.
