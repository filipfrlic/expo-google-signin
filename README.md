# @filipfrlic/expo-google-signin

Google Sign-In for Expo. One TypeScript API over three platform implementations:

| Platform | Implementation |
|---|---|
| Android | Credential Manager for ID tokens, `AuthorizationClient` for access tokens |
| iOS | GoogleSignIn SDK 9.x |
| Web | Google Identity Services (One Tap / FedCM, rendered button, OAuth token client) |

Your code never branches on platform: the bundler picks the native or web
implementation. Works with the new architecture.

## Contents

- [Requirements](#requirements)
- [Installation](#installation)
- [Setup](#setup)
- [Quick start](#quick-start)
- [Platform support](#platform-support)
- [API reference](#api-reference)
- [Guides](#guides)
  - [Nonces (Supabase and similar backends)](#nonces-supabase-and-similar-backends)
  - [Web: rendered sign-in button](#web-rendered-sign-in-button)
  - [Scopes and access tokens](#scopes-and-access-tokens)
- [Verifying on your backend](#verifying-on-your-backend)
- [Errors](#errors)
- [Troubleshooting](#troubleshooting)
- [Roadmap](#roadmap)
- [Development](#development)
- [License](#license)

## Requirements

| | Minimum |
|---|---|
| Android | `minSdk` 21, Google Play Services on the device, Java 17 toolchain |
| iOS | iOS 14.0, GoogleSignIn pod `~> 9.0` |
| Web | A browser that can load `https://accounts.google.com/gsi/client` |

The package contains native code, so on Android and iOS it needs a development
build or a prebuilt app — it is not available in Expo Go.

## Installation

```bash
npx expo install @filipfrlic/expo-google-signin
```

## Setup

### 1. Create the OAuth client IDs

In the [Google Cloud Console](https://console.cloud.google.com/apis/credentials):

| Client | Where it goes | Notes |
|---|---|---|
| Web | `configure({ webClientId })` | Required on every platform. Android and iOS pass it to their SDKs as the server client ID, so the ID token's `aud` is the web client ID. That is the one your backend (or Supabase, Firebase, ...) verifies against. |
| iOS | `configure({ iosClientId })`, and reversed as the plugin's `iosUrlScheme` | `iosClientId` can be omitted if a `GoogleService-Info.plist` with a `CLIENT_ID` key is bundled. |
| Android | Not passed to the package | Must still exist in the console, with your app's package name and signing-key SHA-1. |

For Android, register the SHA-1 of every key that may sign your app (debug, EAS
internal, EAS production):

```bash
# debug builds
keytool -list -v -keystore ~/.android/debug.keystore -alias androiddebugkey -storepass android

# EAS builds: run `eas credentials` and view the signing credentials
```

For web, add every page origin you sign in from (for example
`http://localhost:8081` and `https://your-app.com`) to *Authorized JavaScript
origins* on the web client.

### 2. Add the config plugin (iOS)

```json
{
  "plugins": [
    [
      "@filipfrlic/expo-google-signin",
      {
        "iosUrlScheme": "com.googleusercontent.apps.YOUR_IOS_CLIENT_ID_REVERSED"
      }
    ]
  ]
}
```

| Prop | Type | Required | Description |
|---|---|---|---|
| `iosUrlScheme` | `string` | Yes | The reversed iOS client ID (`com.googleusercontent.apps.<NUMBER>-<HASH>`). Added to `CFBundleURLTypes` in `Info.plist`; skipped if already present. |

That is all the plugin does. It throws at prebuild time if `iosUrlScheme` is
missing, so leave the plugin out entirely for an app that does not target iOS.
Plugin changes only take effect after `expo prebuild` / a native rebuild.

### 3. Call `configure`

Once, before any other call:

```ts
import { configure } from '@filipfrlic/expo-google-signin';

configure({
  webClientId: 'YOUR_WEB_CLIENT_ID.apps.googleusercontent.com',
  iosClientId: 'YOUR_IOS_CLIENT_ID.apps.googleusercontent.com',
});
```

On web this also starts loading the Google Identity Services script.

## Quick start

```ts
import {
  configure,
  getCurrentUser,
  signIn,
  signOut,
} from '@filipfrlic/expo-google-signin';

configure({
  webClientId: 'YOUR_WEB_CLIENT_ID.apps.googleusercontent.com',
  // Required on iOS unless a GoogleService-Info.plist is bundled.
  iosClientId: 'YOUR_IOS_CLIENT_ID.apps.googleusercontent.com',
});

const { idToken, user } = await signIn();

const restored = await getCurrentUser(); // null if there is no session to restore

await signOut();
```

> [!IMPORTANT]
> `idToken` is the only signed artifact in that result. `user` is profile data
> for rendering — on Android and web it is decoded from the token's payload
> **without verifying the signature**, which no client can do on its own. Send
> `idToken` to your backend, verify it there, and read identity from the
> verified claims. See [Verifying on your backend](#verifying-on-your-backend).

## Platform support

| Function | Android | iOS | Web |
|---|---|---|---|
| `configure` | Yes | Yes | Yes |
| `signIn` | Yes | Yes | Yes (One Tap / FedCM prompt) |
| `getCurrentUser` | Yes | Yes | Yes (`sessionStorage`) |
| `signOut` | Yes | Yes | Yes |
| `authorize` | Yes | Yes | Yes (popup, needs a user gesture) |
| `renderGoogleSignInButton` | Throws `ERR_UNKNOWN` | Throws `ERR_UNKNOWN` | Yes |

## API reference

Everything is a named export of `@filipfrlic/expo-google-signin`. Every failure
is a [`GoogleSigninError`](#errors) with a stable `code`.

### `configure(options)`

```ts
configure(options: ConfigureOptions): void
```

Stores the client configuration. Synchronous.

| Option | Type | Required | Description |
|---|---|---|---|
| `webClientId` | `string` | Yes | OAuth 2.0 **web** client ID. Used on every platform. |
| `iosClientId` | `string` | No | iOS only; ignored elsewhere. Falls back to `CLIENT_ID` in a bundled `GoogleService-Info.plist`. |
| `hostedDomain` | `string` | No | Restrict sign-in to one Google Workspace domain. See below. |

**Throws** `ERR_NOT_CONFIGURED` if `webClientId` is missing.

**Platform notes**

- **iOS:** if `iosClientId` is omitted and no `GoogleService-Info.plist`
  provides one, `configure` returns without error and the SDK stays
  unconfigured; `signIn`, `getCurrentUser`, and `authorize` then reject with
  `ERR_NOT_CONFIGURED`.
- **Web:** injects the GIS script (once) without waiting for it; `signIn` and
  `authorize` await the load themselves.

**`hostedDomain`**

| | Fresh `signIn` | `getCurrentUser` | `authorize` |
|---|---|---|---|
| Android | Passed to Credential Manager as a filter | Token's `hd` claim re-checked; mismatch resolves `null` | Passed to the authorization request |
| iOS | Passed to the GoogleSignIn SDK | Token's `hd` claim re-checked; mismatch resolves `null` | Signed-in user's `hd` claim checked; mismatch rejects `ERR_NO_CREDENTIAL` |
| Web | GIS does not pre-filter; the returned token's `hd` claim is checked and a mismatch rejects `ERR_NO_CREDENTIAL` | Token's `hd` claim re-checked; mismatch resolves `null` | Passed to the token client as `hd` |

These checks filter the UI; they do not authenticate. Verify `hd` on your
backend too.

### `signIn(options?)`

```ts
signIn(options?: SignInOptions): Promise<SignInResult>
```

Shows the platform's Google sign-in UI and resolves with an ID token and
profile.

| Option | Type | Required | Description |
|---|---|---|---|
| `nonce` | `string` | No | Passed to Google and embedded in the ID token's `nonce` claim. See [Nonces](#nonces-supabase-and-similar-backends). |
| `timeoutMs` | `number` | No | Web only; ignored on Android and iOS. Reject with `ERR_TIMEOUT` if sign-in has not completed after this many milliseconds. No default. The timer also covers a visible prompt sitting unanswered, so use a generous value (30 000 or more). |

**Returns** [`SignInResult`](#types).

**Rejects with**

| Code | When |
|---|---|
| `ERR_NOT_CONFIGURED` | `configure()` was not called (iOS: or no iOS client ID could be resolved) |
| `ERR_SIGN_IN_CANCELLED` | The user dismissed the UI |
| `ERR_NO_CREDENTIAL` | Android: Credential Manager had no Google credential to offer. Web: the returned token is outside `hostedDomain` or already expired |
| `ERR_PLAY_SERVICES_UNAVAILABLE` | Android: Google Play Services is missing or unusable |
| `ERR_NETWORK` | iOS: a network error. Web: the GIS script failed to load |
| `ERR_TIMEOUT` | Web: `timeoutMs` was set and elapsed before sign-in completed |
| `ERR_UNKNOWN` | Anything else, including a web `signIn` displaced by another GIS call |

**Platform notes**

- **Android:** Credential Manager's Sign in with Google flow. Needs a
  foreground activity.
- **iOS:** the GoogleSignIn SDK's sign-in flow, presented from the top view
  controller.
- **Web:** the One Tap / FedCM prompt, with automatic account selection turned
  off. The promise settles when GIS delivers a credential, reports a dismissal,
  or another GIS call takes over. If the browser never shows the prompt — no
  Google session, no FedCM support, an unregistered origin — the package gets
  no signal and the promise stays pending. Pass `timeoutMs` to get an
  `ERR_TIMEOUT` rejection instead, and use
  [`renderGoogleSignInButton`](#web-rendered-sign-in-button) as the primary or
  fallback UI. A successful result is cached in `sessionStorage`.

### `getCurrentUser()`

```ts
getCurrentUser(): Promise<SignInResult | null>
```

Restores an existing session. Resolves `null` when there is none.

On iOS and web this never shows UI. On Android it asks Credential Manager for
accounts that have already signed in to the app, with auto-select enabled:
that is silent when exactly one such account is eligible, but Credential
Manager may show its account sheet otherwise (for example with two previously
authorized accounts, or after a sign-out). It never offers a new account.

**Returns** [`SignInResult`](#types) or `null`.

**Rejects with** `ERR_NOT_CONFIGURED` on Android and iOS if `configure()` was
not called; `ERR_UNKNOWN` for unexpected SDK failures (on Android this includes
having no foreground activity).

**Platform notes**

- **Android:** a silent Credential Manager request limited to accounts that
  have already signed in to this app. It never prompts for a new account.
- **iOS:** `restorePreviousSignIn` from the keychain.
- **Web:** reads the session cached in `sessionStorage`, so it does not survive
  the tab being closed. Only the stored ID token is trusted: `user` is
  re-derived from it on every read, and an entry that is malformed, past its
  `exp` claim, or outside `hostedDomain` is removed and reported as `null`.
  Does not require `configure()`, but without it no `hostedDomain` is applied.
- **All platforms:** a configured `hostedDomain` is re-checked against the
  restored token's `hd` claim; a mismatch resolves `null`.

### `signOut()`

```ts
signOut(): Promise<void>
```

Clears the local session.

**Platform notes**

- **Android:** clears Credential Manager's credential state and the in-memory
  account pin used by `authorize`. Rejects with `ERR_UNKNOWN` if clearing
  fails.
- **iOS:** `GIDSignIn.signOut()`.
- **Web:** clears the `sessionStorage` entry and calls GIS
  `disableAutoSelect()`.

`signOut` does **not** revoke anything. An access token from `authorize()`
stays valid at Google until it expires (about an hour). To kill one
immediately, call Google's `/revoke` endpoint from your backend.

### `authorize(options)`

```ts
authorize(options: AuthorizeOptions): Promise<AuthorizationResult>
```

Requests OAuth scopes and resolves with an access token for calling Google
APIs. See [Scopes and access tokens](#scopes-and-access-tokens) for usage.

| Option | Type | Required | Description |
|---|---|---|---|
| `scopes` | `string[]` | Yes | Scopes as full URLs, e.g. `https://www.googleapis.com/auth/drive.readonly`. Must be non-empty. |

**Returns** [`AuthorizationResult`](#types).

**Rejects with**

| Code | When |
|---|---|
| `ERR_UNKNOWN` | `scopes` is missing or empty; or anything unexpected |
| `ERR_NOT_CONFIGURED` | `configure()` was not called (iOS: or no iOS client ID could be resolved) |
| `ERR_NO_CREDENTIAL` | Android and iOS: no signed-in user. iOS: the signed-in user is outside `hostedDomain`. Android: consent was granted by a different account than the signed-in one |
| `ERR_SIGN_IN_CANCELLED` | The user declined consent or closed the consent UI |
| `ERR_PLAY_SERVICES_UNAVAILABLE` | Android: Google Play Services is missing or unusable |
| `ERR_NETWORK` | iOS: a network error. Web: the GIS script failed to load, or the browser blocked the popup |

### `renderGoogleSignInButton(element, options)`

```ts
renderGoogleSignInButton(element: HTMLElement, options: SignInButtonOptions): () => void
```

**Web only.** Renders Google's styled sign-in button into `element`. Clicking
it runs Google's sign-in and delivers the same `SignInResult` as `signIn()`,
cached the same way. See
[Web: rendered sign-in button](#web-rendered-sign-in-button).

| Option | Type | Required | Description |
|---|---|---|---|
| `onSuccess` | `(result: SignInResult) => void` | Yes | Called when the user signs in. |
| `onError` | `(error: GoogleSigninError) => void` | No | Called on failure: script load error (`ERR_NETWORK`), token outside `hostedDomain` or expired (`ERR_NO_CREDENTIAL`), undecodable token or displacement by another GIS call (`ERR_UNKNOWN`). |
| `nonce` | `string` | No | Same as `signIn`'s `nonce`. |
| `theme` | `'outline' \| 'filled_blue' \| 'filled_black'` | No | GIS default: `outline`. |
| `size` | `'large' \| 'medium' \| 'small'` | No | GIS default: `large`. |
| `text` | `'signin_with' \| 'signup_with' \| 'continue_with' \| 'signin'` | No | GIS default: `signin_with`. |
| `shape` | `'rectangular' \| 'pill' \| 'circle' \| 'square'` | No | GIS default: `rectangular`. |
| `logo_alignment` | `'left' \| 'center'` | No | GIS default: `left`. |
| `width` | `number` | No | Width in pixels (max 400). |

**Returns** an `unmount` function that empties `element` and silences further
callbacks.

**Throws** synchronously: `ERR_NOT_CONFIGURED` on web if `configure()` was not
called; `ERR_UNKNOWN` on Android and iOS, always.

### Types

All of these are exported as types.

```ts
type SignInResult = {
  idToken: string; // OIDC ID token (JWT)
  user: GoogleUser;
};

type GoogleUser = {
  id: string; // the OIDC `sub` claim
  email: string;
  name: string | null;
  givenName: string | null;
  familyName: string | null;
  photo: string | null; // profile picture URL
};

type AuthorizationResult = {
  accessToken: string; // send as `Authorization: Bearer <token>`
  grantedScopes: string[]; // may be a subset of what was requested
  expiresAt: number | null; // epoch milliseconds; always null on Android
};

type ErrorCode =
  | 'ERR_SIGN_IN_CANCELLED'
  | 'ERR_NO_CREDENTIAL'
  | 'ERR_PLAY_SERVICES_UNAVAILABLE'
  | 'ERR_NETWORK'
  | 'ERR_NOT_CONFIGURED'
  | 'ERR_TIMEOUT'
  | 'ERR_UNKNOWN';
```

`ConfigureOptions`, `SignInOptions`, `AuthorizeOptions`, and
`SignInButtonOptions` are the option objects documented above.

Where `GoogleUser` comes from:

| | `id` | Other fields |
|---|---|---|
| Android | `sub` claim decoded from the ID token; falls back to the email if the token cannot be decoded | The Credential Manager credential |
| iOS | `GIDGoogleUser.userID` | The SDK's profile; `photo` is requested at 200px |
| Web | `sub` claim decoded from the ID token | Decoded from the ID token (`email`, `name`, `given_name`, `family_name`, `picture`) |

## Guides

### Nonces (Supabase and similar backends)

Some backends require a nonce: you pass the **hashed** nonce to `signIn` and
the **raw** nonce to the backend, which hashes it and compares against the ID
token's `nonce` claim.

```ts
import { sha256 } from 'js-sha256';
import { signIn } from '@filipfrlic/expo-google-signin';

const rawNonce = generateRandomString(); // your own cryptographically random string
const hashedNonce = sha256(rawNonce);

const { idToken } = await signIn({ nonce: hashedNonce });

await supabase.auth.signInWithIdToken({
  provider: 'google',
  token: idToken,
  nonce: rawNonce,
});
```

### Web: rendered sign-in button

On web, `signIn()` relies on the One Tap / FedCM prompt, which the browser may
never show: the user has no Google session, the browser has no FedCM support
(Firefox and Safari at the time of writing), or GIS is throttling repeat
prompts. The rendered button does not have those limits — clicking it opens
Google's own sign-in, including login if needed. Most web apps should render
the button as the primary sign-in UI and treat One Tap as an optional fast
path.

```tsx
import { useEffect, useRef } from 'react';
import { renderGoogleSignInButton } from '@filipfrlic/expo-google-signin';

// Web-only component (e.g. GoogleButton.web.tsx). Call configure() before it mounts.
export function GoogleButton() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ref.current) return;
    return renderGoogleSignInButton(ref.current, {
      onSuccess: ({ idToken }) => {
        // hand idToken to your backend
      },
      onError: (e) => console.warn(e.code, e.message),
      theme: 'outline',
      size: 'large',
    });
  }, []);

  return <div ref={ref} />;
}
```

The returned `unmount` function drops straight into `useEffect`'s cleanup slot.

**One GIS consumer per page.** Google Identity Services keeps a single global
sign-in configuration, so a rendered button and an in-flight `signIn()` cannot
coexist. Whichever starts last takes over; the other receives `ERR_UNKNOWN`
(through `onError`, or as a rejected promise) instead of waiting forever. Pick
one per screen.

### Scopes and access tokens

`signIn()` gives you an ID token, which proves *who* the user is. To call
Google APIs on their behalf — Drive, Calendar, Gmail — you need an **access
token** with explicit scopes. That is `authorize()`:

```ts
import { authorize } from '@filipfrlic/expo-google-signin';

const DRIVE = 'https://www.googleapis.com/auth/drive.readonly';

const { accessToken, grantedScopes, expiresAt } = await authorize({
  scopes: [DRIVE],
});

await fetch('https://www.googleapis.com/drive/v3/files', {
  headers: { Authorization: `Bearer ${accessToken}` },
});
```

Scopes are full URLs, exactly as they appear in
[Google's OAuth scope list](https://developers.google.com/identity/protocols/oauth2/scopes).

Three things to get right:

- **Sign in first.** On Android and iOS, `authorize()` rejects with
  `ERR_NO_CREDENTIAL` when there is no signed-in user to pin consent to. Web
  does not enforce this, but only a signed-in session gives the popup an
  account hint.
- **On web, call it from a click handler.** It opens a popup, and browsers
  block popups that do not originate from a user gesture. A blocked popup
  rejects with `ERR_NETWORK`. Do not call it on page load or in a `useEffect`.
- **Check `grantedScopes`.** Google supports granular consent — users can
  approve some scopes and refuse others — so a resolved promise does not mean
  you got everything you asked for.

```ts
const { grantedScopes } = await authorize({ scopes: [DRIVE, CALENDAR] });

if (!grantedScopes.includes(CALENDAR)) {
  // user approved Drive only — degrade gracefully
}
```

#### Token expiry

`expiresAt` is epoch milliseconds, or `null` when the platform does not report
one. **On Android it is always `null`** — its `AuthorizationResult` exposes no
expiry — so treat `null` as "unknown" and re-authorize when an API call returns
401.

The package holds no access-token state. When a token expires, call
`authorize()` again: Android and iOS resolve without UI once the scopes are
already granted, and web opens the popup again.

```ts
let { accessToken, expiresAt } = await authorize({ scopes: [DRIVE] });

// later
if (expiresAt === null || Date.now() >= expiresAt) {
  ({ accessToken, expiresAt } = await authorize({ scopes: [DRIVE] }));
}
```

#### Why `authorize` is separate from `signIn`

On two of the three platforms, access tokens come from a different API than ID
tokens:

| | Source | Consent UI |
|---|---|---|
| Android | `AuthorizationClient` (Credential Manager issues ID tokens only) | Only when Google requires consent |
| iOS | `addScopes` on the GoogleSignIn SDK's current user | Only for scopes not already granted |
| Web | `google.accounts.oauth2` token client | Popup on every call |

**Web has no refresh token.** The browser flow is the OAuth implicit grant,
which returns an access token and nothing else. Every renewal is another popup
needing another user gesture. If your web app needs unattended Google API
access, do it from your backend rather than from the browser.

#### Which account granted the token

The result carries no account, so on a device with several Google accounts the
consent screen must not drift to a different account than the one `signIn()`
returned.

- **iOS** adds scopes to the current user (restoring the previous sign-in from
  the keychain if needed).
- **Android** pins the request to the signed-in account and, when the result
  reports which account granted, rejects with `ERR_NO_CREDENTIAL` on a
  mismatch. The pin is held in memory, so after a process restart
  `authorize()` recovers the account from Credential Manager (usually without
  UI; see [`getCurrentUser`](#getcurrentuser) for when a sheet can appear) and
  rejects with `ERR_NO_CREDENTIAL` if it cannot. Calling `signIn()` or
  `getCurrentUser()` first makes that path moot.

> [!WARNING]
> **Web cannot make this guarantee.** The signed-in email is passed as GIS
> `login_hint`, which is only a hint: the user can still switch accounts inside
> the popup, and the token response carries no account, so the browser cannot
> report which one granted. If your app cares — anything that writes to a
> user's Drive, reads their Gmail, or attributes data to an identity — confirm
> it server-side: call Google's `tokeninfo`/`userinfo` endpoint with the access
> token and compare its `sub` to the verified ID token's `sub`.

## Verifying on your backend

Everything this package hands you is client-side, so treat it that way. The
`user` object, the `hostedDomain` gate, and the web `exp` check are
conveniences for rendering and for keeping obviously unusable sessions out of
your UI. A client can decode a JWT but cannot verify one, and anything running
on the user's device or browser can be changed by whoever holds it.

The single thing worth trusting is `idToken`, and only after your backend
verifies it:

1. Verify the signature against
   [Google's public keys](https://www.googleapis.com/oauth2/v3/certs). Use a
   library — `google-auth-library`, `google-auth`, or your provider's built-in
   verifier.
2. Check `aud` is your web client ID and `iss` is `accounts.google.com` or
   `https://accounts.google.com`.
3. Check `exp` has not passed.
4. If you use `hostedDomain`, check the `hd` claim.
5. Read the user's identity from the **verified claims** (`sub`, `email`), not
   from whatever the client sent alongside the token.

If you hand `idToken` to Supabase, Firebase, or Auth0, they do this for you.
Only roll it yourself if you own the backend.

## Errors

Every error thrown or rejected by this package is a `GoogleSigninError` with a
`code` (an `ErrorCode`) and a `message`. Branch on `code`; the `message` is for
logs and is not stable.

| Code | Meaning | Android | iOS | Web |
|---|---|---|---|---|
| `ERR_SIGN_IN_CANCELLED` | The user dismissed the sign-in UI, declined consent, or closed the consent popup | Yes | Yes | Yes |
| `ERR_NO_CREDENTIAL` | No usable account or session: nothing to sign in with, `authorize()` without a signed-in user, a `hostedDomain` mismatch, an expired ID token, or consent granted by the wrong account | Yes | Yes | Yes |
| `ERR_PLAY_SERVICES_UNAVAILABLE` | Google Play Services is missing or unusable | Yes | No | No |
| `ERR_NETWORK` | iOS: a network error from the SDK. Web: the GIS script failed to load, or the `authorize()` popup was blocked | No | Yes | Yes |
| `ERR_NOT_CONFIGURED` | `configure()` was not called, was called without `webClientId`, or (iOS) no iOS client ID could be resolved | Yes | Yes | Yes |
| `ERR_TIMEOUT` | `signIn({ timeoutMs })` did not complete in time | No | No | Yes |
| `ERR_UNKNOWN` | Anything else, including: empty `scopes`, `renderGoogleSignInButton` on native, a web sign-in displaced by another GIS call, no foreground activity or view controller | Yes | Yes | Yes |

An error with an unrecognized code is reported as `ERR_UNKNOWN`.

```ts
import { signIn, type ErrorCode } from '@filipfrlic/expo-google-signin';

try {
  await signIn();
} catch (e) {
  const code = (e as { code?: ErrorCode }).code;
  if (code === 'ERR_SIGN_IN_CANCELLED') return;
  // ...
}
```

Always check `error.code`. Do not use `instanceof GoogleSigninError`: bundlers
and hot reload can load the module more than once, and the check then fails for
errors that did come from this package.

## Troubleshooting

### Web: the prompt never shows up

Under FedCM, the browser handles most of this in its own UI and the package
gets no error to report. Common causes:

- **Origin not registered.** Add every page origin to *Authorized JavaScript
  origins* on your web OAuth client. GIS logs an error in the console.
- **No Google session in the browser.** The prompt does not offer a login
  form. Use [`renderGoogleSignInButton`](#web-rendered-sign-in-button).
- **No FedCM support in the browser.** Use `renderGoogleSignInButton`.
- **Throttling.** GIS rate-limits repeat prompts after a user dismisses them.
- **CSP blocking the script.** If your `script-src` is locked down, allow
  `https://accounts.google.com`. A blocked script surfaces as `ERR_NETWORK`.

### Android: `signIn()` rejects with `ERR_NO_CREDENTIAL` every time

Credential Manager had no credential to offer for your app. The usual cause is
that the signing key's SHA-1 is not registered against your Android OAuth
client. Re-check with `keytool` (see
[Setup](#1-create-the-oauth-client-ids)) and add a fingerprint for every key
that may sign builds.

### iOS: the Google sheet opens then immediately closes

`iosUrlScheme` is missing or wrong. Confirm the plugin block uses the
*reversed* iOS client ID (`com.googleusercontent.apps.<NUMBER>-<HASH>`), then
rebuild the app — config plugin changes need `expo prebuild` / a native
rebuild.

### iOS: `ERR_NOT_CONFIGURED` even though `configure()` was called

No iOS client ID was resolved. Pass `iosClientId`, or bundle a
`GoogleService-Info.plist` that contains `CLIENT_ID`.

### `instanceof GoogleSigninError` is `false` for an error from this package

Expected when the module is loaded more than once. Branch on `error.code` — see
[Errors](#errors).

## Roadmap

- Server auth code for offline access

## Development

```bash
npm install           # also compiles the config plugin via `prepare`
npm test              # jest
npm run typecheck     # tsc --noEmit
npm run build:plugin  # compile plugin/src -> plugin/build
```

Native Android and iOS code has no automated coverage — CI runs the TypeScript
suite only, so changes under `android/src` or `ios/` need a manual build
against a real app.

Released versions are listed in [CHANGELOG.md](CHANGELOG.md).

## License

MIT © Filip Frlic
