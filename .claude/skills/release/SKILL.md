---
name: release
description: Cut a release of @filipfrlic/expo-google-signin (version bump, changelog, tag, GitHub release that triggers the npm publish workflow).
disable-model-invocation: true
argument-hint: <x.y.z>
---

# Release $ARGUMENTS

Publishing happens only in CI. `.github/workflows/publish.yml` runs on a published
GitHub release, checks that the tag matches `package.json`, and runs `npm publish`
through npm trusted publishing. Never run `npm publish` locally.

Stop and report if any step fails. Ask before each step marked **confirm**.

1. Preconditions: on `main`, clean working tree, up to date with `origin/main`.
2. `npm run typecheck && npm test` must pass.
3. `npm pack --dry-run` — check that every file that must ship is listed. If
   something is missing, fix the `files` array in `package.json` first.
4. In `CHANGELOG.md`, rename `## [Unreleased]` to `## [$ARGUMENTS] - <today, YYYY-MM-DD>`,
   add a fresh empty `## [Unreleased]` above it, update the compare links at the
   bottom of the file (`[Unreleased]` and a new `[$ARGUMENTS]` entry), and commit:
   `docs(expo-google-signin): roll changelog over to $ARGUMENTS`.
5. `npm version $ARGUMENTS` — the `version` script syncs `android/build.gradle` and
   stages it; npm creates the commit and the `v$ARGUMENTS` tag. Check that
   `android/build.gradle` carries the new version.
6. **confirm** `git push origin main --follow-tags`.
7. **confirm** `gh release create v$ARGUMENTS --title v$ARGUMENTS --notes "<this version's changelog section>"`.
   This triggers the publish workflow, which waits for approval on the `production`
   environment.
8. Report the workflow run URL (`gh run list --workflow publish.yml --limit 1`).
   After it finishes, confirm with `npm view @filipfrlic/expo-google-signin version`.
