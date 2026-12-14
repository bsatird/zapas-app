// The only place that decides what the user may access. Everything is open in the MVP;
// monetisation will change these two functions, not the screens.

export const FEATURES = ['training', 'test', 'progress'] as const;

export type Feature = (typeof FEATURES)[number];

export function canUseFeature(_feature: Feature): boolean {
  return true;
}

export function canAccessWord(_wordId: number): boolean {
  return true;
}
