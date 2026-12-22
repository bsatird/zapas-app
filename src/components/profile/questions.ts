// The confirmations of import and reset, as promises.
import { formatMoment, uk } from '../../i18n/uk';
import type { AskImport, AskReset } from '../../profile/model';
import { showAlert } from '../alert';

export const askImport: AskImport = (file, current, savedAt) =>
  new Promise((resolve) => {
    const text = uk.profile.importAsk;
    showAlert(text.title, text.message(formatMoment(savedAt), text.counts(file), text.counts(current)), [
      { text: text.backup, onPress: () => resolve('backup') },
      { text: text.replace, style: 'destructive', onPress: () => resolve('replace') },
      { text: text.cancel, style: 'cancel', onPress: () => resolve('cancel') },
    ]);
  });

export const askReset: AskReset = (step) =>
  new Promise((resolve) => {
    const text = step === 1 ? uk.profile.resetAsk.first : uk.profile.resetAsk.second;
    showAlert(text.title, text.message, [
      { text: uk.profile.resetAsk.cancel, style: 'cancel', onPress: () => resolve(false) },
      { text: text.confirm, style: 'destructive', onPress: () => resolve(true) },
    ]);
  });
