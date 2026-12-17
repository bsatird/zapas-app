import { canUseGlass } from './glassState';

const yes = () => true;
const no = () => false;

test('glass needs the design, its API and transparency', () => {
  expect(canUseGlass([yes, yes], false)).toBe(true);
  expect(canUseGlass([no, yes], false)).toBe(false); // before iOS 26
  expect(canUseGlass([yes, no], false)).toBe(false); // an early iOS 26 beta
});

test('no glass with "Reduce Transparency", nor until the system has answered', () => {
  expect(canUseGlass([yes, yes], true)).toBe(false);
  expect(canUseGlass([yes, yes], null)).toBe(false);
});

test('an app without the native module has no glass and does not crash', () => {
  const missing = () => {
    throw new Error("Cannot find native module 'ExpoGlassEffect'");
  };
  expect(canUseGlass([missing, yes], false)).toBe(false);
});
