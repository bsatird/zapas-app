// Under «could not open»: the browser inside Telegram or Instagram may be the reason.
import { uk } from '../../i18n/uk';
import { currentHint } from '../../offline/hints.web';
import { AppText } from '../AppText';

export function OpenInSafari() {
  return currentHint() === 'safari' ? <AppText color="textMuted">{uk.openInSafari.body}</AppText> : null;
}
