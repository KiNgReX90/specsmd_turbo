# Handoff: a correction takes its sweep and its rule files from a command, and a red run stops its readers

Row 0h5, read at main `80fb9229`. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`. Written on 2027-01-01. Holds for new intents only (row 0h3).

## What is wrong

- The first builder of an item gets its rule files from the config map: `S/run-intents.cjs:403` asks `standardsFor` with the item's editable paths. A correction does not. `S/run-dispatch-round.cjs` and `S/run-review-ladder.cjs` print no rule files, so the session types them into the correction brief by hand.
- A correction that must change the same words everywhere gets its places as a typed list of files in the brief. The planner has a blast-radius grep (`agents/planner/agent.md`, "Blast radius is measured"); a correction has nothing like it.
- Readers go out beside integrate, on purpose (`S/run-green.cjs`, head). When an owed run goes red while they read, nothing stops them, and their reading counts.

## Evidence, first host

Item `rcs-each-question-of-the-two-forms-stands-on-a-plate` of the intent `a-reporting-case-and-the-forms-that-open-it-wear-signal-arc`, 1 January 2027, fourth miss.
- The last correction changed the words on the trigger of a legal duty and missed five places that say the same. A unit test elsewhere was red on the new sentence. The readers found all of it.
- The session started the readers before the owed runs had their turn on the test machine.
- In all four rounds the brief listed by hand what a command could have given. In round three the list of rule files lacked the host's rule file on legal texts.

## How to fix

1. **A correction prints its rule files.** The correction dispatch asks `standardsFor` with the item's editable paths plus every file the correction may touch, and prints `standards <file>` lines as the first dispatch does. A brief never types them.
2. **A sweep is a command.** When a correction, or an item, changes a claim, a phrase or a name that stands in more than one place, its brief or its spec carries `sweep: <git grep command over every tracked file>`, never a list of files. Before the readers go out, `run.cjs review` runs it on the commit the range ends at and refuses the dispatch while it has hits, unless each hit left is named in the hand-back with why it stays.
3. **A red owed run stops the readers, no wait.** Readers still go out beside integrate, since waiting for green costs wall time on every item while most runs are green. `run.cjs review --green` also prints `red <command> <log>` when an owed run of the range ends red. The orchestrator then stops the readers, records no reading, and sends the red to the warm builder first. It is no miss, and the readers' tokens stop there.

## The red tests

- A correction dispatch for an item whose correction touches a file mapped to a rule file: the `standards` line is printed. Red today, none.
- A range whose spec names `sweep:` with two hits left and a hand-back naming neither: the review dispatch is refused. With both named: it goes out.
- `run.cjs review --green` on a range whose owed run ended red: a `red` line with its log.

## What must not change

The first builder's rule files, the parallel start of readers and integrate, and the planner's blast-radius grep stay. An old intent runs as today.
