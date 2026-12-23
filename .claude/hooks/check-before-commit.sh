#!/bin/bash
# PreToolUse hook: runs lint, typecheck and tests, at the same time, before Claude commits.
# Exit code 2 stops the commit and shows Claude what failed.
cd "$CLAUDE_PROJECT_DIR" || exit 2

# The `if` filter in settings.json is approximate: it also lets through commands it cannot read,
# such as long scripts. Only a command with "git … commit" is checked; if in doubt, it is.
node -e '
  const { command } = JSON.parse(require("fs").readFileSync(0, "utf8")).tool_input;
  process.exit(/\bgit\b[^\n;&|]*\bcommit\b/.test(command) ? 0 : 3);
' 2>/dev/null
[ $? -eq 3 ] && exit 0

out=$(mktemp -d) || exit 2
trap 'rm -rf "$out"' EXIT

npm run --silent lint >"$out/lint" 2>&1 &
lint=$!
npm run --silent typecheck >"$out/typecheck" 2>&1 &
typecheck=$!
npm test --silent >"$out/tests" 2>&1 &
tests=$!

failed=0
report() {
  echo "Commit stopped: $1 failed." >&2
  tail -n 60 "$out/$1" >&2
  failed=2
}
wait $lint || report lint
wait $typecheck || report typecheck
wait $tests || report tests
exit $failed
