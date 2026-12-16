---
paths:
  - "android/**"
  - "ios/**"
  - "plugin/**"
  - "expo-module.config.json"
---

# Native and config-plugin changes

- Android and iOS source is real native code. `npm test` and `npm run typecheck` do
  not exercise it. The `Native build` workflow (`.github/workflows/native.yml`)
  compiles both platforms inside a throwaway Expo app; it proves the code builds,
  not that sign-in works. Behaviour changes still need a manual run on a device.
- Both platforms must keep returning the same `SignInResult` shape. On Android the
  `id` field is decoded from the ID token's `sub` claim, falling back to email.
- Android gets ID tokens from Credential Manager and access tokens from
  `AuthorizationClient`, which may deliver a second consent UI as a `PendingIntent`.
  Keep the `OnActivityResult` handler and the `pendingAuthorize` field in step.
- Every native error must reach JS with a code that exists in the `ErrorCode` union
  (`src/types.ts`) and `KNOWN_CODES` (`src/errors.ts`).
- The config plugin (`plugin/src/withGoogleSignin.ts`) adds the reversed iOS
  client ID to `CFBundleURLTypes` and declares `GoogleUtilities` and
  `RecaptchaInterop` with modular headers in the Podfile (`plugin/src/podfile.ts`);
  without that, `pod install` fails on `AppCheckCore` in a default Expo app. Plugin changes need a prebuild / native rebuild to
  take effect; a JS reload won't pick them up. Run `npm run build:plugin` after
  editing it.
- `android/build.gradle`'s `version` is written by `scripts/sync-gradle-version.js`
  during `npm version`. Don't edit it by hand.
