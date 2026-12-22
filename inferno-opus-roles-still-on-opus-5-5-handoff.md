# Handoff: every Opus role of the flow is still pinned to Opus 5.5 and its texts name that model, so a host runs the old model unless it pins seven roles itself, and its installed texts keep the old name all the same

Row 0dp. The owner's order of 2026-12-21, given on the first host: "Opus 5.6 is uit swap alle modellen daarnaartoe aub". The model is `claude-opus-5-6`. On 2026-12-22 the owner moved the two Sonnet roles, the cheap builder and the config role, to `claude-sonnet-5-6` on the first host too (`24c49eb27` there), and asked for the old name to go at its source. Point 6 adds them. The Fable names and every effort stay as they are. Each place below was read on this branch's tip `61f86833` on 2026-12-22.

`S/` below is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`, and `I/` is `src/flows/inferno/`.

## What is wrong

1. **The pins.** Fourteen `model:` lines name `claude-opus-5-5`: line 5 of `I/agents/<role>/agent.md` and of `I/commands/inferno-<role>.md` for `builder`, `builder-escalate`, `oracle`, `planner`, `reviewer`, `reviewer-quality` and `scanner`. A host's `roles:` entry reaches these at install (`renderFrontmatter`, `src/lib/install/roles.js`). A host without one runs Opus 5.5.
2. **The oracle route's default.** `DEFAULT_MODEL.claude` (`S/run-oracle-route.cjs:50`) is what `dispatch-log --tier oracle` prints on a host that sets neither `models.oracle` nor `roles.oracle.model`.
3. **The example config.** `I/agents/orchestrator/config.example.yaml` names it eleven times: `models` at lines 17, 19 and 20, the commented roles at 27, 29, 31, 32, 33 and 34, `review.model` at 43 and `scan.model` at 47. `/specsmd-inferno-config` reads it as the template of a new host's config.
4. **The texts, which no pin reaches.** They stay wrong on a host that pinned every role:
   - `I/README.md:29`, four times: the escalate builder, the planner, the strong builder and the oracle.
   - `I/agents/orchestrator/agent.md:89`, the grade of an oracle ask: "or an `asker` on `claude-opus-5-5` at xhigh".
   - `I/claude/commands/inferno-planner.md:32`: "complexity is `high asker` at the planner's default pin, `claude-opus-5-5` at xhigh".
   - `I/commands/inferno-config.md:28`, the default it offers for the strong tier.
   - `I/commands/inferno-oracle.md:3`, the skip clause: "and its own thread is not already Opus 5.5 at effort xhigh".
   - `I/commands/inferno.md:34`, the oracle's line in the role list.
5. **The other flow of this repository.** AI-DLC Turbo pins eight commands to the same model: line 5 of `src/flows/aidlc-turbo/commands/aidlc-turbo-<role>.md` for `breaker`, `builder`, `cross-checker`, `debugger`, `docs-verifier`, `explorer`, `intent-reviewer` and `reviewer`. Its other texts say "Opus" with no version and need nothing.
6. **The Sonnet roles.** 26 lines in 16 files name `claude-sonnet-5-5`, counted with grep on this branch's tip `8e4eeb0c` on 2026-12-22:
   - INFERNO, 8 lines: `I/README.md:29`, `I/agents/builder-cheap/agent.md:5`, `I/agents/orchestrator/config.example.yaml:18`, `:28` and `:30`, `I/commands/inferno-builder-cheap.md:5`, `I/commands/inferno-config.md:3` and `:29`.
   - AI-DLC Turbo, line 5 of five commands: `builder-low`, `docs-reader`, `live-tester`, `sync` and `test-writer`.
   - What pins them, 13 lines: `evals/install-eval.sh:136` and `:138`, and the unit tests `aidlc-turbo-confluence-sync`, `aidlc-turbo-construction`, `aidlc-turbo-flow`, `inferno-flow` and `role-pins`.

## Evidence

- **The host's side.** The first host's main holds `4965765c4` (2026-12-21): `.specs-inferno/config.yaml` pins the model of the seven roles under `roles:`, its two builder tiers and `review` and `scan`, and the installer of `915c1677` rendered the pins into the frontmatter and the lock. That is all a host can do, since `flow.lock` refuses an edit of an installed file.
- **What is left there.** Read on Alpha on 2026-12-22: the installed copies still name Opus 5.5 in seven files under `.claude/` (the command and agent copies of `inferno`, `inferno-config` and `inferno-oracle`, and the command `inferno-planner`) and in `README.md`, `agents/orchestrator/agent.md`, the example config, the route and two script tests under `.specsmd/`.
- **What the texts do.** The skip clause and the two `asker` clauses compare a thread with a model no role of that host runs on. An asker on Opus 5.6 at xhigh, the oracle's own default level after this row, reads there that it may ask, and its call is not graded `high asker`. No hours are lost to it on record.

## How to fix

1. **One replacement, over the flow source and the tests that pin it.** 89 places in 37 files:

   ```bash
   grep -rlE 'claude-opus-5-5|Opus 5\.5' src/flows src/__tests__ evals/install-eval.sh \
     | xargs sed -i 's/claude-opus-5-5/claude-opus-5-6/g; s/Opus 5\.5/Opus 5.6/g'
   ```

   It reaches the 35 places in the flow's own texts and code, the 8 of AI-DLC Turbo, 4 in `S/run-oracle-route.test.cjs` and `S/run-tools.test.cjs`, 35 in five unit test files (`inferno-flow`, `reviewer-quality`, `role-pins`, `aidlc-turbo-construction`, `aidlc-turbo-flow`) and the 7 pins `evals/install-eval.sh:134-144` checks. `CHANGELOG.md:23` and `:59`, both under Unreleased, name the oracle's pin and change with it, as `9c320dd8` did for Fable 5.2. The transcripts under `evals/planner-ab/` and the open handoff files record runs on Opus 5.5 and stay.
2. **One test, so that a half rename cannot pass.** In `src/__tests__/unit/inferno/inferno-flow.test.ts`:

   ```ts
   it('names one Opus model, in every pin and in every text', () => {
     const names = new Set<string>();
     for (const file of readdirSync(INFERNO, { recursive: true, encoding: 'utf8' }) as string[]) {
       if (!statSync(path.join(INFERNO, file)).isFile()) continue;
       for (const [name] of readFileSync(path.join(INFERNO, file), 'utf8').matchAll(/claude-opus-\d+(?:-\d+)*|Opus \d+(?:\.\d+)*/g)) {
         names.add(name.replace('Opus ', 'claude-opus-').replace(/\./g, '-'));
       }
     }
     expect([...names]).toEqual(['claude-opus-5-6']);
   });
   ```

   The Sonnet roles go the same way, with the same files as the search ground, and the test gets a twin that expects `['claude-sonnet-5-6']`:

   ```bash
   grep -rlE 'claude-sonnet-5-5|Sonnet 5\.5' src/flows src/__tests__ evals/install-eval.sh \
     | xargs sed -i 's/claude-sonnet-5-5/claude-sonnet-5-6/g; s/Sonnet 5\.5/Sonnet 5.6/g'
   ```

   This half was counted, not tried.
3. **Row 0cs meets three of these lines.** Its fix takes the model and the effort out of the skip clause and the two `asker` clauses, and reads them from the route. Whoever builds both writes 0cs's wording there and this row's name in the rest.

**Tried on Alpha on 2026-12-22 on exports of the tip.** After the replacement no `opus-5-5` or `Opus 5.5` is left under `src/flows`, `src/__tests__` and `evals/install-eval.sh`. The pin tests pass: 27 in `inferno-flow`, 3 in `reviewer-quality`, 17 in `role-pins`, 17 and 169 in the two AI-DLC files, and 26 in the two script tests. The new test is red on the tip, green after the replacement, and red when the skip clause alone is left behind.

## Which part is the flow and which the host

All of this is the flow's. A host's `roles:` pins win over the flow's before and after this row, so the first host keeps its own and needs no change at the install.

## Until it is built

The first host runs every Opus role on Opus 5.6 through its pins (`4965765c4`). A session there reads "Opus 5.5" in an installed text as "Opus 5.6".
