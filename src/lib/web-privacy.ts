import type { BeforeSendEvent } from '@vercel/analytics/next';

const preferenceKey = 'kindergarten.web-analytics';
export const preferenceChange = 'kindergarten-privacy-change';

export function webAnalyticsEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.location.protocol !== 'https:' || window.location.hostname === 'localhost') return false;
  if (window.navigator.doNotTrack === '1' || ('globalPrivacyControl' in navigator && navigator.globalPrivacyControl)) return false;
  try { return window.localStorage.getItem(preferenceKey) !== 'off'; }
  catch { return false; }
}

export function setWebAnalyticsEnabled(enabled: boolean): boolean {
  try {
    window.localStorage.setItem(preferenceKey, enabled ? 'on' : 'off');
    window.dispatchEvent(new Event(preferenceChange));
    return true;
  } catch { return false; }
}

/** Only report a route family. Even accidentally pasted input in a path stays local. */
export function analyticsRoute(value: string): string | null {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password) return null;
    const route = url.pathname.split('/')[1];
    if (!['', 'search', 'compare', 'kindergarten', 'reviews', 'privacy', 'about', 'saved'].includes(route)) return null;
    return url.origin + '/' + (route ? route + '/' : '');
  } catch { return null; }
}

export function privateEvent(event: BeforeSendEvent): BeforeSendEvent | null {
  if (!webAnalyticsEnabled()) return null;
  const url = analyticsRoute(event.url);
  if (!url || new URL(url).origin !== window.location.origin) return null;
  return { ...event, url };
}
