# Handoff: a line of a closed set is closed only by a run

Row 0h8, read at `6a653037`. Written on 2027-01-02. Holds for new intents only (row 0h3).

## What is wrong

The closed form of row 0gt and the closed-list test of row 0h5 say what the proof walks, not that every line of it must have run. When a line can not run at the moment, as a wire only a browser shows while the test machines are held, a session may close it by reading, and the review counts that as proven.

## Evidence, first host

Item 4 of the intent `each-report-of-a-case-stands-on-its-own-page-in-signal-arc`, fourth miss, 2 January 2027 on Omega. Its closed set broke 339 places by running them. Eight wires that only a browser shows got a case by reading, because no browser could run while another intent held the machines. One of the eight does not hold its wire: the app's revision replaced by `0` in a page stays green, since its test renders on the server. The host's lead had said yes to the eight unrun lines. In rounds 1, 3 and 4 of that item the code was right and only a guard was missing.

## How to fix

1. **A line of a closed set, a closed form's proof or a closed-list test is closed only by a run** that shows it red on a planted break and green on the code. Reading is never a proof for such a line, whoever agrees to it.
2. **A line that can not run now** (it needs a browser, a device or a machine that is held) stands on an `owed runs` list in the item's hand-back, with the command that runs it. The review dispatch prints that list to its readers. An owed line is no finding and no miss.
3. **Every owed run runs in one turn** before the item can be recorded clean: `run.cjs review` refuses `clean` while the list holds a line without its run's log.
4. The texts of the builder, the contract reviewer and the breaker say the same in one sentence each, and `closed set` or `closed form` never stands in a flow text without "by a run".

## The red tests

- A hand-back with two owed runs and a clean review file: `clean` refused, the two lines named. With both logs: recorded.
- The review dispatch of such an item prints its `owed runs` lines.
- A review finding on an owed line: not counted as a miss.

## What must not change

A line that ran keeps its proof as today. An old intent is reviewed as today.
