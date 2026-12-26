# Handoff: a mutate batch opens a host session for its first break, so one break waits behind every long run

Row 0eu. Met on the first host on 2026-12-26. Read at the tip `8cecacb5`, not tried. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts`.

## What is wrong

`mutate.session` exists so that a batch pays one sync and one wait and not one per mutant. It opens at the first entry the wrapper serves, however few there are (`openOnce`, `S/run-mutate-session.cjs`; `sessionTests` picks the entries, `S/run-mutate-batch.cjs`, the line that builds `groups`). A host that lets a short single command go before the long runs cannot do that for a session, because a session says nothing about its length. So the smallest record waits longest for what it does.

## Evidence

- The intent `what-the-maker-types`, its mail 8 of 2026-12-26: a review record with one browser break stood on place 5 of 5 and held its tree for 1.1 h. The same break, sent by hand as one plain wrapped run, was caught in under 5 minutes at 03:16Z.
- The detour every session on this host now takes: a batch of one to three breaks names the wrapper in each `test` itself, spelled with `~`, which `mutate.wrapped` reaches and `mutate.session.match` does not. It works by the spelling of a path, and a reviewer has to know it.

## How to fix

An optional sixth key, `mutate.session.from`, a whole number of 1 or more: the least number of entries the wrapper serves for which a session is worth opening. Below it the batch runs each of them through `mutate.run`, as it does for a host without a session. Without the key nothing changes.

1. `validateSessionKey` (`S/run-host-session.cjs`) wants a string for every key it knows. `from` is checked apart, in `validateSession`, and is no part of `KEYS`.
2. The batch counts the entries `sessionTests` returns. Under `from` it goes on with no hosted session and an empty map, so `plans` gets no `session` form either.
3. A session the record before this one left open in the tree is still taken over, whatever the count: it waits for nobody any more.
4. The shared Rust build stays one build below `from`. Its control and each switched run go through `mutate.run` with `INFERNO_MUTANT`, as in place.

Tests, in `run-mutate-session.test.cjs`: with `from: 4`, a batch of three calls no `open` and runs three tests through `run`, and a batch of four opens once; without the key a batch of one opens once, as now; with `from: 4` and a session left open, a batch of one takes it over; `from: 0`, `from: "4"` and `from: 1.5` are refused by name.

What must not change: which entries run, their verdicts, and the first green run of each test on the tree as it is.
