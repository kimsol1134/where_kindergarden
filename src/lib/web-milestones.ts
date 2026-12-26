import { track } from '@vercel/analytics';
import { koreanDay } from './vacancy/presentation';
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

export type WindowStage = 'started' | 'detail' | 'comparison' | 'question';
type WindowHit = { stage: WindowStage; start_day: string };

// No identity or persistent session storage. Count each reached step at most
// once in a tab's fixed ten-minute search window, even across route changes.
export function searchWindowCounter() {
  let startedAt: number | undefined;
  const reached = new Set<WindowStage>();
  function clear() {
    reached.clear();
    startedAt = undefined;
  }
  function accept(event: Milestone, now: number): WindowHit | undefined {
    if (event.name === 'School Page Viewed' ||
        (event.name === 'Search Ready' && event.source === 'school_page') ||
        (event.name === 'Detail Opened' && event.source === 'school_page') ||
        (event.name === 'Compare Viewed' && event.source === 'shared')) {
      clear();
      return;
    }
    if (startedAt !== undefined && (now < startedAt || now - startedAt >= 600_000)) clear();
    if (event.name === 'Search Ready' && startedAt === undefined) startedAt = now;
    if (startedAt === undefined) return;
    const stage = event.name === 'Search Ready' ? 'started' : event.name === 'Detail Opened' ? 'detail'
      : event.name === 'Compare Viewed' ? 'comparison' : event.name === 'Question Saved' ? 'question' : undefined;
    if (!stage || reached.has(stage)) return;
    reached.add(stage);
    return { stage, start_day: koreanDay(new Date(startedAt)) };
  }
  return { accept, clear };
}

const activeWindow = searchWindowCounter();
export const clearWebMeasurement = activeWindow.clear;

/** Never send the user agent, incoming URL, school ID, text, coordinates or a storage identifier. */
export function measureWeb(event: Milestone) {
  if (!webAnalyticsEnabled()) { clearWebMeasurement(); return; }
  try {
    const standalone = window.matchMedia?.('(display-mode: standalone)').matches === true ||
      ('standalone' in window.navigator && window.navigator.standalone === true);
    const group = webPlatform(window.navigator.userAgent, standalone);
    track(event.name, { source: event.source, ...group });
    const hit = activeWindow.accept(event, Date.now());
    if (hit) track('Search Window', { ...group, ...hit });
  } catch {
    // An unavailable analytics service must never stop navigation or saving.
    clearWebMeasurement();
  }
}
