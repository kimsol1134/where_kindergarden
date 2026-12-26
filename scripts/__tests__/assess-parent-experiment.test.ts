// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { createExperimentReport, difference, perArm } from '../assess-parent-experiment';
import { ratio, type StudyID } from '../measure-parent-journey';

const start = Date.parse('2026-05-04T00:00:00+09:00');
const plan = { version: '1.0.0', build: '12', from: '2026-05-04', to: '2026-05-04', through: '2026-05-11',
  baseline: 0.3, target: 0.65 };
function study(id: StudyID = 'area_v1', through = plan.through) {
  const reader = createExperimentReport({ ...plan, id, through });
  function add(device: string, arm: string, name: string, offset: number, extra: object = {}) {
    reader.accept({ event: name, properties: {
      time: start + offset, distinct_id: device, is_testflight: false, session_id: 'hidden-session',
      analytics_schema: 2, app_version: plan.version, build_number: plan.build,
      experiment_id: id, experiment_arm: arm, ...extra,
    } });
  }
  function fill(nA: number, nB: number, options: { correct?: boolean; compare?: boolean; noExposure?: boolean } = {}) {
    for (const arm of ['A', 'B']) {
      for (let i = 0; i < (arm === 'A' ? nA : nB); i++) {
        const device = 'hidden-device' + arm + i;
        const event = (name: string, ms: number, extra: object = {}) => add(device, arm, name, ms, extra);
        event('App Launched', 0);
        if (!options.noExposure && i > 0) event('Experiment Viewed', 2);
        event('Search Executed', 100, { search_id: 'hidden-search', is_direct: true });
        const convert = i % 10 < (arm === 'B' ? 8 : 3);
        if (options.correct && arm === 'B') event('Area Correction Reported', 105);
        if (id === 'area_v1' && !convert) continue;
        const school = { kindercode: 'hidden-school', search_id: 'hidden-search' };
        event('Result Tapped', 110, school);
        event('Detail Opened', 120, school);
        if (id === 'comparison_v1') {
          event('Review Link Tapped', 130, school);
          if (convert) event('Comparison Added', 140, { ...school, compare_count: 1 });
          if (options.compare && convert) event('Compare Viewed', 145, { compare_count: 2 });
        }
        if (id === 'consultation_v1') {
          event('Schedule Results Viewed', 150, { result_count: 2, flow_id: 'hidden-flow' });
          if (convert) event('Consultation Questions Saved', 160, { source: 'schedule', flow_id: 'hidden-flow', question_count: 2 });
        }
      }
    }
  }
  return { ...reader, add, fill };
}

describe('single-stage allocation and hold rules (synthetic rates only)', () => {
  it('plans independent samples and measures a difference, never substituting zero for unavailable', () => {
    expect(perArm(0.5, 0.6)).toBe(388);
    expect(() => perArm(0.2, 0.2)).toThrow();
    expect(() => perArm(0, 0.4)).toThrow();
    expect(difference(ratio(0, 0), ratio(3, 20))).toBeNull();
    const forward = difference(ratio(70, 100), ratio(90, 100))!;
    const reverse = difference(ratio(90, 100), ratio(70, 100))!;
    expect(forward.interval95[0]).toBeGreaterThan(0);
    expect(reverse.interval95[1]).toBeCloseTo(-forward.interval95[0]);
  });
  it('assigns on launch without selecting only exposed devices and does not leak raw values', () => {
    const f = study();
    f.fill(100, 100);
    const result = f.report();
    expect(result.arms.A.counts.assignment).toMatchObject({ exposed: 99, enrolled: 100 });
    expect(result.arms.B.rates.tapToDetail10m.denominator).toBe(100);
    expect(result.primaryDifference?.change).toBeCloseTo(0.5);
    expect(result.status).toBe('REVIEW');
    expect(JSON.stringify(result)).not.toContain('hidden-');
  });
  it('holds on missing launch tags, crossover, inadequate follow-up and sample ratio mismatch', () => {
    const f = study('area_v1', plan.to);
    f.fill(120, 20);
    f.add('hidden-deviceB1', 'A', 'Experiment Viewed', 211);
    f.add('hidden-deviceA1', '', 'Search Executed', 212);
    f.add('hidden-bad', '', 'App Launched', 213);
    f.add('hidden-test', 'A', 'App Launched', 0, { is_testflight: true });
    const result = f.report();
    expect(result.status).toBe('HOLD');
    expect(result.waiting).toEqual(expect.arrayContaining(['assignmentIntegrity', 'incompleteWindows', 'primarySample', 'allocation']));
    expect(result.arms.A.counts.assignment).toMatchObject({ enrolled: 120, missing: 1, tagGaps: 1 });
    expect(result.arms.B.counts.assignment.mixed).toBe(1);
  });
  it('keeps explicit area corrections separate from a mere area change', () => {
    const f = study();
    f.fill(100, 100, { correct: true });
    f.add('hidden-deviceA1', 'A', 'Search Executed', 250, { trigger: 'area' });
    const result = f.report();
    expect(result.arms.A.rates.areaCorrection10m?.numerator).toBe(0);
    expect(result.status).toBe('HOLD');
    expect(result.risks).toContain('areaCorrection10m');
  });
  it('an increase in additions alone is insufficient even with ample power', () => {
    const f = study('comparison_v1');
    f.fill(400, 400);
    const result = f.report();
    expect(result.risks).toContain('twoSchoolsCompared1d');
    expect(result.arms.A.rates.areaCorrection10m).toBeUndefined();
    const g = study('comparison_v1');
    g.fill(400, 400, { compare: true });
    expect(g.report().status).toBe('REVIEW');
  });
  it('requires a new session and completions even if more questions are saved', () => {
    const f = study('consultation_v1');
    f.fill(100, 100);
    const result = f.report();
    expect(result.arms.B.rates.sameFlowSaved1d.rate).toBeCloseTo(0.8);
    expect(result.risks).toEqual(expect.arrayContaining(['completed7d', 'manualReopen7d']));
    expect(result.status).toBe('HOLD');
  });
  it('does not infer an effect when the UI was never exposed or no data exists', () => {
    const f = study();
    expect(f.report().status).toBe('HOLD');
    f.fill(100, 100, { noExposure: true });
    expect(f.report().waiting).toContain('noExposure');
  });
});
