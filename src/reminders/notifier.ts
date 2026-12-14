// Local notifications through expo-notifications: no push, no server (app.json turns the
// remote-notification entitlement off). The only notifications of the app are the reminders,
// so a new plan replaces every scheduled one: the new days first (the same identifier replaces
// a day), then whatever is left over, so a plan cut short still leaves the week in place.
import * as Notifications from 'expo-notifications';
import { IosAuthorizationStatus } from 'expo-notifications';

import { uk } from '../i18n/uk';
import type { Reminder } from './plan';
import type { NotificationAccess, Notifier } from './service';

function accessOf(response: Notifications.NotificationPermissionsStatus): NotificationAccess {
  switch (response.ios?.status) {
    case IosAuthorizationStatus.AUTHORIZED:
    case IosAuthorizationStatus.PROVISIONAL:
    case IosAuthorizationStatus.EPHEMERAL:
      return 'granted';
    case IosAuthorizationStatus.NOT_DETERMINED:
      return 'undetermined';
    case IosAuthorizationStatus.DENIED:
      return 'denied';
    default:
      return response.granted ? 'granted' : response.canAskAgain ? 'undetermined' : 'denied';
  }
}

/** While the app is open the learner is already here: no banner, no sound. */
export function configureNotifications(): void {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: false,
      shouldShowList: false,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
}

/** Back in the app, the reminders already shown are old news: take them off the lock screen. */
export function dismissDelivered(): void {
  Notifications.dismissAllNotificationsAsync().catch((error: unknown) => console.warn(error));
}

export const notifier: Notifier = {
  access: async () => accessOf(await Notifications.getPermissionsAsync()),

  async request() {
    const current = accessOf(await Notifications.getPermissionsAsync());
    if (current !== 'undetermined') return current;
    return accessOf(
      await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowSound: true, allowBadge: false } }),
    );
  },

  async replace(reminders: readonly Reminder[]) {
    const ids = new Set(reminders.map((reminder) => `reminder-${reminder.date}`));
    for (const reminder of reminders) {
      const [year, month, day] = reminder.date.split('-').map(Number);
      await Notifications.scheduleNotificationAsync({
        identifier: `reminder-${reminder.date}`,
        content: { ...uk.reminders.text(reminder.message), sound: true },
        // Calendar components go to iOS as they are (month 1–12) and follow the local time zone.
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.CALENDAR,
          year,
          month,
          day,
          hour: reminder.hour,
          minute: reminder.minute,
          repeats: false,
        },
      });
    }
    for (const scheduled of await Notifications.getAllScheduledNotificationsAsync()) {
      if (!ids.has(scheduled.identifier)) {
        await Notifications.cancelScheduledNotificationAsync(scheduled.identifier);
      }
    }
  },
};
