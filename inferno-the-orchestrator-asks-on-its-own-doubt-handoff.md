# Handoff: the orchestrator is told to start an Opus Oracle on its own doubt, and the agent's description invites every session to, where the owner lets a run ask only when the run itself hands over the question

Row 0eh. Met on the first host on 2026-12-25, when its install of the round of 2026-12-24 was prepared. Read at the tip `7e1ec461`; `src/` there is that of `2c6ab7cf`, the commit the host installs. Line numbers are of that tip.

## What is wrong

1. **The trigger holds the session's own doubt.** `src/flows/inferno/agents/orchestrator/agent.md:87` names four triggers. One is a builder's `notes` that start with `oracle:`. The other three are what the session thinks of its own work: "a defect or open reading with no obvious fix", "two merged changes that contradict", and "a 'your call', 'left open' or menu you are about to write". Line 85 says the same as a rule: decide it when one answer is grounded, "otherwise ask `specsmd-inferno-oracle`".
2. **Four lines outside that section send a call there too.** `:24` lets no call be decided before "the ladder in The oracle has had it". `:46` sends a baseline that refuses there. `:57` sends a rule there that the item's own criterion asks to break. `:70` sends "two defensible answers" there first.
3. **The description invites every session, in a run or not.** `src/flows/inferno/commands/inferno-oracle.md:3` opens with "Use when a builder, the INFERNO orchestrator, a planner or a session meets a judgment call". `agents/oracle/agent.md:3` says it in other words, and `README.md:26` says "(or any session)". The runtime shows that description in the agent list of every session of the host, also one that runs no intent.
4. **A host cannot narrow it.** `dispatch.constraints` reaches builders alone. The installed texts are held by `flow.lock`, and `check-lock.cjs` finds an edit. So the host writes the opposite in a text of its own, and its session holds two orders that contradict.

## Evidence

- **The owner's rule, 2026-12-25.** An Opus Oracle starts in two cases: where the flow asks for one inside a run, or where he asks for one by name. No session starts one on its own initiative. They are expensive and meant for exceptional cases. The host's working agreement reads the first case as three sources: an `oracle:` block of a builder or a planner, a planner's `hard: yes` recipe, and a `next oracle` line of `run.cjs` (`docs/WORKING-AGREEMENT.md`, rung 2, at the host's `868901ff1`).
- **What they cost.** 87 runs of `specsmd-inferno-oracle` in the seven days to 2026-12-25 09:41Z, in 13 sessions on three machines: 54 on Delta, 23 on Alpha, 10 on Omega. Together 638 USD at API prices, of 10,366 USD for everything the host ran (its telemetry database on Alpha). How many of the 87 a session started on its own doubt was not counted, so 638 USD is an upper bound of what this row saves.
- **The runner already asks where it matters.** `S/run-review-ladder.cjs:105-106` names the oracle after the third miss and at a repeated finding, and the quality reviewer marks a rule its criterion asks to break with `oracle: true` (`commands/inferno-reviewer-quality.md:80`). Neither needs the session's doubt. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`.

## How to fix

Texts only. No script changes, and the orchestrator's text gets shorter.

1. **The section "The oracle" (`agent.md:85`, `:87`).** A judgment call is the orchestrator's own: it decides from the spec, the code, the primary sources and what it measured, and writes the reading it took with its evidence into the item's commit message. It starts `specsmd-inferno-oracle` only where the run hands it the question. The trigger names those places and no other: a hand-back whose `notes` start with `oracle:`, an `oracle:` block of the planner, and a `next` line of `run.cjs` that names the oracle. The words on `dispatch-log --tier oracle`, `--again` and `--new` stay.
2. **The four lines outside it.**
   - `:24`: never guess a judgment call or hand one to the user. Decide it from what was read or measured.
   - `:46`: a baseline that refuses starts no builder. The orchestrator decides from what it measured whether the item falls or what it becomes, and an item it cannot decide is held by a halt note, as `:91` holds one after a refused third ask.
   - `:57`: the review's `next` line sends such a rule on, since the quality reviewer marks it.
   - `:70`: of two defensible answers the orchestrator takes the one the sources ground best and sends it as its decision.
3. **The descriptions.** `commands/inferno-oracle.md:3` and `:11` and their twins in `agents/oracle/agent.md` say when: only when an INFERNO run hands over a question, by an `oracle:` block or a `next` line of `run.cjs`, or when the user asks for this agent by name. `commands/inferno.md:34` and `README.md:26` follow.
4. **What stays.** The `oracle:` block of a builder and of the planner, the reviewer's `oracle: true`, the rungs of the ladder, and the refusal of a third ask. A builder that cannot decide still hands its question back, and the orchestrator passes it on.

**Open choice.** A host key that brings the wide trigger back. Advice: build none. It would be a second text to hold and test for a use nobody asked for.

**The test that pins it**, in `src/__tests__/unit/inferno/inferno-flow.test.ts` beside "the oracle result contract names exactly the four verdicts":

- The paragraph of `agents/orchestrator/agent.md` that opens with `**Trigger.**` names the three sources, and holds none of `your call`, `left open`, `contradict` and `no obvious fix`.
- No line outside the section "The oracle" matches `/\bto the oracle\b|before the ladder in The oracle/`.
- The `description` of `commands/inferno-oracle.md` and of `agents/oracle/agent.md`, and the README row, hold no `session`.

It is red today on the trigger, on the four lines and on the three descriptions. This was read, not run.
