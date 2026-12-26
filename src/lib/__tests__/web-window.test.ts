import { afterEach, expect, it, vi } from 'vitest';
import { track } from '@vercel/analytics';
import { webAnalyticsEnabled } from '../web-privacy';
import { clearWebMeasurement, measureWeb, searchWindowCounter, type Milestone } from '../web-milestones';

vi.mock('@vercel/analytics', () => ({ track: vi.fn() }));
vi.mock('../web-privacy', () => ({ webAnalyticsEnabled: vi.fn(() => true) }));

const ready: Milestone = { name: 'Search Ready', source: 'search' };
const opened: Milestone = { name: 'Detail Opened', source: 'list' };
const compared: Milestone = { name: 'Compare Viewed', source: 'saved' };
const saved: Milestone = { name: 'Question Saved', source: 'compare' };
const at = Date.parse('2026-04-01T14:59:59Z');
afterEach(() => { clearWebMeasurement(); vi.clearAllMocks(); vi.unstubAllGlobals(); });

it('counts each step once in a fixed KST cohort even when routes reopen after midnight', () => {
  const { accept } = searchWindowCounter();
  expect(accept(opened, at)).toBeUndefined();
  const events = [ready, ready, opened, opened, compared, compared, saved, saved];
  const hits = events.flatMap((event, index) => accept(event, at + index * 2000) ?? []);
  expect(hits.map(hit => hit.stage)).toEqual(['started', 'detail', 'comparison', 'question']);
  expect(hits.every(hit => hit.start_day === '2026-04-01')).toBe(true);
  expect(accept(saved, at + 600_000)).toBeUndefined();
  expect(accept(ready, at + 600_000)).toEqual({ stage: 'started', start_day: '2026-04-02' });
  expect(accept(opened, at)).toBeUndefined();
});

it.each([
  { name: 'School Page Viewed', source: 'external' },
  { name: 'Search Ready', source: 'school_page' },
  { name: 'Detail Opened', source: 'school_page' },
  { name: 'Compare Viewed', source: 'shared' },
] as const)('excludes incoming links and automatic school pages from personal discovery (%o)', event => {
  const { accept } = searchWindowCounter();
  accept(ready, at);
  expect(accept(event, at + 100)).toBeUndefined();
  expect(accept(opened, at + 200)).toBeUndefined();
});

it('never sends text, IDs, locations or the full browser string and forgets state on opt-out', () => {
  vi.stubGlobal('navigator', { userAgent: 'Private Model Android', standalone: true });
  measureWeb({ ...ready, raw: 'sensitive' } as Milestone);
  measureWeb(opened);
  expect(track).toHaveBeenCalledWith('Search Window', {
    platform: 'android_web', mode: 'standalone', stage: 'detail', start_day: expect.stringMatching(/^\d{4}-\d\d-\d\d$/),
  });
  expect(JSON.stringify(vi.mocked(track).mock.calls)).not.toMatch(/sensitive|Private Model|https?:/);
  vi.mocked(webAnalyticsEnabled).mockReturnValueOnce(false);
  measureWeb(compared);
  measureWeb(saved);
  expect(vi.mocked(track).mock.calls.filter(([name]) => name === 'Search Window')).toHaveLength(2);
});

it('does not break a parent action on a provider failure', () => {
  vi.mocked(track).mockImplementationOnce(() => { throw new Error('Unavailable'); });
  expect(() => measureWeb(ready)).not.toThrow();
  measureWeb(opened);
  expect(vi.mocked(track).mock.calls.filter(([name]) => name === 'Search Window')).toHaveLength(0);
});
