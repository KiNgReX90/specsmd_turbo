# Handoff: a route folder in brackets is a path, not a pattern

Row 0h6, read at main `80fb9229`. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`. Written on 2027-01-01. A defect, not a new rule: it holds for every intent, old or new, and needs no fence of row 0h3.

## What is wrong

- `exactPath` (`S/run-grant.cjs:115`) refuses any path with `[`, `]`, `{` or `}`, so `run.cjs grant` refuses a SvelteKit, Astro or Next route file such as `src/routes/watch/case/[id]/+page.svelte` ("a grant is one exact path, never a pattern", `:146`).
- Ownership already owns the literal folder: `S/run-owned.cjs` matches `src/[id]/page.ts` to the folder `[id]` (and to `i`), as `run-owned.test.cjs:102` holds. So only the grant refuses.
- `--owns` takes the same path from the item's editable list only because `ownership.editable.includes(entry)` compares the text (`S/run-grant.cjs:123`).

## Evidence, first host

- The report-pages intent, 1 January 2027: `run.cjs grant` refused `src/routes/watch/case/[id]/+page.svelte`. The way round in use: the path goes into the item's editable list in a spec commit, then a fresh `dispatch-log`.
- Every bracket entry in the first host's specs and archive is a route folder: `site/src/pages/buy/[plan].astro` 22 times, `src/routes/watch/case/[id]/...` 16 times. None is a character class.
- The grant's own tests plant no route file.

## How to fix

1. **`exactPath` takes a route file.** A path is exact when it exists on disk as written, or when it holds no `*`, `?` or braces and no bracket in it holds a negation or a range that runs forward, as `classOf` in `S/run-owned.cjs` compiles it. So `[id]`, `[plan]`, `[...rest]`, `[[lang]]` and `[user-id]` are names, and `[a-z]`, `[0-9]` and `[!a-c]` stay patterns. The grant then names that one file, as ownership already reads it.
2. **Ownership stays as it is.** A class with a range or a negation is still a class there, and the tests of `run-owned.test.cjs` stay green unchanged.

## The red tests

In `S/run-grant.test.cjs`:
- `grant` of `src/routes/watch/case/[id]/+page.svelte`: granted. Red today, refused.
- `grant` of a new route file under `[...rest]` or `[[lang]]` that does not exist yet: granted.
- `grant` of `src/*/page.ts` or `src/[a-z]/page.ts`: refused, as today.
- Every test in `run-owned.test.cjs` unchanged and green.
