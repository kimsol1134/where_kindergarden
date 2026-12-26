// @vitest-environment node
import { expect, it } from 'vitest';
import { webWindowReport } from '../measure-web-windows';

const start = '2026-01-01';
const end = '2026-01-02';
const read = (last = end) => webWindowReport(start, last, '2026-01-03', '2026-01-04');
const row = { start_day: start, platform: 'android_web', mode: 'browser', stage: 'started', count: 80 };

it('splits standalone and browser counts and reports weighted per-window rates', () => {
  const out = read();
  for (const start_day of [start, end]) {
    for (const [stage, count] of Object.entries({ started: start_day === start ? 80 : 20, detail: 15, comparison: 3, question: 2 })) {
      out.accept({ ...row, start_day, stage, count });
      out.accept({ ...row, start_day, stage, count: 0, mode: 'standalone' });
    }
  }
  const groups = out.report().groups;
  expect(groups).toHaveLength(6);
  expect(groups[0]).toMatchObject({ windows: 100, below100Windows: false, detail: { reached: 30, rate: .3 }, comparison: { rate: .06 } });
  expect(groups[1]).toMatchObject({ status: 'zero_windows', question: { rate: null } });
  expect(groups[2].status).toBe('no_data');
});

it('does not turn an absent row or day into an observed zero', () => {
  const out = read();
  out.accept(row);
  expect(out.report().groups[0].status).toBe('missing_stage');
  for (const stage of ['detail', 'comparison', 'question']) out.accept({ ...row, stage, count: 0 });
  expect(out.report().groups[0].status).toBe('missing_day');
});

it('rejects duplicates, unknown columns, user records, and impossible counts', () => {
  const out = read(start);
  out.accept(row);
  expect(() => out.accept(row)).toThrow();
  expect(() => out.accept({ ...row, stage: 'detail', url: 'not allowed' })).toThrow();
  expect(() => out.accept({ ...row, stage: 'other' })).toThrow();
  expect(() => out.accept({ ...row, count: -1 })).toThrow();
  expect(() => out.accept({ ...row, platform: 'ios_native' })).toThrow();
  for (const stage of ['detail', 'comparison', 'question']) out.accept({ ...row, stage, count: 81 });
  expect(() => out.report()).toThrow();
});

it('rejects an invalid day or a period still open across midnight', () => {
  expect(() => read('2026-02-30')).toThrow();
  expect(() => webWindowReport(start, end, end, '2026-01-04')).toThrow();
  expect(() => webWindowReport(start, end, '2026-01-03', '2026-01-03')).toThrow();
});
