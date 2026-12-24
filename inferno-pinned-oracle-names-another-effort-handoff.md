# Handoff: the oracle's route knows one effort and no second ask of the same question, it still offers a Fable model, and its texts turn away an asker on the oracle's own model and effort

Row 0cs. Met by the first host's flow evaluation of 2026-12-07 in its installed copies of the oracle, on the build at `a8873ebb`. Rewritten on 2026-12-22 after the owner's order of that day, and read again in the code of the tip `4ad48140`, whose `src/` is that of `1eb4a145` too and equals the build `915c1677` the host runs. The order replaces the first version's fix point 3, which let an asker on the oracle's model and effort skip the oracle.

`S/` below is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`. Paths without a root are under `src/flows/inferno/`. Host paths are under `/home/ruben/.local/share/skoft-agents/Skoft_CRA/` on Alpha.

## The owner's order

Ruben, 2026-12-22, on the first host, verbatim:

- "Oracle moet gewoon opus 5.6 xhigh zijn de eerste keer en de 2e keer naar effort max maar ik ga ervanuit dat dit niet nodig hoeft te zijn"
- "ik wil geen fable oracles meer in onze factory"

The host wrote it into its own ladder the same day (`8817d68b5` on its branch `direct/no-fable-oracle`, `docs/WORKING-AGREEMENT.md`). The first ask runs at xhigh. The same question asked again runs at max, once. A third is never started, and the question goes to the session's lead. A thread on the oracle's own model and effort asks too, since the fresh context is what the oracle adds.

## What is wrong

1. **Every ask runs at one effort.** `routes` gives both routes `roles.oracle.effort`, and xhigh without it (`S/run-oracle-route.cjs:51`, `:85-88`). No call prints max for a question that came back.
2. **The runner does not know that a question came back.** Its one second ask is `--blocked`, for an oracle that settled nothing (`:98-115`, `:190-194`). On a host without `models.oracle_hard` that call is refused (`:110-113`). Every other ask is logged as a first one, however many its item had, and a third is never refused.
3. **The hard route is a Fable route.** `models.oracle_hard` names a higher tier (`:11-14`, `:87-88`), and the example config offers `claude-fable-5-2` for it (`agents/orchestrator/config.example.yaml:21`). That line is the one place where the flow names the model. Four texts send an asker to the route: `agents/oracle/agent.md:50` and its copy in `commands/inferno-oracle.md`, `commands/inferno.md:34` and `claude/commands/inferno-planner.md:32`.
4. **Three texts turn away the asker the order wants.** The description says "and its own thread is not already Opus 5.5 at effort xhigh" (`commands/inferno-oracle.md:3`), and every host lists that line to its agents. The rubric has an `asker` clause (`S/run-oracle-route.cjs:45`), and so do the ladders (`agents/orchestrator/agent.md:89`, `codex/skills/specsmd-inferno/references/procedure.md:104`). With the first ask at xhigh the planner and the escalate builder run there too, so each reads that it need not ask.
5. **A pin reaches two places and the texts name the default in more.** The installer's role pin rewrites only the `model:` and `effort:` lines of a role's frontmatter (`renderFrontmatter`, `src/lib/install/roles.js:49-59`; on Codex the toml keys, `:61-67`), and the route takes the pinned effort (`S/run-oracle-route.cjs:85`). These keep xhigh as a word: the oracle's body, "You run on the frontier tier at effort xhigh because a mediocre implementation is caught by a test and a mediocre decision ships" (`agents/oracle/agent.md:11`, `commands/inferno-oracle.md:11`), and the command's role list (`commands/inferno.md:34`), beside the lines of point 4.

## Evidence

- **Asks an item had.** Delta's dispatch logs since 2026-12-01, counted on 2026-12-22 about 15:25Z with `inferno-manager/unrecorded-20261222/oracles.py`: 24 asks on 11 items, all on the normal route. Eight items had one ask and two had two. One had twelve, from 12-08 07:14Z to 12-10 09:56Z, `mte-the-binary-proves-motion-is-earned-unfelt-and-lost-at-the-first-late-frame`. The log holds each as a first ask. Whether the twelve were one question was not judged. Alpha's logs hold 4 asks.
- **No host needs the hard route.** None of the 18 INFERNO configs under `~/dev` on Alpha sets `oracle_hard`, read on 2026-12-22.
- **What max costs where xhigh was meant.** Four oracles ran at max on 2026-12-22 after the host's line of 05:25Z that a first ask runs at xhigh: 174 USD at API prices, about 104 of it for nothing by the host's evaluation (`tech-lead/flow-eval-20261222/findings/not-followed-not-rung.md`, row 2). Their sessions had not been told, and the installed definition pins max for a spawn that names no effort.
- **That max is the host's own pin.** The flow ships `effort: xhigh` (`agents/oracle/agent.md:6`, `commands/inferno-oracle.md:6`). The host set `roles.oracle` to max on 2026-11-15 (`680a3c6a7`), and its installs since `93c306b2d` rendered it. Tried on Alpha on 2026-12-22 on a scratch copy of the host at `8817d68b5`: an install of `915c1677` changes five files, the oracle's three copies from max to xhigh, the lock and the manifest.
- **The pinned copies contradicted themselves.** On 2026-12-07 at 12:47Z both installed copies read `effort: max` at line 6 and "at effort xhigh" at lines 3 and 11. The host's evaluation of that day found it (`tech-lead/flow-eval-20261207/findings/orchestrator.md` lines 107 to 109), its second reviewer read the same, and its lead had to ask which effort is meant.

## How to fix

1. **The first ask takes the pin, the second runs at max, a third is refused.** In `dispatchOracle` (`S/run-oracle-route.cjs:177-220`):
   - A first ask prints the model and effort of `roles.oracle`, as today.
   - `--again <dispatch_id>` names the earlier ask of the same question. It prints the same agent and model at effort `max`, and the log line holds `again=<dispatch_id>`. It takes the place of `--blocked`, since an oracle that settled nothing is asked again the same way.
   - It is refused when the ask it names was itself an `--again`, or was asked again already. The refusal says that the question goes with both answers to the user, or to the session the host puts above this one, and that the item is held while the rest builds.
   - When the log already holds an ask for `--item`, a call without `--again` is refused until it says what it is: `--again <dispatch_id>` for the same question, `--new "<what differs>"` for another, which the log line keeps. Without this a second ask goes out as a first one, as in the count above.
   - On Codex the spawned agent's pin wins over a dispatch (`:12-14`). There the second ask runs on the pin, once, and a third is refused the same way.
   - **An ask at plan time names no item** (`planOracleCall`, `S/run-call.cjs:132`, and the launcher's section 2). The rule on an item that already has an ask does not reach it, so there only `--again` tells a second ask from a first. The launcher's text says so in one clause: the same question once more goes with `--again <dispatch_id>`.
   - **The review ladder sends an item to the oracle more than once.** Its line (`S/run-review-ladder.cjs:132`) then names the two forms when the log holds an ask for the item: `--again <dispatch_id>` when the same finding came back, `--new "<what differs>"` when it is another. Without that the ladder orders a call that is refused.
2. **The hard route goes.** `models.oracle_hard`, the `hard` half of `routes`, `oracleRoute` and `retryRoute` go, with the config line and the four texts of point 3. No configured host has to move.
   - The other places that name the route or `--blocked`: the usage of `S/run.cjs` (`:95`, `:123`), `agents/orchestrator/agent.md:97`, `agents/orchestrator/config.example.yaml:20` (the comment on `oracle`), `README.md:29`, `codex/skills/specsmd-inferno/references/procedure.md:104` and `claude/commands/inferno-planner.md:32`.
   - The body in `codex/agents/specsmd_inferno_oracle.toml` points at `agents/oracle/agent.md` and holds no route, so it stays.
3. **The grades go with it.** Without a second route they decide nothing, and the log's one reader counts `route` alone (`evals/review-loop/stats.cjs:65`). `--impact`, `--complexity`, the rubric and its three texts go, and that readout counts first and second asks. The order holds without this step, so it may come later (Open choice). The other places that carry the grades: the usage of `S/run.cjs` (`:95`, `:122`), `planOracleCall` (`S/run-call.cjs:132-136`), `ladderComplexity` and `ladderGrades` with their use at `S/run-review-ladder.cjs:132`, `README.md:29`, and `claude/commands/inferno-planner.md:28` and `:32`.
4. **Nobody skips the oracle for its own model.** The skip clause leaves the description, and the `asker` clause leaves the rubric and both ladders. One sentence takes their place in the orchestrator's oracle section and in the oracle's description: a thread on the oracle's own model and effort asks too, because the fresh context is what the oracle adds.
5. **The texts name no effort a host can pin.** The body says "You run on the frontier tier, at the model and effort your dispatch passes, because ...". The command's role list names `roles.oracle`. `agents/orchestrator/agent.md:91` says that the call prints the agent, the model and the effort, and that the spawn passes both, since the definition's own pin holds for a spawn that names none.

Tests:

- In `S/run-oracle-route.test.cjs`: a first ask prints the pin's effort. `--again` prints `max` on the same model and logs the ask it answers. An `--again` on an `--again`, and a second one on the same ask, are refused with the words about the user. An item with an ask on record is refused without `--again` or `--new`. On Codex `--again` prints the pin's effort, and a third is refused.
- In `src/__tests__/unit/installer/role-pins.test.ts`: with `roles: {oracle: {effort: max}}` the installed oracle, agent and command copy, holds `effort: max` and no `xhigh` anywhere. Without a pin it holds `xhigh` in its frontmatter alone.
- In `src/__tests__/unit/inferno/inferno-flow.test.ts`: no text under `src/flows/inferno/` names `oracle_hard`, a hard route or a Fable model, and none names effort xhigh for the oracle outside a frontmatter `effort:` line and `DEFAULT_EFFORT`. Two more places may keep it: the commented `roles:` example in `agents/orchestrator/config.example.yaml:31`, which shows a pin, and the effort key of `codex/agents/specsmd_inferno_oracle.toml`, which is one.
- Tests that hold today's form and change with it: `S/run-oracle-route.test.cjs`, `S/run-printed-calls.test.cjs:251`, `S/run-scan-rounds.test.cjs:78`, and `evals/review-loop/oracle-route.test.cjs` with `stats.cjs:65`. When the grades go, also the calls that only pass them: `S/run-dispatch-overlap.test.cjs:97`, `S/run-frontier-created.test.cjs:111`, `S/run-manifest-paths.test.cjs:69` and `S/state-transition-defer-work.test.cjs:70`.

Read in the code and not tried.

## Open choice

Do the grades go in the same work item as the hard route, or later? Advice: in the same item. Once the hard route is gone they decide nothing, every ask still has to fill them in, and the same lines of the same texts would be opened twice.

## What it meets

- **Row 0dp** writes Opus 5.6 into the same lines. Whoever builds both takes 0dp's model name and this row's words.
- **Row 0dq** refuses a builder while the ladder says `oracle` and none was asked since the record. Any oracle line for the item counts there, `--again` and `--new` included.

## Which part is the flow and which the host

The route, the refusals, the config example and the texts are the flow's. The value in `roles.oracle` is the host's choice. Its installed copies read xhigh again after an install at the version it runs, once `8817d68b5` is on its main.

## Until it is built

On the host the spawn passes the model and the effort by hand. A first ask goes out on Opus 5.6 at xhigh, over the installed definition's max. The same question goes out once more at max, and a third goes to the lead. A thread on Opus 5.6 at xhigh asks as well.
