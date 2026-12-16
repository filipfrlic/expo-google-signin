# AGENTS.md

Guidance for working in this repo.

## What this is

`@filipfrlic/expo-google-signin` — a Google Sign-In package for Expo. One TypeScript
API (`configure`, `signIn`, `signOut`, `getCurrentUser`, `renderGoogleSignInButton`)
over three platform implementations: Credential Manager on Android, the GoogleSignIn
SDK 9.x on iOS, and Google Identity Services on web.

## Commands

```bash
npm test              # jest
npm run typecheck     # tsc --noEmit
npm run build:plugin  # compile plugin/src -> plugin/build (also runs via `prepare`)
```

## Architecture

**Platform resolution.** `src/index.ts` imports from `./ExpoGoogleSigninModule` and
never branches on platform. Metro and webpack pick the file:

- `src/ExpoGoogleSigninModule.ts` — native, `requireNativeModule('ExpoGoogleSignin')`
- `src/ExpoGoogleSigninModule.web.ts` — web, pure JS over GIS

Anything added to one must be added to the other, even if the other only throws.
`renderGoogleSignInButton` is the existing example: real on web, throws
`ERR_UNKNOWN` on native so the import never dangles.

**Web helpers** live in `src/web/` — `loadGis` (script injection, idempotent),
`storage` (`sessionStorage` cache with an `exp` check), `decodeIdToken` (base64url
JWT payload decode), `tokenClient` (access tokens). Keep them dependency-free and
independently testable.

**ID tokens and access tokens come from different APIs.** Only iOS issues both
from one SDK. Android gets ID tokens from Credential Manager and access tokens
from `AuthorizationClient` (play-services-auth), which may need a second consent
UI delivered as a `PendingIntent` — hence the `OnActivityResult` handler and the
`pendingAuthorize` field in the Android module. Web gets ID tokens from
`google.accounts.id` and access tokens from `google.accounts.oauth2`, a separate
namespace whose popup requires a user gesture. This asymmetry is why `authorize()`
is its own function rather than an option on `signIn()`; don't "simplify" it back
into one call.

**Errors.** Everything thrown crosses `mapNativeError` and surfaces as
`GoogleSigninError` with a stable `code`. Adding a code means updating both the
`ErrorCode` union in `src/types.ts` and `KNOWN_CODES` in `src/errors.ts` — the
exhaustiveness assertion in `errors.ts` fails the typecheck if you forget.

Consumers are told to branch on `error.code`, never `instanceof`, because Metro
bundles and hot reload can produce multiple module realms. Don't document
`instanceof` as a supported check.

## Native

Android and iOS source has no test coverage in the TypeScript suite; changes to
`android/src` or `ios/` need a real build. The rules for native and config-plugin
work are in `.claude/rules/native.md` — read it before touching `android/`, `ios/`
or `plugin/`.

## Releases

Publishing is CI-only: `.github/workflows/publish.yml` runs `npm publish` on a
GitHub release. Never run `npm publish` by hand. The full release procedure is in
`.claude/skills/release/SKILL.md`.

When adding files that must ship, update the `files` array in `package.json` — 0.2.1
was a patch release solely because `src/web/*.ts` was missing from the tarball.
Verify with `npm pack --dry-run`.

Update `CHANGELOG.md` under `## [Unreleased]` as changes land.

## Conventions

- Commits: `type(expo-google-signin): summary`
- Design specs and plans live in `docs/superpowers/`
- Tests are colocated in `src/__tests__/`; web suites share the GIS mock harness in
  `src/__tests__/helpers/gisHarness.ts`
