# Handoff: every intent opens with a story its owner reads

Row 0gx, read at main `80fb9229`. Written on 2027-01-01. Holds for new intents only (row 0h3).

## What is wrong

Every brief has a `## Goal` and a `## Users` (`agents/planner/templates/brief.md.hbs`). The planner's handoff does not name them, so the owner never sees what an intent is for in plain words. The owner said on 1 January that the plans feel like loose sand.

## How to fix

1. **`## Goal` becomes a short story in plain language:** who it is, what they do, what they then see, and who suffers when it goes wrong. Four sentences at most, no file names.
2. **The planner's handoff gets a line `Story:` with that text,** under the `Intent PLANNED` line, so the host's lead can show it when the intent starts.
3. **No reviewer judges against the story.** Only the items bind. The story says this in the template's comment.

Example, for the intent of item 6 on the first host: "A maker uses a component that no public database knows. The app asks how they checked it themselves. In the technical file the regulator reads which component that is and what the maker did. When it goes wrong, the maker signs something that is not true."

## The red tests

- `S/run-plan-lint.test.cjs`: a new brief whose Goal is empty, or longer than four sentences: reported.
- The planner's handoff shape in its agent test holds a `Story:` line.

## What must not change

The success criteria, the Item Map and the Notes of the brief stay as they are.
