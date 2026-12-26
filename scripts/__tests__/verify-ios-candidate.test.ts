// @vitest-environment node
import { expect, it } from 'vitest';
import { qaReceipts } from '../verify-ios-candidate';

const target = { version: '1.2.3', build: '17' };
const events = ['App Launched', 'Session Started', 'Search Executed', 'Result Tapped', 'Detail Opened', 'Compare Viewed'];
function rows(index: number) {
  return events.map((event, offset) => ({ event, properties: {
    time: 1_800_000_000 + 30 * index + offset, app_version: target.version, build_number: target.build,
    is_testflight: true, analytics_schema: 2, entry: 'cold_start', distinct_id: 'private-device', session_id: 'private-' + index,
    search_id: 'private-search', kindercode: 'private-school', source: 'personal',
    is_direct: true, compare_count: 2, $insert_id: 'private-insert-' + index + '-' + offset,
  } }));
}
function result(input: unknown[]) {
  const tracker = qaReceipts(target);
  input.forEach(tracker.accept);
  return tracker.report();
}

it('requires two independent, ordered cold starts and allows out-of-order export and repeated inserts', () => {
  const report = result([...rows(1), ...rows(2), rows(1)[0]].reverse());
  expect(report).toMatchObject({ passed: true, devices: 1, sessions: 2, duplicate: 1, checks: ['ok', 'ok'] });
  expect(JSON.stringify(report)).not.toContain('private');
  expect(result([...rows(1), ...rows(1)]).passed).toBe(false);
  expect(result([...rows(1), ...rows(2), ...rows(3).slice(0, -1)]).passed).toBe(false);
  expect(result([...rows(1), ...rows(2).map(row => ({ ...row, properties: { ...row.properties, time: row.properties.time - 30 } }))]).passed).toBe(false);
});
it('does not count missing events, unrelated schools or searches, mismatched devices, test builds or shared links', () => {
  for (let i = 0; i < events.length; i++) {
    expect(result([...rows(1), ...rows(2).filter((_, index) => index !== i)]).passed).toBe(false);
  }
  for (const [index, update] of [[3, { search_id: 'other' }], [4, { kindercode: 'other' }], [2, { is_direct: false }],
    [5, { compare_count: 1 }], [5, { source: 'shared' }], [1, { entry: 'return_after_timeout' }],
    [4, { distinct_id: 'other' }], [1, { analytics_schema: 1 }], [4, { is_testflight: false }],
    [5, { build_number: '19' }], [0, { app_version: '0.0.1' }]] as const) {
    const last = rows(2);
    Object.assign(last[index].properties, update);
    expect(result([...rows(1), ...last]).passed).toBe(false);
  }
});
it('rejects prohibited field names even on a different event and logs counts only', () => {
  for (const field of ['query', 'address', '$latitude', 'lng', 'questions', 'share_url']) {
    const extra = { event: 'Other', properties: { ...rows(1)[0].properties, [field]: 'private-payload' } };
    const report = result([...rows(1), ...rows(2), extra]);
    expect(report).toMatchObject({ passed: false, sensitive: 1 });
    expect(JSON.stringify(report)).not.toContain('private');
  }
  expect(() => qaReceipts({ version: 'production', build: '3' })).toThrow();
});
