// Whom the web version tells how to install it: an iPhone in Safari, where nothing else says that a site
// can be an app; and in the browser inside another app, where it cannot be one, the way to Safari.
export type PageEnv = {
  userAgent: string;
  standalone: boolean; // opened from the Home Screen
  telegram: boolean; // the bridge Telegram gives its pages
  serviceWorker: boolean; // iOS gives none to pages inside other apps
};

export type InstallHint = 'install' | 'safari';

const OTHER_BROWSERS = /CriOS|FxiOS|EdgiOS|OPiOS|OPT\/|DuckDuckGo|YaBrowser|GSA\//;
const INSIDE_APPS =
  /Instagram|FBAN|FBAV|FB_IAB|Barcelona|Telegram|Viber|WhatsApp|Line\/|Twitter|LinkedInApp|Snapchat|Pinterest|TikTok|musical_ly|Bytedance/i;

export function hintFor({ userAgent, standalone, telegram, serviceWorker }: PageEnv): InstallHint | null {
  if (standalone || !/iPhone|iPod/.test(userAgent) || OTHER_BROWSERS.test(userAgent)) return null;
  const safari = /Safari\//.test(userAgent) && !INSIDE_APPS.test(userAgent) && !telegram && serviceWorker;
  return safari ? 'install' : 'safari';
}
