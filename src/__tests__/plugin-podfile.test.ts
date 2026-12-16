import { addModularHeaderPods } from '../../plugin/src/podfile';

const PODFILE = `require 'json'

target 'app' do
  use_expo_modules!

  config = use_native_modules!
end
`;

describe('addModularHeaderPods', () => {
  it('declares both pods with modular headers after use_expo_modules!', () => {
    const out = addModularHeaderPods(PODFILE);
    expect(out).toContain("  pod 'GoogleUtilities', :modular_headers => true");
    expect(out).toContain("  pod 'RecaptchaInterop', :modular_headers => true");
    const lines = out!.split('\n');
    const anchor = lines.indexOf('  use_expo_modules!');
    expect(lines.indexOf("  pod 'GoogleUtilities', :modular_headers => true")).toBeGreaterThan(
      anchor
    );
    expect(lines.indexOf('  config = use_native_modules!')).toBeGreaterThan(
      lines.indexOf("  pod 'RecaptchaInterop', :modular_headers => true")
    );
  });

  it('is idempotent', () => {
    const once = addModularHeaderPods(PODFILE)!;
    expect(addModularHeaderPods(once)).toBe(once);
  });

  it('leaves a pod the app already declares alone and adds only the other', () => {
    const custom = PODFILE.replace(
      '  use_expo_modules!',
      "  use_expo_modules!\n  pod 'GoogleUtilities', '~> 8.0'"
    );
    const out = addModularHeaderPods(custom)!;
    expect(out).not.toContain("pod 'GoogleUtilities', :modular_headers => true");
    expect(out).toContain("pod 'RecaptchaInterop', :modular_headers => true");
  });

  it('only patches the first target', () => {
    const two = `${PODFILE}\ntarget 'ext' do\n  use_expo_modules!\nend\n`;
    const out = addModularHeaderPods(two)!;
    expect(out.match(/pod 'GoogleUtilities'/g)).toHaveLength(1);
  });

  it('returns null when use_expo_modules! is missing', () => {
    expect(addModularHeaderPods("target 'app' do\nend\n")).toBeNull();
  });
});
