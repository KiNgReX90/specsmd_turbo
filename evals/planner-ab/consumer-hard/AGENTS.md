# AGENTS.md

Instructions for coding agents in the Quillhaven Basin repository. Read them before you change anything.

## Layout

- `src/journal/`: the append-only journal. `segment.js` has the bytes, `records.js` the record
  types, `journal.js` the files, their recovery and the cut of a tail.
- `src/state/`: `state.js` folds records to the state, `replica.js` keeps a journal and its state
  together, `snapshot.js` makes the start fast.
- `src/rules/`: the rule language, from `lexer.js` to bytecode in `compiler.js`, and `vm.js` that
  runs it. The rules themselves are in `rules/basin.rules`.
- `src/lease/`: who leads. `src/drive/`: the motors and their fence.
- `src/wire/`: the line between the controllers. `shipper.js` is the leader's end, `receiver.js`
  the follower's.
- `src/controller/`: `controller.js` follows or leads, `leader.js` has the order of a tick,
  `decide.js` runs the rules, `commands.js` runs the motors.
- `src/timing.js`: every duration two parts must agree on.
- `sim/`: the simulator. `invariants.js` says what must hold in the harbour whatever happens.
- `docs/`: the decision records, and the journal format, wire protocol and rule language.
- `test/`: one test file per part, `node --test`.

## What a change must keep

- The state is a fold of the journal. It changes only through `Replica`, and `apply` reads no
  clock, sensor or rule. Two replays give the same bytes.
- A gate never moves twice for one intent. An intent is committed before its pulse goes out, a
  pulse is sent once, and an outcome is read from the position sensor.
- A new leader raises the fence before it settles or moves anything.
- A record is shipped once it is synced, and acknowledged once it is synced there.
- A leader without a follower in step says `solo` in the lease record before it goes on.
- `docs/journal-format.md` and `docs/wire-protocol.md` are contracts. A change is written there
  first. Every journal ever written stays readable, and the two controllers are updated one after
  the other, a day apart, while the gates stay in use.
- The simulator checks a new promise in `sim/invariants.js`, from outside the controllers, and a
  new kind of trouble counts in `WANTED` in `sim/run.js`.
- No code reads the time or a random number itself. A clock is passed in.

## Before you commit

Run `npm test` and `npm run sim`. Never commit a red one. The simulator takes a few seconds, and a
failure prints the command that shows it again.
