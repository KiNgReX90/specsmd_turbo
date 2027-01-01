# Handoff: an open part is an item of its own, and a repair only tightens

Row 0gu, read at main `80fb9229`. Written on 2027-01-01. Holds for new intents only (row 0h3).

## What is wrong

- The planner splits an item past about six required files or two concerns (`agents/planner/agent.md`, "Size both ways"). It does not split off the one part whose input has no end. So the open part holds the closed parts of the same item, and every item that depends on it.
- During repair the bar grows. A correction adds a field or an output, and the next reviewer judges the wider thing.
- A file at the host's ceiling is split by the first item that touches it, inside that item's own work (`planner/agent.md`, "A ceiling file is split by the first item that touches it"; builder, "File size cap"). That makes the item's review larger and pulls files into it that its change does not need.

## Evidence, first host

- Item 6 had eight files and seven parts; one part was open. The other six never had a finding. Items 7, 8 and 9 were clean on 30 December at 17:45Z and waited 28 hours on item 6.
- During its repair the bar widened round by round: first the address of a server, then accounts, then share keys, then a table of kinds of key. Its closed form grew from 694 to 1,551 words in rounds 7 to 9.

## How to fix

1. **Planner:** an open part (an `input` of `person`, `program` or `events`, row 0gt) is an item of its own, wherever the rest of the item can be finished without it. An item that needs only the closed part does not depend on the open one.
2. **Repair tightens, never widens.** While an item is in repair its `## Closed form` may get tighter: an `Allowed` entry goes, an `Else` gets stricter, one row is added for a new kind of key in a name or a release. A new `Input`, a new output field or a new output is a new item. `S/run-dispatch-round.cjs`, or the commit check the orchestrator runs before a correction, compares the section at the item's first review with the one now and refuses a correction that adds an input or an output, with the line that says so.
3. **A ceiling split is an item of its own before.** When an item would add to a file at the host's ceiling, the planner plans the split as its own small item, with that item in `depends_on`. The "File size cap" section of all three builders (`agents/builder/agent.md`, `agents/builder-cheap/agent.md` and `agents/builder-escalate/agent.md`, today "Any file you touched that it reports over the cap OR at the ceiling gets split ... in this item") then splits only a file its own item took over the cap; a file that stood at the ceiling before is the planned split item's. Two lines of `agents/planner/agent.md` change with it: "A ceiling file is split by the first item that touches it" becomes "A ceiling file is split by a small item of its own, planned before the first item that adds to it", and "Size both ways" gets "The merge of adjacent steps never folds that split item into the next one." No Codex half.
4. The orchestrator's brief text for a correction says the same as point 2, in one line.

## The red tests

- Plan lint, or the cross-check, on a new intent whose one item holds `input: program` and closed parts beside it that no other part needs: reported, with the split named.
- A correction on a new intent that adds an `Input` line or an output field to the closed form: refused. One that removes an `Allowed` entry: passes.
- A plan in which an item adds to a file at the ceiling with no split item before it: reported.
- A serial chain whose first item is such a split and whose second adds to the file: the split stays an item of its own, not merged.

## What must not change

The size rules of "Size both ways" stay. An old intent splits its ceiling files as today.
