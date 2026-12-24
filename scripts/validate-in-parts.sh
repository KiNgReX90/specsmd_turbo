#!/usr/bin/env bash
# validate-in-parts.sh: what `npm run validate:all` checks, with the vitest run in six parts beside each other.
#
# One test file starts the 192 shipped `.test.cjs` suites one after another. On the shared test machines that alone
# passes the 20 minutes a command gets there, on two busy cores of six. Each part is a filter on the same tests:
# every test whose name does not match a `run-<letter>` suite is in the first part, and the letters a to z are divided
# over the other five without a gap, so a new suite or a new test always falls in exactly one part.
set -u
cd "$(dirname "$0")/../src" || exit 1
FILE=__tests__/unit/inferno/inferno-flow.test.ts
LOGS=$(mktemp -d) || exit 1
trap 'rm -rf "$LOGS"' EXIT

# A test may commit from a hook in a repository that names nobody (aidlc-turbo-sandbox-scripts-push.test.ts does), so a
# machine with no git identity of its own gets one for this run. It stands in the global file, where a repository's own
# identity still wins, and nothing is written to the machine's own config.
if ! git config --global --get user.email > /dev/null; then
  printf '[user]\n\tname = specsmd tests\n\temail = tests@example.invalid\n[include]\n\tpath = %s\n' "$HOME/.gitconfig" > "$LOGS/gitconfig"
  export GIT_CONFIG_GLOBAL="$LOGS/gitconfig"
fi

names=() pids=()
part() { # part <name> <command...>
  local name=$1; shift
  ( "$@" ) > "$LOGS/$name" 2>&1 &
  names+=("$name") pids+=("$!")
}
suites() { npx vitest run "$FILE" -t "flow script suite .*/run-[$1]"; }
rest() {
  local rc=0
  npx vitest run --exclude "$FILE" || rc=1
  npx vitest run "$FILE" -t '^(?!.*flow script suite .*/run-[a-z])' || rc=1
  npm run lint:md || rc=1
  npm run check:webview-bundle || rc=1
  return $rc
}

SECONDS=0
part rest rest
for letters in a-f g-k l-q r s-z; do part "run-$letters" suites "$letters"; done

failed=0
for i in "${!names[@]}"; do
  wait "${pids[$i]}"; rc=$?
  if [ "$rc" -ne 0 ]; then failed=1; echo "=== ${names[$i]}: exit $rc"; cat "$LOGS/${names[$i]}"; fi
  echo "=== ${names[$i]}: exit $rc, known at $SECONDS s"
  grep -E 'Test Files|Tests ' "$LOGS/${names[$i]}"
done
exit $failed
