#!/usr/bin/env bash
# Stop hook: block the end of a turn when the TypeScript typecheck fails.
#
# Exits 0 (no opinion) when the check can't or needn't run, so it never traps a
# session: when the hook already blocked once this turn, when dependencies aren't
# installed, and when no TypeScript file differs from HEAD.

input=$(cat)

if [ "$(printf '%s' "$input" | jq -r '.stop_hook_active // false' 2>/dev/null)" = "true" ]; then
  exit 0
fi

cd "${CLAUDE_PROJECT_DIR:-.}" || exit 0

[ -x node_modules/.bin/tsc ] || exit 0

if ! git status --porcelain 2>/dev/null | grep -qE '\.(ts|tsx)$|tsconfig\.json$'; then
  exit 0
fi

if ! output=$(node_modules/.bin/tsc --noEmit 2>&1); then
  {
    echo "Typecheck failed (npm run typecheck). Fix these errors before finishing:"
    echo "$output"
  } >&2
  exit 2
fi

exit 0
