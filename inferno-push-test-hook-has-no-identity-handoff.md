# Handoff: a test of the push script commits in a hook without an identity, so the suite is red on a machine that has none

Row 0fc, the AI-DLC Turbo suite, at the tip `fc6d91b7`.

## What is wrong

`src/__tests__/unit/aidlc-turbo/aidlc-turbo-sandbox-scripts-push.test.ts:253`: the pre-receive hook `RACE` calls `git commit-tree` in the bare remote. The test gives its other repositories a name and a mail address, and this one takes the machine's. Without one git refuses, the hook declines the push, and the test reads that as a wrong answer of the script.

## Evidence

Omega, 2026-12-24, the package's suite: 1 red. Alpha, 2026-12-26T10:24Z, that file alone with `HOME` empty and `GIT_CONFIG_GLOBAL=/dev/null`: 11 passed, 1 failed, "Author identity unknown". With the diff 12 of 12.

## How to fix

```diff
--- a/src/__tests__/unit/aidlc-turbo/aidlc-turbo-sandbox-scripts-push.test.ts
+++ b/src/__tests__/unit/aidlc-turbo/aidlc-turbo-sandbox-scripts-push.test.ts
@@ -250,7 +250,7 @@ cat >/dev/null
 touch "$GIT_DIR/raced"
 unset GIT_QUARANTINE_PATH GIT_OBJECT_DIRECTORY GIT_ALTERNATE_OBJECT_DIRECTORIES
 tree=$(git hash-object -w -t tree /dev/null)
-c=$(git commit-tree -p refs/heads/main -m race "$tree")
+c=$(git -c user.name=Race -c user.email=race@example.com commit-tree -p refs/heads/main -m race "$tree")
 git update-ref refs/heads/main "$c"
 `;
 
```
