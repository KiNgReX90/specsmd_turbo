# Handoff: the frontier's wiring check counts no provider in an intent the consumer depends on, so a consumer of what its prerequisite provides is refused at plan time and again after that intent ships, and the plan leaves it out of the check

Row 0dl. Met on the first host by the planner of its first-update triage on Alpha on 2026-12-16, in plan commit `b3d3c7250` on `direct/plan-first-update`, on the build at `915c1677` (0.1.85), whose `S/run-wiring.cjs` and `S/run-frontier.cjs` the tip holds byte for byte. Reproduced on Alpha on 2026-12-16 at 04:37Z on that build and on this branch's tip `6fd54228`, with the script below.

`S/` below is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`.

## What is wrong

1. **The check counts two kinds of provider, and a prerequisite intent is neither.** `wiringErrors` (`S/run-wiring.cjs:92-118`) counts a consumed entry as wired when an item of the same intent provides it (`:94-99`, over `all`, which `S/run-frontier.cjs:158` fills with the intent's open items and `completedManifests`, `:114-122`, the same intent's completed ones), or when the host registry names it (`:106-113`). No line reads an intent that the consumer's intent names under `depends_on_intents`. Yet the claim refuses the consumer's intent until each such intent is complete (`DEPENDS_UNMET`, `S/state-transition.cjs:277-283`), so the provider is on the base before any builder of the consumer starts.
2. **The planner's own gate meets it first, and its own rule asks for the edge.** The planner reports done only when `run.cjs frontier <id>` exits 0 for every intent it wrote (`agents/planner/agent.md:188`). At plan time the prerequisite is pending, so its provider stands in no tree and no registry. The planner's rule asks for exactly this edge: "A file shared with a pending intent is an intent-level `depends_on_intents` edge only when the later intent calls, tests, extends or rewrites what the earlier adds" (`agents/planner/agent.md:166`). A planner that follows the rule and declares the consumer cannot pass its gate. `consumes:` is optional (`agents/planner/agent.md:131`), so the planner leaves the consumer out. With it go the frontier's producer check and the `seam` the contract asks of every event or command consumer (`S/run-wiring.cjs:63-65`).
3. **The archive frees the edge before the consumer runs.** The orchestrator closes and archives an intent in one step before its ship (`agents/orchestrator/agent.md:115`). `archive-intent` takes the archived id out of every remaining intent's `depends_on_intents` (`freeDependencies`, `S/state-archive.cjs:69-71`, called at `:284`) and leaves only a sentence in that intent's comment (`noteFreedDependencies`, `:84-118`, called at `:286`). A dependent can be claimed only after that step, so at its frontier the edge is always gone. A fix that counts only `depends_on_intents`, the form the planner proposed, passes the planner's gate and still refuses the same consumer at its run (state C below).
4. **The refusal's two ways out are untrue here.** It says "Add it to the provides of the item that builds it, or name the registering file under wiring.event in the config" (`S/run-wiring.cjs:114-117`). The item that builds it is in the other intent and already provides it. A registry is one file per kind (`validateWiring`, `:33-40`), and the first host declares its seven event names in seven files (below), so no `wiring.event` block can register them. At plan time no registry holds a name the prerequisite has not built yet, so a host with a one-file registry meets the same refusal there. The contract reviewer's wiring point reads the same two places: "every one it consumes has a producer, in this intent or in the registry the host config names under `wiring:`" (`agents/reviewer/agent.md:24`, and `commands/inferno-reviewer.md:26`).

## Evidence

**The plan.** Two intents of the plan, both in the ledger of `b3d3c7250`. Item `mlr-a-due-licence-is-rechecked-every-hour-and-when-the-window-comes-back` of intent `a-maintain-licence-is-rechecked-every-hour-and-a-pack-for-a-later-app-asks-for-an-update` declares, at its spec's lines 131-133:

```yaml
provides:
    - kind: event
      name: licence:changed
```

Intent `the-window-draws-a-background-licence-check-and-says-what-ending-means` names that intent under `depends_on_intents`, "because the window re-reads on its licence:changed". Its item `wdl-the-window-draws-the-licence-a-background-check-answered` makes the window listen to the event, and its Technical Notes say at line 128: "It is not under `consumes:`, because the wiring check counts providers inside one intent; the intent edge on `a-maintain-licence-is-rechecked-every-hour-and-a-pack-for-a-later-app-asks-for-an-update` puts the provider on main first." Both were one licence intent until the planner split them the same night, so that the Rust half waits on no readiness edge of the window half.

**The planner's run**, its transcript on Alpha. At 03:55:19Z it wrote the item with the entry:

```yaml
consumes:
    - kind: event
      name: licence:changed
      seam: integration/licence-tray.test.mjs
```

After the split its note at 04:04:44Z asked whether the check accepts a provider in another intent. It read `wiringErrors` and the host's `wiring:` block at 04:05:04Z and 04:05:08Z, took the entry out at 04:07:30Z, and wrote its FLOW line at 04:11:18Z: "run-wiring.cjs:92-118 counts a provider only inside one intent, so 10 cannot declare the licence:changed event 9 provides; fix: count the provides of depends_on_intents." It never ran the frontier with the entry.

**The host.** Its `wiring:` block holds `command` alone (`.specs-inferno/config.yaml:93-97`). Its seven event names are declared one to a file, each beside its emitter: `src-tauri/src/advisories/mod.rs:23`, `src-tauri/src/rule_updates/mod.rs:20`, `src-tauri/src/shell/exit.rs:12`, `src-tauri/src/shell/motion/span.rs:59`, `src-tauri/src/shell/watch.rs:55`, `src-tauri/src/shell/watch_notifications/actions.rs:39`, `src-tauri/src/storage/record_observer.rs:25`. Over the host's specs at the plan commit, 29 items declare `consumes:` (28 commands, 1 table) and none an event. 20 declare `provides:`, one of them the event above. Its ledger on main carries 13 sentences "Prerequisite <id> completed; record moved to archive/state.yaml on <date>.", each an edge the archive freed.

**The reproduction.** On Alpha on 2026-12-16 at 04:37:10Z, with `node - <S> < repro.txt` on the installed `S/` of the host's main (`915c1677`) and on `git archive` of this branch at `6fd54228`. Both print the same:

```
A alpha pending (plan time, the planner gate): exit 2: INVALID c-window: consumes event licence:changed: no item in beta provides it and no wiring.event file is configured to register it. Add it to the provides of the item that builds it, or name the registering file under wiring.event in the config
B alpha completed in the live ledger: exit 2: INVALID c-window: consumes event licence:changed: no item in beta provides it and no wiring.event file is configured to register it. Add it to the provides of the item that builds it, or name the registering file under wiring.event in the config
C archive-intent alpha: exit 0; beta depends_on_intents: []; note: Prerequisite alpha completed; record moved to archive/state.yaml on 2026-12-16.; provider spec in archive: true
C alpha archived, frontier beta: exit 2: INVALID c-window: consumes event licence:changed: no item in beta provides it and no wiring.event file is configured to register it. Add it to the provides of the item that builds it, or name the registering file under wiring.event in the config
D no consumes entry (the plan as written): exit 0: ready c-window low behavior cheap
E control, an item of beta provides it: exit 0: ready c-window low behavior cheap | ready p-evt-here low behavior cheap
```

The script, `repro.txt`, run as `node - <S> < repro.txt` with `SCRATCH` set to a folder for its trees:

```js
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawnSync, execFileSync } = require('node:child_process');

const S = process.argv[2];
const RUN = path.join(S, 'run.cjs');
const TRANSITION = path.join(S, 'state-transition.cjs');

function intent(id, status, deps, items) {
  const depLines = deps.length ? `\n${deps.map((d) => `      - ${d}`).join('\n')}` : ' []';
  return `  - id: ${id}
    title: "${id}"
    status: ${status}
    base_branch: main
    depends_on_intents:${depLines}
    comment: |
      The ${id} intent.
    work_items:
${items}`;
}

function ledgerItem(id, status) {
  const done = status === 'completed' ? '\n        integrated_sha: abc1234\n        review: clean' : '';
  return `      - id: ${id}
        title: "${id}"
        kind: behavior
        complexity: low
        status: ${status}${done}
        depends_on: []
`;
}

function spec(id, intentId, wiring) {
  return `---
id: ${id}
title: "${id}"
intent: ${intentId}
kind: behavior
complexity: low
status: pending
depends_on: []
---

# Work Item: ${id}

## Description

The window re-reads the licence when the backend says it changed.

## Execution Manifest

context:
  required:
    - path: src/round.ts
      reason: target
  patterns:
    - path: src/round.ts
      reason: pattern
  tests:
    - path: src/round.test.ts
      reason: test
ownership:
  editable:
    - src/${id}.ts
${wiring}
## Technical Notes

(none)
`;
}

const PROVIDES = 'provides:\n  - kind: event\n    name: licence:changed\n';
const CONSUMES = 'consumes:\n  - kind: event\n    name: licence:changed\n    seam: integration/licence-tray.test.mjs\n';

function tree({ alpha, alphaItem, consumes = CONSUMES, inIntent = false }) {
  const dir = fs.mkdtempSync(path.join(process.env.SCRATCH || os.tmpdir(), 'wiring-'));
  const root = path.join(dir, 'app');
  const write = (rel, body) => {
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    fs.writeFileSync(path.join(root, rel), body);
  };
  write('src/round.ts', 'export const round = 1;\n');
  write('src/round.test.ts', 'round;\n');
  const betaItems = ledgerItem('c-window', 'pending') + (inIntent ? ledgerItem('p-evt-here', 'pending') : '');
  write('.specs-inferno/state.yaml', `project:\n  name: demo\nintents:\n${intent('alpha', alpha, [], ledgerItem('p-evt', alphaItem))}${intent('beta', 'pending', ['alpha'], betaItems)}`);
  write('.specs-inferno/intents/alpha/work-items/p-evt.md', spec('p-evt', 'alpha', PROVIDES));
  write('.specs-inferno/intents/beta/work-items/c-window.md', spec('c-window', 'beta', consumes));
  if (inIntent) write('.specs-inferno/intents/beta/work-items/p-evt-here.md', spec('p-evt-here', 'beta', PROVIDES));
  const git = (args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  git(['init', '-q', '-b', 'main', '.']);
  git(['config', 'user.email', 'test@example.com']);
  git(['config', 'user.name', 'Test']);
  git(['add', '-A']);
  git(['commit', '-qm', 'init']);
  return { dir, root };
}

function node(tree, file, args) {
  const result = spawnSync(process.execPath, [file, ...args], {
    cwd: tree.root,
    encoding: 'utf8',
    env: { ...process.env, CLAUDE_BUILD_WRAPPED: '1', XDG_CACHE_HOME: path.join(tree.dir, 'cache') },
  });
  return { code: result.status, out: `${result.stdout || ''}${result.stderr || ''}` };
}

function frontierBeta(tree) {
  const r = node(tree, RUN, ['frontier', 'beta', '--tree', tree.root]);
  const lines = r.out.split('\n').filter((l) => /INVALID|ready|FINDING|ERROR/.test(l));
  return `exit ${r.code}: ${lines.join(' | ')}`;
}

const cases = [];
let t = tree({ alpha: 'pending', alphaItem: 'pending' });
cases.push(['A alpha pending (plan time, the planner gate)', frontierBeta(t)]);
t = tree({ alpha: 'completed', alphaItem: 'completed' });
cases.push(['B alpha completed in the live ledger', frontierBeta(t)]);
const archived = node(t, TRANSITION, ['archive-intent', '--intent', 'alpha']);
const ledger = fs.readFileSync(path.join(t.root, '.specs-inferno/state.yaml'), 'utf8');
const deps = /- id: beta[\s\S]*?depends_on_intents:(.*)/.exec(ledger);
const note = /Prerequisite alpha completed[^\n]*/.exec(ledger);
const moved = fs.existsSync(path.join(t.root, '.specs-inferno/archive/intents/alpha/work-items/p-evt.md'));
cases.push(['C archive-intent alpha', `exit ${archived.code}; beta depends_on_intents:${deps ? deps[1] : '?'}; note: ${note ? note[0] : 'none'}; provider spec in archive: ${moved}`]);
cases.push(['C alpha archived, frontier beta', frontierBeta(t)]);
t = tree({ alpha: 'pending', alphaItem: 'pending', consumes: '' });
cases.push(['D no consumes entry (the plan as written)', frontierBeta(t)]);
t = tree({ alpha: 'pending', alphaItem: 'pending', inIntent: true });
cases.push(['E control, an item of beta provides it', frontierBeta(t)]);
for (const [name, result] of cases) console.log(`${name}: ${result}`);
```

## Hours

About 3 min of the planner's run on Alpha on 2026-12-16, 04:04:44Z to 04:07:30Z, off any build's critical path. The cost is in the proof: the window's listener stands outside the frontier's producer check and outside the seam rule, and every plan that splits a provider from its consumer meets the same. No hours are measured yet for the contract reviewer's wiring point, which reads the same two places and can raise a finding on a producer the base already holds.

## How to fix

1. **Count the prerequisites.** `wiringErrors` takes a third set of providers: the `provides:` of every item that is not deferred, of each intent the consumer's intent depends on, read from `.specs-inferno/intents/<id>/work-items/` or, for an archived one, from `archive/intents/<id>/work-items/`. `S/run-frontier.cjs:158` passes them beside `completedManifests`. A prerequisite's own prerequisites count too, since each is complete before the one after it can be claimed. An intent that is no prerequisite never counts, since nothing orders its landing first. A deferred item is left out because it lands nothing: its intent closes without it, and `defer-item` writes `status: deferred` into the spec's front matter, so the reader sees it there after the archive too. `readItemSpec` already finds a spec in the archive.
2. **The archive keeps the edge it frees.** Where `freeDependencies` drops an archived id (`S/state-archive.cjs:69-71`, called at `:284`), the same edit writes that id under `shipped_prerequisites:` of the same intent, a list the claim and `select` never read. `S/state-lists.cjs` has no function that adds an entry to a list, so this row adds one, which also writes the key when the entry has none. `recoverArchive` runs the archive's edits again after a stop halfway, so adding an id that stands there already changes nothing. `readLedger` reads it beside `depends_on_intents` (`S/run-lib.cjs:238`), and step 1 reads both lists. The sentence `noteFreedDependencies` writes stays.
3. **The refusal and the reviewer name the edge.** The refusal reads `no item in <intent> or in an intent it depends on provides it`, and its way out names `depends_on_intents` beside the two it has. The docstrings at `S/run-wiring.cjs:8-9` and `:89-90`, the `wiring:` comment at `agents/orchestrator/config.example.yaml:95`, and the contract reviewer's wiring point (`agents/reviewer/agent.md:24`, `commands/inferno-reviewer.md:26`) say "in this intent, in an intent it depends on, or in the registry". Three assertions pin the refusal's first half, "no item in alpha provides it" (`S/run-wiring.test.cjs:120`, `:133`, `:185`), and change with it. No Codex text holds the reviewer's wiring point.

Tests: in `S/run-wiring.test.cjs`, two intents. Alpha's item provides `event licence:changed`, beta names alpha under `depends_on_intents`, and beta's item consumes the event with a seam. `frontier beta` exits 0 and prints `ready c-window` with alpha pending, with alpha completed, and after `state-transition.cjs archive-intent --intent alpha`, when beta's `depends_on_intents` reads `[]` and its `shipped_prerequisites` reads `[alpha]`. It still exits 2 with the refusal when alpha is no prerequisite of beta, and when alpha provides the name as a command. The archive's own test asserts the `shipped_prerequisites` line beside its sentence. The script above is the shape, and its states A to C turn from exit 2 to exit 0.

Not in this row: a consumer of a command or event that an intent shipped long ago has no edge to name, since a planner never points one at a completed intent (`agents/planner/agent.md:166`), so it stays the registry's.

## What it meets

- **Row 0bp** also edits what `archive-intent` leaves behind. Both are one work item: the same function, the same recovery and the same test file.
- **Row 0bk** gives the planner a `builds_on:` for such an edge. It changes no provider here, and may come before or after.

What must not change: an intent that names no prerequisite is refused as today, and a `consumes:` entry still needs its `seam`. The check says yes in one more case, a provider in a prerequisite intent. That case stays held, since the claim refuses the consumer until the prerequisite is complete, and the consumer's seam test drives the real producer.

## Which part is the flow and which the host

All of it is the flow's. The host keeps each event name beside its emitter, an ordinary layout that no one-file registry can read, and its plans are written by the flow's planner.

## Until it is built

A planner leaves a consumer of a prerequisite intent's command or event out of `consumes:` and says so in the item's Technical Notes, with the provider's item, its intent and the emitter's path, and keeps the test that crosses the bridge among the item's criteria. The session of that intent, after its claim and before its first `frontier`, runs the two reads the check would have made. The provider's spec under `.specs-inferno/archive/intents/<intent>/work-items/` (or under `.specs-inferno/intents/` before its archive) shows the `provides:` entry, and `git grep -n '<name>' -- <the producer's tree>` on the claimed tree names the line that declares or emits it. When either shows nothing, the session dispatches nothing and sends the plan back. It answers a reviewer's wiring finding on that name with those two outputs and the Technical Notes line. It never adds a `provides:` entry to an item that does not build the name, and never a `wiring.<kind>` block that names one file for a kind its host spreads over many.
