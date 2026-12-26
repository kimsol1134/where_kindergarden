import { track } from '@vercel/analytics';
import { webAnalyticsEnabled } from './web-privacy';

export type DetailSource = 'list' | 'map' | 'school_page' | 'outside_radius' | 'suggestion';
export type Milestone = { name: 'Search Ready'; source: 'installed' | 'search' | 'school_page' }
  | { name: 'School Page Viewed' | 'App Link Tapped'; source: 'search_engine' | 'internal' | 'external' | 'unknown' }
  | { name: 'Detail Opened'; source: DetailSource }
  | { name: 'District Selected'; source: 'landing' | 'search' }
  | { name: 'Compare Viewed'; source: 'shared' | 'saved' }
  | { name: 'Question Saved'; source: 'detail' | 'compare' };

export function entrySource(referrer: string, origin: string) {
  try {
    const ref = new URL(referrer);
    if (ref.origin === origin) return 'internal';
    if (ref.protocol !== 'https:' && ref.protocol !== 'http:') return 'unknown';
    const engines = ['naver.com', 'google.com', 'google.co.kr', 'daum.net', 'bing.com'];
    return engines.some(domain => ref.hostname === domain || ref.hostname.endsWith('.' + domain))
      ? 'search_engine' : 'external';
  } catch { return 'unknown'; }
}

export function webPlatform(agent: string, standalone: boolean) {
  const platform = /Android/i.test(agent) ? 'android_web' : /iPhone|iPad|iPod/i.test(agent) ? 'ios_web' : 'other_web';
  return { platform, mode: standalone ? 'standalone' : 'browser' };
}

/** No full user agent, incoming URL, school ID, text, coordinates or storage identifier. */
export function measureWeb(event: Milestone) {
  if (!webAnalyticsEnabled()) return;
  const standalone = window.matchMedia?.('(display-mode: standalone)').matches === true;
  track(event.name, { source: event.source, ...webPlatform(window.navigator.userAgent, standalone) });
}
