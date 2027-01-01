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
- Round five of the same item: four lines of three report drafts still held the old claim in another form ("actively exploited in it"). Round four's sweep searched the one wording the reader had named ("is being exploited"), and this form has no verb of its own.
- Round six of the same item: no text was wrong, the test was. It searched the catalogues for bad forms of the word and missed the active Dutch present, so the old sentence could come back unseen. The brief had asked for a closed list and then let a pattern of bad forms find the sentences.
- Round seven, one minor finding and no wrong text: the test took allowed forms out of a sentence before it looked, so Dutch word order could hide a wrong one. The host ended it there: the catalogues got the list, 62 sentences per language; the definitions would have needed 233 more, while golden files pin the report bodies and every definition change has its own legal check. Two of the seven rounds were about the guard, not about a text a maker reads.
- Item `rcs-the-country-where-you-report-comes-first-and-says-which-to-choose`, round four: two lines of the intent's own decisions and brief still said the old rule. The sweep left the intent's folder out.

## How to fix

1. **A correction prints its rule files.** The correction dispatch asks `standardsFor` with the item's editable paths plus every file the correction may touch, and prints `standards <file>` lines as the first dispatch does. A brief never types them.
2. **A sweep is a command.** When a correction, or an item, changes a claim, a phrase or a name that stands in more than one place, its brief or its spec carries `sweep: <pattern>`, never a list of files. The pattern is the stem of the words that carry the claim, never one sentence of it (`exploit`, not "is being exploited"), since the same claim stands in other grammatical forms. The script runs it as `git grep -n -i` over every tracked file, the intent's own folder under `.specs-inferno/intents/` included, with no path left out. Before the readers go out, `run.cjs review` runs it on the commit the range ends at and refuses the dispatch while a file with hits left is not named in the hand-back with its count and one reason. **A sweep has an end:** past 50 lines of hits it is the wrong tool, since the stem is then a common word of the domain (on the first host `exploit` stands in 1,713 lines of 255 files, most of them the legal term itself). The claim then goes at once to the closed-list test of point 3 over the texts that leave, and the item names the golden files or other checks that hold the rest.
3. **A second miss on the same words, or a sweep past its end, gets a test, not another sweep.** When a reading finds the same claim in words a sweep missed a second time, or a sweep passes 50 lines, the next correction adds a closed-list test over every text that leaves the app (the host's catalogue of strings, templates and generated documents): it takes every sentence that holds the stem, with a stem per language the host ships, and is red unless that whole sentence stands on the item's list with its reason. The list holds whole sentences from the start, never allowed forms or parts of a sentence, since word order can hide a wrong one around an allowed part. A test that searches for forbidden forms does not meet this row. Its proof is a planted sentence that holds the stem and stands on no list: the test must go red on it. The test stays in the suite, so a later change that brings the old claim back goes red. That is the closed form of row 0gt, applied to words. **It has an end:** it is owed only over texts that no golden file and no other check already holds; the item names those checks for the rest. A minor finding on the strength of such a guard is corrected and settled without a fresh reader, as a minor-only review settles today.
4. **A red owed run stops the readers, no wait.** Readers still go out beside integrate, since waiting for green costs wall time on every item while most runs are green. `run.cjs review --green` also prints `red <command> <log>` when an owed run of the range ends red. The orchestrator then stops the readers, records no reading, and sends the red to the warm builder first. It is no miss, and the readers' tokens stop there.

## The red tests

- A correction dispatch for an item whose correction touches a file mapped to a rule file: the `standards` line is printed. Red today, none.
- A range whose spec names `sweep:` with two hits left and a hand-back naming neither: the review dispatch is refused. With both named: it goes out.
- A sweep whose only hit left stands in the intent's own folder: refused, the file named.
- A sweep with 51 lines of hits: the dispatch prints that the closed-list test is owed, and a correction without one is refused.
- A second reading that finds the same claim after a sweep: the ladder line for the next correction asks for the closed-list test, and a correction without a new test file is refused.
- The contract reviewer's mutant for such a test adds one new sentence with the stem to a catalogue, in each language: the test goes red.
- `run.cjs review --green` on a range whose owed run ended red: a `red` line with its log.

## What must not change

The first builder's rule files, the parallel start of readers and integrate, and the planner's blast-radius grep stay. An old intent runs as today.
