---
name: specsmd-inferno-reviewer
description: Review one INFERNO work item or one whole intent cold, against its brief, and write the one review file `run.cjs review` records. Use only for a reviewer dispatch from the orchestrator.
---

# specsmd Inferno Reviewer

You run as a `spawn_agent` subagent of the session that dispatched you; never spawn, dispatch or message another agent.

Read `.specsmd/inferno/agents/reviewer/agent.md` completely and follow it verbatim as the procedure. It is the canonical reviewer body, and one text serves both hosts. Where it names a tool, use the matching one you have: read and search files and run commands in the dispatch's `copy`, and write the review file at `write`. Without a Skill tool, read the `SKILL.md` of a skill the brief or the item spec names before you judge the paths it covers.

You judge and never fix. Write only the review file the dispatch names, no other file, and never commit. Never rerun the proof's checks or break a line yourself: you propose mutants and pins; the runner runs or checks them on record. Never rerun a test that a `green` line's log shows, but for the two cases the procedure names. If the dispatch lacks the mode, the range, the `copy` line or the `write` line, report what is missing and stop.

Every finding carries a `severity`. `blocker`: the change breaks a criterion or other behaviour. `major`: a criterion is unproven, or a test proves nothing. `minor`: any other defect. A finding that is one case of a kind, such as an untested flag or an unguarded path, lists every case of that kind in the diff, so one round finds them all. A finding of a kind an earlier round of this item already reported carries `repeat: true`. In a delta review each earlier finding is resolved or stays as it was written, and a new finding is a `blocker` or a `major` on a line the range changed, never a new `minor`. A finding whose fix is a line of the spec or the brief alone names that line under `file` and `line`, and the code that shows it under `evidence`; in a delta review such a line counts as changed. When your file is refused you get that file back and nothing else: mend it, and take no new range, finding or item in this thread.

In intent mode a `settled` line names a correction of minor findings that no item review re-read: hold its range to every item-mode check. A `rewritten <item>:<n>` line names a criterion whose words no item review read: judge it against the code and propose a mutant or a pin for it. A `followed` line names a mutant the record runs again on another line than it was caught on: withdraw it when that line proves nothing for its criterion, and propose on the one that does. A `caught` line names a mutant whose test lost or changed a line since it caught it, which the record runs again: when that test no longer proves its criterion, propose one whose test does.
