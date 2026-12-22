import { createAlerts } from './alertState';

const question = (title: string, log: string[]) => ({
  title,
  message: '',
  buttons: [
    { text: 'yes', onPress: () => void log.push(`${title}: yes`) },
    { text: 'no', style: 'cancel' as const, onPress: () => void log.push(`${title}: no`) },
  ],
});

describe('alerts on the web', () => {
  it('closes and runs the pressed button once', () => {
    const log: string[] = [];
    const alerts = createAlerts();
    const content = question('a', log);
    alerts.show(content);
    expect(alerts.store.getState().open).toBe(content);
    alerts.press(content.buttons[0]);
    alerts.press(content.buttons[0]);
    expect(alerts.store.getState().open).toBeNull();
    expect(log).toEqual(['a: yes']);
  });

  it('answers "cancel" when it is closed without a choice', () => {
    const log: string[] = [];
    const alerts = createAlerts();
    alerts.show(question('a', log));
    alerts.dismiss();
    alerts.dismiss();
    expect(log).toEqual(['a: no']);
  });

  it('closes without an answer when there is no "cancel"', () => {
    const alerts = createAlerts();
    alerts.show({ title: 'a', message: '', buttons: [{ text: 'ok' }] });
    alerts.dismiss();
    expect(alerts.store.getState().open).toBeNull();
  });

  it('keeps a question opened by the answer to another (reset asks twice)', () => {
    const log: string[] = [];
    const alerts = createAlerts();
    const second = question('b', log);
    const first = { title: 'a', message: '', buttons: [{ text: 'next', onPress: () => alerts.show(second) }] };
    alerts.show(first);
    alerts.press(first.buttons[0]);
    expect(alerts.store.getState().open).toBe(second);
  });

  it('cancels a question that another one replaces', () => {
    const log: string[] = [];
    const alerts = createAlerts();
    alerts.show(question('a', log));
    alerts.show(question('b', log));
    expect(log).toEqual(['a: no']);
    expect(alerts.store.getState().open?.title).toBe('b');
  });
});
