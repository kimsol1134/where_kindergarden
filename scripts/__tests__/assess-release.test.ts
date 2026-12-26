// @vitest-environment node
import { expect, it } from 'vitest';
import { assessRelease, releaseTemplate } from '../assess-release';

const target = { version: '1.2.3', build: '17', revision: 'abc' };
function report(build: string) {
  return {
    period: { ...target, build, from: '2026-01-01', to: '2026-01-14', through: '2026-01-21', testFlight: false },
    counts: { reviewed7d: { pending: 0 } }, audit: { invalid: 0 },
    rates: Object.fromEntries(['tapToDetail10m', 'firstDetailSameSchoolAdded1d', 'twoSchoolsCompared1d', 'reviewed7d', 'firstAddRemoved60s']
      .map(name => [name, { numerator: 50, denominator: 100 }])),
  };
}

function evidence() {
  return { ...target,
    qa: { ...target, checks: ['ok', 'ok'], ordered: true, devices: 1, sessions: 2, sensitive: 0, invalid: 0, passed: true },
    checks: { xcodeVerified: true, realDeviceVerified: true, privacyAudit: true, rollbackRehearsed: true },
    incidents: { privacyExposures: 0, incorrectVacancies: 0, lostSaves: 0, criticalIncidents: 0 },
    live: { ...target, closedSessions: 1000, crashedSessions: 5, samePopulation: true, productionReceipts: true,
      baseline: report('16'), candidate: report('17') } };
}
const evaluate = (data: unknown) => assessRelease(target, 'expand', data, []);

it('fails closed on unknown evidence, changed code, missing telemetry or stale data', () => {
  expect(evaluate(null).decision).toBe('HOLD');
  expect(evaluate(releaseTemplate(target)).hold).toContain('unknown:lostSaves');
  expect(evaluate({ ...evidence(), revision: 'wrong' }).hold).toContain('target');
  const data = evidence();
  data.qa.build = '16';
  expect(evaluate(data).hold).toContain('twoColdStarts');
  expect(assessRelease(target, 'preflight', evidence(), ['stale:vacancy']).decision).toBe('HOLD');
  expect(assessRelease(target, 'preflight', { ...evidence(), live: null }, []).decision).toBe('REVIEW');
  expect(evaluate({ ...evidence(), live: null }).decision).toBe('HOLD');
});

it('prioritizes a serious incident or a sensitive property over any missing evidence', () => {
  for (const key of Object.keys(evidence().incidents)) {
    const result = evaluate({ incidents: { [key]: 1 } });
    expect(result.decision).toBe('STOP');
    expect(result.stop).toContain(key);
  }
  expect(evaluate({ qa: { sensitive: 1 } }).decision).toBe('STOP');
});

it('requires at least 1,000 actual closed sessions and includes exactly 99.5%', () => {
  expect(evaluate(evidence())).toMatchObject({ decision: 'REVIEW', crashFree: .995 });
  for (const [closedSessions, crashedSessions] of [[999, 0], [1000, 6], [0, 0], [1000, -1], [1000, 0.5], [1000, 1001]]) {
    const data = evidence();
    Object.assign(data.live, { closedSessions, crashedSessions });
    expect(evaluate(data).decision).toBe('HOLD');
  }
});

it('checks comparable builds, schema quality, maturity, denominator and both guardrail directions', () => {
  const data = evidence();
  data.live.candidate.rates.reviewed7d.numerator = 47;
  data.live.candidate.rates.firstAddRemoved60s.numerator = 53;
  data.live.candidate.rates.tapToDetail10m.denominator = 99;
  data.live.candidate.rates.firstDetailSameSchoolAdded1d.numerator = 48;
  data.live.candidate.rates.twoSchoolsCompared1d.numerator = 150;
  data.live.candidate.counts.reviewed7d.pending = 1;
  data.live.candidate.period.build = '16';
  data.live.baseline.audit.invalid = 1;
  data.live.baseline.period.through = '2026-01-20';
  const result = evaluate(data);
  expect(result.decision).toBe('HOLD');
  expect(result.hold).toEqual(expect.arrayContaining(['regression:reviewed7d', 'regression:firstAddRemoved60s',
    'sample:tapToDetail10m', 'sample:twoSchoolsCompared1d', 'journeyBuilds', 'journeyIntegrity', 'incomplete7d', 'observationWindows']));
  expect(result.hold).not.toContain('regression:firstDetailSameSchoolAdded1d');
});
