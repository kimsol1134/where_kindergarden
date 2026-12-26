// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest';
import { downloadAnalyticsAsset, parseAnalyticsReportData } from '../collect-asc-analytics';

afterEach(() => vi.unstubAllGlobals());

it('sends the App Store authorization header to the API origin alone and rejects redirects', async () => {
  const call = vi.fn<typeof fetch>().mockImplementation(async () => new Response('ok'));
  const token = vi.fn(() => 'test-value');
  vi.stubGlobal('fetch', call);
  await downloadAnalyticsAsset('https://api.appstoreconnect.apple.com/v1/mock', token);
  await downloadAnalyticsAsset('https://reports.apple.com/file?resource=sample', token);
  expect(token).toHaveBeenCalledOnce();
  const [first, second] = call.mock.calls.map(arg => arg[1]);
  expect(new Headers(first?.headers).get('authorization')).toBe('Bearer test-value');
  expect(new Headers(second?.headers).has('authorization')).toBe(false);
  expect([first?.redirect, second?.redirect]).toEqual(['error', 'error']);
});

it('does not contact unverified origins or expose download links in errors', async () => {
  const call = vi.fn<typeof fetch>().mockRejectedValue(new Error('private-value'));
  const token = vi.fn(() => 'unused');
  vi.stubGlobal('fetch', call);
  for (const location of ['not-a-url', 'http://reports.apple.com/data', 'https://example.org/data',
    'https://id@reports.apple.com/data', 'https://reports.apple.com:8443/data']) {
    await expect(downloadAnalyticsAsset(location, token)).rejects.toThrow(/^(Invalid analytics report URL|Unsupported analytics report host)$/);
  }
  expect(call).not.toHaveBeenCalled();
  await expect(downloadAnalyticsAsset('https://reports.apple.com/file?auth=private-value', token))
    .rejects.toThrow(/^Analytics report download failed$/);
  expect(token).not.toHaveBeenCalled();
});

it('requires explicit metrics, dates, unique series and numeric values in optional snapshots', () => {
  const header = 'Date\tMetric Name\tCount\n';
  const line = '2026-10-10\tPage Views\t0';
  expect(parseAnalyticsReportData(header + line)).toEqual([{
    date: '2026-10-10', cohort_date: '2026-10-10', metric_name: 'page_views', value: 0, source: 'asc_analytics_report',
  }]);
  expect(parseAnalyticsReportData(header)).toEqual([]);
  for (const tsv of ['', 'unexpected', 'Date\tMetric\tValue\tCount\n' + line + '\t3', header + line + '\tbad',
    'Date\tCount\n2026-10-10\t4', header + line + '\n' + line, header + line.slice(0, -1),
    header + line + 'xxxx', header + line.replace('10-10', '02-30'), header + line.replace('Page Views','')]) {
    expect(() => parseAnalyticsReportData(tsv)).toThrow();
  }
});
