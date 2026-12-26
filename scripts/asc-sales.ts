import type { AscDailyMetric } from './collect-asc-analytics';

export const APP_STORE_ID = '6758149645';
export type ReportStatus =
  | 'not_available' | 'empty_report' | 'no_matching_app' | 'no_download_rows'
  | 'zero' | 'collected' | 'failed';

export interface SalesReportResult {
  metrics: AscDailyMetric[];
  status: ReportStatus;
  rows: number;
  matched: number;
  excluded: number;
  adjustments: number;
}

export function emptyReport(status: ReportStatus): SalesReportResult {
  return { status, metrics: [], rows: 0, matched: 0, excluded: 0, adjustments: 0 };
}

// https://developer.apple.com/help/app-store-connect/reference/reporting/product-type-identifiers/
// The public iOS SKU only. Do not count updates (7*), bundles, IAP or subscription units.
const firstDownloads = new Set(['1', '1F', '1T']);
const redownloads = new Set(['3', '3F', '3T']);

export function normalizeDate(raw: string): string | null {
  const us = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(raw);
  const iso = us ? `${us[3]}-${us[1].padStart(2, '0')}-${us[2].padStart(2, '0')}` : raw;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const date = new Date(iso + 'T00:00:00Z');
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === iso ? iso : null;
}

export function validateTarget(id: string, expected = APP_STORE_ID): void {
  if (!/^\d+$/.test(id) || id !== expected) {
    throw new Error('Apple Identifier mismatch. Check APP_STORE_APP_ID against the published app.');
  }
}

export function summarizeSalesReport(text: string, appId: string, source = 'asc_sales_report_daily',
                                     period?: string): SalesReportResult {
  if (!/^\d+$/.test(appId)) throw new Error('A numeric Apple Identifier is required');
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter(line => line.trim() !== '');
  const result = emptyReport('empty_report');
  if (!lines.length) return result;
  const headers = lines[0].split('\t').map(h => h.toLowerCase().replace(/\s+/g, ''));
  const column = (...names: string[]) => {
    const hits = headers.flatMap((name, index) => names.includes(name) ? [index] : []);
    if (hits.length !== 1) throw new Error('Missing or ambiguous sales column ' + names[0]);
    return hits[0];
  };
  const apple = column('appleidentifier', 'appleid');
  const type = column('producttypeidentifier');
  const begin = column('begindate');
  const units = column('units');
  const sums = new Map<string, AscDailyMetric>();
  for (const [index, line] of lines.slice(1).entries()) {
    result.rows++;
    const cells = line.split('\t').map(cell => cell.trim());
    if (cells.length <= Math.max(apple, type, begin, units) || !cells[apple]) {
      throw new Error('Missing Apple Identifier or incomplete row ' + (index + 2));
    }
    if (cells[apple] !== appId) continue;
    result.matched++;
    const code = cells[type].toUpperCase();
    if (!code) throw new Error('Missing product type on matched row');
    const metric = firstDownloads.has(code) ? 'first_time_downloads'
      : redownloads.has(code) ? 'redownloads' : null;
    if (!metric) { result.excluded++; continue; }
    const date = normalizeDate(cells[begin]);
    if (!date || (period && date.slice(0, period.length) !== period)) {
      throw new Error('Sales row date outside requested period or invalid date');
    }
    const value = Number(cells[units]);
    if (!/^-?\d+$/.test(cells[units]) || !Number.isSafeInteger(value)) throw new Error('Invalid sales units');
    // Negative units are adjustments, not new downloads or evidence of zero.
    if (value < 0) { result.adjustments++; continue; }
    const key = date + '|' + metric;
    const sum = (sums.get(key)?.value ?? 0) + value;
    if (!Number.isSafeInteger(sum)) throw new Error('Sales units out of range');
    sums.set(key, { date, cohort_date: date, metric_name: metric, value: sum, source });
  }
  result.metrics = Array.from(sums.values()).sort((a, b) =>
    a.date.localeCompare(b.date) || a.metric_name.localeCompare(b.metric_name));
  if (!result.rows) return result;
  if (!result.matched) result.status = 'no_matching_app';
  else if (!result.metrics.length) result.status = 'no_download_rows';
  else result.status = result.metrics.some(row => row.value > 0) ? 'collected' : 'zero';
  return result;
}

export function reportDays(from: string, to: string): string[] {
  if (normalizeDate(from) !== from || normalizeDate(to) !== to || from > to) {
    throw new Error('Invalid date range, expected YYYY-MM-DD');
  }
  const count = Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1;
  if (count > 365) throw new Error('Run daily backfills in batches of at most 365 days');
  return Array.from({ length: count }, (_, i) => new Date(Date.parse(from) + i * 86_400_000).toISOString().slice(0, 10));
}
