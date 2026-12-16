/**
 * GoogleSignIn 9 pulls in the Swift pod `AppCheckCore`, which imports
 * `GoogleUtilities` and `RecaptchaInterop`. Neither defines a module, so in an
 * app that links pods as static libraries (the Expo default) `pod install`
 * fails with "The following Swift pods cannot yet be integrated as static
 * libraries". Declaring them with modular headers fixes that, and is a no-op
 * for apps that already use frameworks.
 */
export const MODULAR_HEADER_PODS = ['GoogleUtilities', 'RecaptchaInterop'] as const;

const ANCHOR = /^([ \t]*)use_expo_modules!.*$/m;

/**
 * Returns the Podfile with a `:modular_headers => true` declaration for each pod
 * in {@link MODULAR_HEADER_PODS} that the Podfile doesn't already declare,
 * inserted after the first `use_expo_modules!`. Returns `null` when that anchor
 * is missing, so the caller can warn instead of guessing where to write.
 */
export function addModularHeaderPods(podfile: string): string | null {
  const missing = MODULAR_HEADER_PODS.filter(
    (pod) => !new RegExp(`^\\s*pod\\s+['"]${pod}['"]`, 'm').test(podfile)
  );
  if (missing.length === 0) {
    return podfile;
  }
  const match = podfile.match(ANCHOR);
  if (!match) {
    return null;
  }
  const indent = match[1];
  const block = [
    `${indent}# Added by @filipfrlic/expo-google-signin: AppCheckCore (a GoogleSignIn`,
    `${indent}# dependency) needs module maps for these when pods are static libraries.`,
    ...missing.map((pod) => `${indent}pod '${pod}', :modular_headers => true`),
  ].join('\n');
  return podfile.replace(ANCHOR, (line) => `${line}\n${block}`);
}
