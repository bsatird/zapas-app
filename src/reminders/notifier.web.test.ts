import { notifier } from './notifier.web';
import { createReminders } from './service';

it('plans nothing and asks nothing in a browser, even with reminders on in a copy from an iPhone', async () => {
  const forecast = jest.fn();
  const report = jest.fn();
  const settings = { get: async (key: string) => (key === 'reminders' ? true : 1200) };
  await createReminders({ notifier, settings: settings as never, forecast, report }).sync();
  expect(forecast).not.toHaveBeenCalled();
  expect(report).not.toHaveBeenCalled();
  await expect(notifier.request()).resolves.toBe('denied');
});
