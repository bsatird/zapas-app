import { canAccessWord, canUseFeature, FEATURES } from '.';

describe('entitlements (MVP: everything is open)', () => {
  it('allows every feature', () => {
    expect(FEATURES.map(canUseFeature)).toEqual(FEATURES.map(() => true));
  });

  it('allows any word, from the first to the last of the planned 5000', () => {
    expect(canAccessWord(1)).toBe(true);
    expect(canAccessWord(5000)).toBe(true);
  });
});
