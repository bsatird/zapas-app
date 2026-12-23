import { barSpace } from './barSpace';

const web = { gap: 4, grab: 8 };
const native = { gap: 0, grab: 0 };

test('under the labels lies the whole safe area and the gap, above the icons the room to take the pill', () => {
  expect(barSpace(34, 49, web)).toEqual({ above: 8, below: 38, track: 57, height: 95 });
});

test('without a safe area the bar is only its row of tabs', () => {
  expect(barSpace(0, 49, web)).toEqual({ above: 0, below: 0, track: 49, height: 49 });
});

test('the iOS app stays as it was: the safe area and nothing more', () => {
  expect(barSpace(34, 49, native)).toEqual({ above: 0, below: 34, track: 49, height: 83 });
});
