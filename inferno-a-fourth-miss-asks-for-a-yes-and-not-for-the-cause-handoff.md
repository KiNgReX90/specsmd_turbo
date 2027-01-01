# Handoff: a fourth miss asks for a yes, and nobody looks where the fault lies

Row 0gs, read at main `80fb9229`. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`. Written on 2027-01-01. Holds for new intents only (row 0h3).

The owner's word, 1 January 2027, in Dutch: at the fourth time nobody takes a decision, it is looked at where the fault lies, since an item that comes back four times is most unlikely and a fault of the flow.

## What is wrong

- At miss 4 the ladder names the actor `user` (`LAST_MISS`, `S/run-review-ladder.cjs:36` and `:104`). The printed line asks for two sentences and a recommendation, and the answer goes to the escalate builder as one more correction (`:134`).
- `refuseRound` (`S/run-dispatch-round.cjs`) returns at once where `--why` holds any text. So each later miss passes with a new yes. Nothing counts them, and nothing asks why the item keeps coming back.

## Evidence, first host

- 1,020 items have a review. 19 of them (2%) missed four or more. Their counts: ten times 4, three times 5, twice 7, three times 8, once 9.
- The last three closed on 30 and 31 December with 7, 8 and 9 misses. The one with 9 got a new correction after each miss. It ended when the approach changed: 28 findings in the six rounds before that, and no finding of the same kind after it.
- Of the 15 items that needed four or more rounds since 15 December, 11 had one and the same fault in the plan: a criterion over a set without an end, such as every text that another program writes.

## How to fix

1. **Miss 4 and every later one name the actor `cause`, no longer `user`.** No builder takes the item. Every item that does not depend on it is built on, as today.
2. **The ladder prints one ask, for the cause and not for a repair.** It goes to the agent of the `oracle` role in a fresh context, as a question of its own in `S/run-oracle-route.cjs`, so that it does not count as a second ask of miss 3. It gets the item spec, every recorded review of the item, and the commits of the corrections. It changes nothing.
3. **Its answer is one file beside the reviews, `<item>.cause.yaml`:** `misses`, `fault`, `proof` and `change`. `fault` is one of four:
   - `plan`: a criterion can not be met, has no end, or contradicts another. The planner rewrites it, and the next builder gets the new text.
   - `approach`: the way the code solves it can not hold the criterion. The escalate builder builds the other approach that `change` names.
   - `reading`: the findings ask what no criterion asks. They are struck with that reason, and the rest is corrected.
   - `flow`: the flow itself sends it back. `change` names the way round, and the finding goes to the flow's owner.
   `proof` names for each round the finding and the commit it rests on.
   `missed_at` names, whatever the fault, the step of the flow that should have stopped it before this miss (`planner`, `plan-check`, `builder`, `contract-reviewer`, `quality-reviewer`, `breaker`, `ladder` or `oracle`), why it did not, and the line of that step's text or script that let it through. It may be `none`, but only with the proof that no step could have seen it earlier: a real fault that only the last review could reach, with the review that found it. A cause is never made up to fill the field. The owner's word, 1 January 2027: when an item comes back this often, something in the flow is not right, so every cause says where in the flow it slipped.
4. **`refuseRound` refuses a builder from miss 4 on without a cause file for that very count of misses.** `--why` no longer opens it there. Below miss 4, `--why` works as today.
5. **A miss after a cause asks for a new one.** That file says as well why the last cause was wrong.
6. **Every cause is logged apart and reported at once.** When a cause file is recorded, `run.cjs` appends one line to `.specs-inferno/causes.log` (append only, never edited or pruned): date, intent, item, misses, fault, `missed_at` and change. It prints the same as `CAUSE <intent> <item> misses <n> fault <fault> missed_at <step>`, and the orchestrator's text says to hand that line to the host's lead in the same turn, who passes it to whoever owns the flow for that host.
7. **The close of an intent prints each cause in one line** as well, from the log.

The texts that name the user at the end of the ladder follow: `S/run-review-ladder.cjs`, `S/run-frontier.cjs:309`, `S/run-oracle-route.cjs` and the head of `S/run-dispatch-round.cjs`.

## The red tests

In `S/run-review-ladder.test.cjs` and `S/run-dispatch-round.test.cjs`:
- An item with four misses: the line names `cause` and prints the ask. Red today, it names `user`.
- A builder with `--why "go on"` at four misses and no cause file: refused. Red today, it goes out.
- The same with a cause file for four misses: it goes out. With five misses and that old file: refused.
- A cause file without `proof` or `missed_at`, with a `fault` outside the four, or a `missed_at` outside the list: refused, with the field named. `missed_at: none` without its proof: refused.
- Recording a cause file appends one line to `.specs-inferno/causes.log` and prints the `CAUSE` line; a second cause for the same item appends a second line and changes none before it.
- Three misses with `--why`: goes out, as today.

## What must not change

Misses 1 to 3, a finding that repeats below miss 4, a review whose findings are all minor, and the count itself, which never starts over. An item of an intent planned before the install keeps today's ladder (row 0h3); the host's lead holds the same rule by hand there.
