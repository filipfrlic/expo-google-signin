import { ConfigPlugin, WarningAggregator, withInfoPlist, withPodfile } from '@expo/config-plugins';

import { addModularHeaderPods } from './podfile';

type Props = {
  /** Reversed iOS OAuth client ID, e.g. com.googleusercontent.apps.<NUMBER>-<HASH> */
  iosUrlScheme: string;
};

const withModularHeaderPods: ConfigPlugin = (config) =>
  withPodfile(config, (cfg) => {
    const patched = addModularHeaderPods(cfg.modResults.contents);
    if (patched === null) {
      WarningAggregator.addWarningIOS(
        'expo-google-signin',
        "Could not find `use_expo_modules!` in the Podfile, so GoogleUtilities and RecaptchaInterop were not given modular headers. If `pod install` fails on AppCheckCore, add them by hand with `:modular_headers => true`."
      );
      return cfg;
    }
    cfg.modResults.contents = patched;
    return cfg;
  });

const withGoogleSignin: ConfigPlugin<Props> = (config, props) => {
  if (!props || !props.iosUrlScheme) {
    throw new Error('expo-google-signin: iosUrlScheme is required in plugin props');
  }
  config = withModularHeaderPods(config);
  return withInfoPlist(config, (cfg) => {
    const existing = cfg.modResults.CFBundleURLTypes ?? [];
    const alreadyPresent = existing.some((t) =>
      t.CFBundleURLSchemes?.includes(props.iosUrlScheme)
    );
    if (alreadyPresent) {
      return cfg;
    }
    cfg.modResults = {
      ...cfg.modResults,
      CFBundleURLTypes: [...existing, { CFBundleURLSchemes: [props.iosUrlScheme] }],
    };
    return cfg;
  });
};

export default withGoogleSignin;
