// When Liquid Glass may be drawn. Without the native module, so that it runs in tests.

/**
 * `checks` ask the system: is there the iOS 26 design, is its API there. They throw in an app
 * without the native module. `reduced` is "Reduce Transparency", null until the system answers.
 */
export function canUseGlass(checks: readonly (() => boolean)[], reduced: boolean | null): boolean {
  if (reduced !== false) return false;
  try {
    return checks.every((check) => check());
  } catch {
    return false;
  }
}
