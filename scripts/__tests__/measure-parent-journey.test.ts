// @vitest-environment node
import { expect, it } from 'vitest';
import { createJourneyReport, ratio } from '../measure-parent-journey';

const period = { from: '2026-01-01', to: '2026-01-07', through: '2026-01-14' };
const start = Date.parse('2026-01-01T00:00:00+09:00');
const day = 86_400_000;
function fixture() {
  const report = createJourneyReport(period);
  const event = (name: string, delta: number, attrs: object = {}, device = 'private-device') => ({
    event: name, properties: {
      analytics_schema: 2, is_testflight: false, time: start + delta, distinct_id: device,
      session_id: 'first', app_version: '2.3.0', build_number: '14', ...attrs,
    },
  });
  const search = (device: string, at = 0) => report.accept(event('Search Executed', at,
    { search_id: 's', is_direct: true }, device));
  return { ...report, event, search };
}

it('counts the union once per mature device and never exports IDs or notes', () => {
  const f = fixture();
  for (const who of ['both', 'complete', 'comparison', 'neither']) f.search(who);
  for (const who of ['both', 'complete']) {
    f.accept(f.event('Consultation Status Changed', day, { is_done: true, is_undo: false, change_id: 'ch' }, who));
  }
  for (const who of ['both', 'comparison']) {
    const id = 'private-receipt';
    f.accept(f.event('Favorite Added', 30, { matched_comparison: true, comparison_id: id, kindercode: 'hidden-school' }, who));
    f.accept(f.event('Compare Viewed', 20, { compare_count: 2, comparison_id: id }, who));
  }
  f.accept(f.event('Favorite Added', 30, { matched_comparison: true, comparison_id: 'private-receipt', q: 'private note' }, 'neither'));
  const output = f.report();
  expect(output.counts.reviewed7d).toEqual({ eligible: 4, pending: 0, matched: 2, completed: 2, both: 1, any: 3 });
  expect(output.rates.reviewed7d.rate).toBe(.75);
  expect(JSON.stringify(output)).not.toMatch(/private|hidden-school/);
});

it('excludes immature windows, automatic searches, QA, missing consent-era schema and duplicate inserts', () => {
  const f = fixture();
  const report = createJourneyReport({ ...period, through: '2026-01-07' });
  const base = { is_direct: true, $insert_id: 'e1', time: start / 1000 };
  report.accept(f.event('Search Executed', 0, base));
  report.accept(f.event('Search Executed', 0, base));
  report.accept(f.event('Search Executed', 1, { is_direct: true }, 'just-late'));
  report.accept(f.event('Search Executed', 1, { is_direct: false }, 'automated'));
  report.accept(f.event('Search Executed', 0, { ...base, is_testflight: true }, 'qa'));
  report.accept(f.event('Search Executed', 0, { ...base, analytics_schema: 1 }, 'older'));
  report.accept(f.event('Search Executed', -1, { is_direct: true }, 'before-kst-midnight'));
  expect(report.report().counts.reviewed7d).toMatchObject({ eligible: 1, pending: 1, any: 0 });
  expect(report.report().audit).toMatchObject({ ignored: 3, duplicate: 1, invalid: 0 });
});

it('requires the exact comparison inside the window and ignores explicit status undo and the seven-day edge', () => {
  const f = fixture();
  f.search('local', 100);
  const send = (type: string, at: number, fields: object) => f.accept(f.event(type, at, fields, 'local'));
  send('Compare Viewed', 99, { compare_count: 2, comparison_id: 'prior' });
  send('Compare Viewed', 101, { compare_count: 1, comparison_id: 'one' });
  send('Compare Viewed', 102, { compare_count: 3, comparison_id: 'now' });
  for (const comparison_id of ['prior', 'one', 'other']) {
    send('Favorite Added', 103, { comparison_id, matched_comparison: true });
  }
  send('Consultation Status Changed', 200, { change_id: 'u', is_done: true, is_undo: false });
  send('Consultation Status Changed', 201, { change_id: 'u', is_done: false, is_undo: true });
  send('Consultation Questions Saved', 100 + 7 * day, { comparison_id: 'now', matched_comparison: true, question_count: 1 });
  expect(f.report().rates.reviewed7d.rate).toBe(0);
  send('Consultation Questions Saved', 99 + 7 * day, { comparison_id: 'now', matched_comparison: true, question_count: 1 });
  expect(f.report().rates.reviewed7d.rate).toBe(1);
});

it('links result, detail, comparison, recovery and deletion without giving credit to unrelated schools', () => {
  const f = fixture();
  const query = { trigger: 'submit', query_type: 'keyword', is_direct: true };
  f.accept(f.event('Search Executed', 0, { ...query, search_id: 'x', result_count: 0 }));
  f.accept(f.event('Search Executed', 10, { ...query, search_id: 'y', result_count: 1 }));
  f.accept(f.event('Result Tapped', 11, { search_id: 'y', kindercode: 'A' }));
  f.accept(f.event('Detail Opened', 12, { search_id: 'other', kindercode: 'A' }));
  f.accept(f.event('Comparison Added', 13, { kindercode: 'B', compare_count: 1 }));
  f.accept(f.event('Comparison Added', 14, { kindercode: 'A', compare_count: 2, source: 'replace_undo' }));
  expect(f.report().rates.tapToDetail10m.rate).toBe(0);
  expect(f.report().rates.firstDetailSameSchoolAdded1d.rate).toBe(0);
  f.accept(f.event('Detail Opened', 15, { search_id: 'y', kindercode: 'A' }));
  f.accept(f.event('Comparison Added', 16, { kindercode: 'A', compare_count: 2 }));
  f.accept(f.event('Comparison Removed', 17, { kindercode: 'B' }));
  const r = f.report().rates;
  expect(r.submittedKeywordZeroRate.rate).toBe(.5);
  for (const value of [r.tapToDetail10m, r.recovered10m, r.firstDetailSameSchoolAdded1d, r.secondSchool1d, r.firstAddRemoved60s]) {
    expect(value.rate).toBe(1);
  }
});

it('requires a positive result, same schedule flow, and later manual session for a reopen', () => {
  const f = fixture();
  const send = (name: string, time: number, fields: object = {}) => f.accept(f.event(name, time, fields));
  send('App Launched', 1);
  send('Compare Viewed', 2, { compare_count: 1 });
  send('Review Viewer Closed', 3, { kindercode: 'A' });
  send('Schedule Search Submitted', 5, { flow_id: 's' });
  send('Schedule Results Viewed', 6, { flow_id: 's', result_count: 2 });
  send('Consultation Questions Saved', 7, { source: 'detail', flow_id: 's', question_count: 1 });
  send('Consultation Questions Saved', 8, { source: 'schedule', flow_id: 'other', question_count: 2 });
  send('Consultation Questions Shown After Save', 9, { session_id: 'second' });
  send('Consultation Questions Opened', 10);
  send('Favorite Added', 12, { kindercode: 'B' });
  const before = f.report().rates;
  expect(before.sameFlowSaved1d.rate).toBe(0);
  expect(before.manualReopen7d.rate).toBe(0);
  expect(before.twoSchoolsCompared1d.rate).toBe(0);
  expect(before.reviewSameSchoolAction1d.rate).toBe(0);
  send('Consultation Questions Saved', 13, { source: 'schedule', flow_id: 's', question_count: 1 });
  send('Consultation Questions Opened', 14, { session_id: 'second' });
  send('Compare Viewed', 15, { compare_count: 2 });
  send('Favorite Added', 16, { kindercode: 'A' });
  const after = f.report().rates;
  expect(after.sameFlowSaved1d.rate).toBe(1);
  expect(after.manualReopen7d.rate).toBe(1);
  expect(after.twoSchoolsCompared1d.rate).toBe(1);
  expect(after.scheduleSubmitted1d.rate).toBe(1);
  expect(after.reviewSameSchoolAction1d.rate).toBe(1);
});

it('measures attempts, explicit unknowns and conflicting outcomes independently', () => {
  const f = fixture();
  for (const share_id of ['complete', 'unknown', 'bad', 'missing', 'conflict']) {
    f.accept(f.event('Compare Share Initiated', 1, { share_id }));
  }
  for (const [share_id, result] of [['complete','completed'], ['unknown','unconfirmed'], ['bad','failed'],
    ['conflict','failed'], ['conflict','cancelled'], ['complete','completed']]) {
    f.accept(f.event('Compare Share Result', 2, { share_id, result }));
  }
  expect(f.report().counts.shares).toEqual({ attempts: 5, reported: 3, failed: 1, unconfirmed: 1, conflicting: 1 });
  expect(f.report().rates.observedShareFailure.rate).toBe(.5);
  expect(f.report().rates.shareStatusCoverage.rate).toBe(.6);
});

it('filters the cohort by build and still follows the same device across upgrades', () => {
  const f = fixture();
  const sample = createJourneyReport({ ...period, version: '2.3.0', build: '14' });
  sample.accept(f.event('Search Executed', 1, { is_direct: true }));
  sample.accept(f.event('Search Executed', 2, { is_direct: true, build_number: '15' }, 'other'));
  sample.accept(f.event('Consultation Status Changed', 3, {
    is_done: true, is_undo: false, change_id: 'done', app_version: '2.4.0', build_number: '15',
  }));
  expect(sample.report().rates.reviewed7d).toMatchObject({ numerator: 1, denominator: 1, belowMinimum: true });
  expect(() => createJourneyReport({ ...period, through: '2026-02-31' })).toThrow();
  expect(() => createJourneyReport({ ...period, from: '2026-01-08' })).toThrow();
  expect(() => createJourneyReport({ ...period, build: '152' })).toThrow();
  expect(ratio(0, 0).rate).toBeNull();
  expect(ratio(50, 100).interval95?.[0]).toBeCloseTo(.404, 3);
  expect(ratio(50, 100).belowMinimum).toBe(false);
});

it('separates a launch with a first candidate from a resume, saved lists, undo or a late second addition', () => {
  const f = fixture();
  for (const who of ['new', 'resume', 'already', 'undo', 'late']) {
    if (who !== 'resume') f.accept(f.event('App Launched', 1, {}, who));
    f.accept(f.event('Comparison Added', 2, { kindercode: 'A', compare_count: who === 'already' ? 2 : 1 }, who));
    f.accept(f.event('Comparison Added', who === 'late' ? 1 + day : 3, {
      kindercode: 'B', compare_count: 2, source: who === 'undo' ? 'replace_undo' : 'recommended',
    }, who));
  }
  expect(f.report().rates.launchSecondSchool1d).toMatchObject({ numerator: 1, denominator: 3 });
  expect(f.report().rates.secondSchool1d).toMatchObject({ numerator: 3, denominator: 4 });
});

it('reports device coverage separately from keyword submissions by repeat users', () => {
  const f = fixture();
  for (let i = 0; i < 100; i++) {
    f.accept(f.event('Search Executed', i, {
      search_id: String(i), query_type: 'keyword', trigger: 'submit', is_direct: true, result_count: i < 3 ? 0 : 2,
    }, i === 99 ? 'occasional' : 'frequent'));
  }
  expect(f.report().counts.submittedKeywords).toEqual({ devices: 2, total: 100, empty: 3 });
});
