// @vitest-environment node
import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { APP_STORE_ID, emptyReport, normalizeDate, reportDays, summarizeSalesReport, validateTarget } from '../asc-sales';
import { collectSalesBatch, type SalesReportRequest } from '../collect-asc-analytics';

const header = 'Apple Identifier\tUnits\tProduct Type Identifier\tBegin Date';
const day = '2026-10-14';
const row = (units: number | string, type = '1F', id = APP_STORE_ID, date = day) =>
  [id, units, type, date].join('\t');
const sales = (...rows: string[]) => summarizeSalesReport([header, ...rows].join('\r\n'), APP_STORE_ID);
const dirs: string[] = [];
afterEach(() => {
  for (const path of dirs.splice(0)) rmSync(path, { recursive: true, force: true });
});
function temporary() {
  const path = mkdtempSync(join(tmpdir(), 'sales-fixture-'));
  dirs.push(path);
  return path;
}

describe('Sales & Trends', () => {
  it('separates first time downloads, redownloads and excluded transactions', () => {
    const result = sales(row(2), row(3, '1'), row(5, '1T'), row(6, '3F'), row(1, '3'),
      row(7, '7F'), row(80, 'IA1'), row(100, '1F', '111'), row(-2), row(2, 'new_type'));
    expect(result.metrics.map(m => [m.metric_name, m.value])).toEqual([['first_time_downloads', 10], ['redownloads', 7]]);
    expect(result).toMatchObject({ status: 'collected', rows: 10, matched: 9, excluded: 3, adjustments: 1 });
  });
  it('has distinct statuses for missing, irrelevant, unreported and real zero', () => {
    expect(emptyReport('not_available').status).toBe('not_available');
    expect(sales().status).toBe('empty_report');
    expect(sales(row(0, '1', '1234')).status).toBe('no_matching_app');
    expect(sales(row(20, '7'), row(1, '7T')).status).toBe('no_download_rows');
    expect(sales(row(0)).status).toBe('zero');
    expect(sales(row(0)).metrics).toHaveLength(1);
    expect(sales(row(-1)).status).toBe('no_download_rows');
  });
  it('rejects malformed values, missing headers, invalid calendar dates and mismatched apps or periods', () => {
    expect(() => validateTarget('6737649116')).toThrow(/mismatch/);
    expect(() => summarizeSalesReport('Units\tBegin Date\n3\t2026-01-01', APP_STORE_ID)).toThrow(/column/);
    expect(() => sales(row(2, '1', ''))).toThrow(/Apple Identifier/);
    expect(() => sales(row('2x'))).toThrow(/units/);
    expect(() => sales(row(2, ''))).toThrow(/type/);
    expect(() => summarizeSalesReport([header, row(1)].join('\n'), APP_STORE_ID, 'daily', '2026-10-13')).toThrow(/date/);
    expect(normalizeDate('2026-02-29')).toBeNull();
    expect(reportDays('2024-02-28', '2024-03-01')).toEqual(['2024-02-28', '2024-02-29', '2024-03-01']);
    expect(() => reportDays('2026-10-14', '2026-10-13')).toThrow();
  });
  it('replaces a full day exactly once and keeps prior data on empty retries and failures', async () => {
    const dir = temporary();
    const request: SalesReportRequest = { reportDate: day, frequency: 'DAILY' };
    const file = join(dir, 'asc-analytics-2026-10.json');
    await collectSalesBatch([request], dir, async () => sales(row(3), row(2, '3')));
    await collectSalesBatch([request, request], dir, async () => sales(row(4), row(3)));
    const before = readFileSync(file, 'utf8');
    expect(JSON.parse(before).metrics).toMatchObject([{ metric_name: 'first_time_downloads', value: 7 }]);
    await collectSalesBatch([request], dir, async () => emptyReport('not_available'));
    const audit = await collectSalesBatch([request, { ...request, reportDate: '2026-10-13' }], dir, async req => {
      if (req.reportDate === day) throw new Error('temporary failure');
      return emptyReport('no_matching_app');
    });
    expect(audit.map(r => r.status)).toEqual(['failed', 'no_matching_app']);
    expect(readFileSync(file, 'utf8')).toEqual(before);
    writeFileSync(file, 'bad json');
    const failed = await collectSalesBatch([request], dir, async () => sales(row(1)));
    expect(failed[0].status).toBe('failed');
    expect(readFileSync(file, 'utf8')).toBe('bad json');
  });
});
