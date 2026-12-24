# Handoff: a glob that starts with a slash matches nothing and nothing refuses it, so no scope names a root file alone, and a proof scoped that way never goes stale

Row 0df. Met on the first host on 2026-12-14 at the install of `915c1677`, when `review.external` was to bind the inputs of the release binary and nothing else. Read and reproduced on that tip, and again at `1eb4a145` on 2026-12-24.

`S/` below is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`.

## What is wrong

1. **gitignore's way to name a root file matches nothing here.** `globToRegExp` (`S/run-lib.cjs:287-310`) calls its globs gitignore-style. A name with no slash matches at any depth, as it does there. In gitignore a leading slash ties the rest to the root. Here the slash stays in the pattern: `/package.json` becomes `^/package\.json$`, and no path that git lists starts with a slash.
2. **Nothing refuses it.** The config takes every glob that is not blank. A command scoped to `/package.json` keeps its proof when that file changes, so a gate reads it as proven.
3. **The bare name is the only form left, and it binds more than the root file.** A change to any nested file of that name voids the proof.

## Evidence

- Reproduced on Alpha on 2026-12-14 at about 09:59Z in an empty repository, with `finalize_scopes: {"npm test": ["/package.json"]}`. The config is taken. A commit that changes `package.json` leaves `scopeHash` the same, so the old proof still counts. Under `["package.json"]` a commit that changes `site/package.json` alone gives a new hash.
- On the first host, at `8236cc762`, 14 scopes name a root file. Each also binds 13 to 63 nested files that no other glob of the scope names, such as `design/motion/package.json`. `review.external` binds 55 files that are no input of the release binary.
- Three of the 2866 commits on its main since 2026-11-14 changed no other file in the scope and still voided 5 to 9 proofs each, with a `package.json` of the site or of a Worker: `e829c2fab`, `e92fd0ed3` and `eb0e1c09c`.
- None of its globs starts with a slash, so no stale proof counted there.

## How to fix

In `globToRegExp`, a leading slash is dropped and the rest is tied to the root. `/package.json` is then the root file alone, and `/src/**` reads as `src/**`. Every other glob keeps its meaning, so no recorded proof moves. The comment above it names the form.

The same rule goes in a second place. `automaton` (`S/run-standards.cjs:73`) compiles the same globs once more, to find whether a rule file's globs and an item's own globs share a path. Without the change there, a rule file scoped to `/src/**` never reaches an item that owns `src/*.ts`. Both read the pattern through one small helper that drops the leading slash and says whether the glob is tied to the root.

`ownership.editable` keeps refusing a path that starts with a slash (`S/run-owned.cjs`). AI-DLC Turbo has a `globToRegExp` of its own (`src/flows/aidlc-turbo/scripts/lib/tooling-run.cjs:38`), which this row leaves alone.

The test, red today, in `S/run-lib.test.cjs`:

```js
test("a glob that starts with a slash names the root file alone", () => {
  const named = (glob) => ["package.json", "site/package.json"].filter((file) => lib.matchesAny(file, [glob]));
  assert.deepEqual(named("package.json"), ["package.json", "site/package.json"]);
  assert.deepEqual(named("/package.json"), ["package.json"]);
  assert.equal(lib.matchesAny("src/a.ts", ["/src/**"]), true);
});
```

A second one in `S/run-standards.test.cjs`: `overlaps("/src/**", "src/*.ts")` is true, and `overlaps("/src/**", "web/*.ts")` is false. The first is false today (run on Alpha, 2026-12-24).

## Which part is the flow and which the host

The flow's. After the install a host may put a slash before the root files in its scopes, which moves each of those proofs once.

## Until it is built

A host writes the bare name, which binds too much and never too little, and never a leading slash.
