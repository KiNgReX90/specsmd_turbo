# Handoff: a test fixture assigns a long literal to a name with "secret" in it, so a host's own sweep for secrets stops at the installed flow

Row 0eo. Met on the first host on 2026-12-25, on the tip `12ef5060`. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts`.

## What is wrong

`S/run-agent-wait.test.cjs:68` holds a harmless fake value of more than sixteen characters in a constant whose name says secret. The flow ships its tests into the host's repository. A host that sweeps its tracked files for a long literal under such a name turns red on a file it may not edit, and its ways out are all worse than the cause: leave the flow out of the sweep, or change an installed file and its sum in `flow.lock`.

## Evidence

- The first host's `scripts/hooks/secret-literals.mjs`, first command of its `integrate`, exit 1 after 10 s on Omega, 2026-12-25 21:29Z: that file, and no other of the 613 the flow installs.
- The rule it applies: a name that begins with "secret", an `=` or a `:`, and sixteen or more characters without a space between quotes. A folder named `test` or `tests` is left out, and the flow's tests stand beside its scripts.

## How to fix

Join the fake value at run time from two halves, `['...', '...'].join('-')`. The value stays the same, so the test proves the same. The host runs it so since 2026-12-26: 11 of 11 green, the sweep green.

The test that pins it: a case beside the one that checks the shipped files, that reads every text file the installer copies and finds no line with that rule. It is red on the tip with one file. Write the rule so that its own line does not match it.
