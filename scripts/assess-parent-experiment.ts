/**
 * Local aggregate experiment readout. Feed only an authorized schema-2 JSONL export via stdin.
 * Never enables a study, changes an account, writes raw activity or recommends automatic deployment.
 */
import { createInterface } from 'node:readline';
import { pathToFileURL } from 'node:url';
import { createJourneyReport, type StudyID, type ratio } from './measure-parent-journey';

type Rate = ReturnType<typeof ratio>;
type Study = { id: StudyID; version: string; build: string; from: string; to: string; through: string;
  baseline: number; target: number };
const primary = {
  area_v1: 'tapToDetail10m', comparison_v1: 'firstDetailSameSchoolAdded1d', consultation_v1: 'sameFlowSaved1d',
} as const;

export function perArm(baseline: number, target: number) {
  if (!(0 < baseline && baseline < target && target < 1)) throw new Error('Check predeclared rates');
  const mean = (baseline + target) / 2;
  const z = 1.95996398454, power = 0.84162123357;
  return Math.ceil(((z * Math.sqrt(2 * mean * (1 - mean)) +
    power * Math.sqrt(baseline * (1 - baseline) + target * (1 - target))) / (target - baseline)) ** 2);
}

// Newcombe's unpaired score interval for the difference B minus A, using Wilson bounds.
export function difference(a: Rate, b: Rate) {
  if (!a.interval95 || !b.interval95 || a.rate === null || b.rate === null) return null;
  const change = b.rate - a.rate;
  return { change, interval95: [
    change - Math.hypot(b.rate - b.interval95[0], a.interval95[1] - a.rate),
    change + Math.hypot(b.interval95[1] - b.rate, a.rate - a.interval95[0]),
  ] };
}

export function createExperimentReport(plan: Study) {
  if (!Object.hasOwn(primary, plan.id) || !plan.version || !plan.build) throw new Error('Missing exact experiment or build');
  const { from, to, through, version, build, id, baseline, target } = plan;
  const minimum = Math.max(id === 'consultation_v1' ? 30 : 100, perArm(baseline, target));
  const reader = (arm: 'A' | 'B') => createJourneyReport({ from, to, through, version, build, experiment: { id, arm } });
  const control = reader('A'), candidate = reader('B');
  function report() {
    const a = control.report(), b = candidate.report();
    const groups = [a, b];
    const waiting = new Set<string>(), risks = new Set<string>();
    const metric = primary[id];
    const result = difference(a.rates[metric], b.rates[metric]);
    for (const group of groups) {
      const { assignment: data } = group.counts;
      if (group.audit.invalid || data.mixed || data.missing || data.tagGaps) waiting.add('assignmentIntegrity');
      if (!data.exposed) waiting.add('noExposure');
      if (group.rates[metric].denominator < minimum) waiting.add('primarySample');
      if (Object.values(group.counts).some(row => 'pending' in row && row.pending > 0)) waiting.add('incompleteWindows');
    }
    if (Date.parse(through) < Date.parse(to) + 7 * 86_400_000) waiting.add('incompleteWindows');
    const nA = a.counts.assignment.enrolled, nB = b.counts.assignment.enrolled;
    // Planned 50:50 assignment, chi-square test with 1 df at 0.001. Check launches, not converters.
    const allocationChiSquare = nA + nB ? (nA - nB) ** 2 / (nA + nB) : null;
    if (allocationChiSquare === null || allocationChiSquare > 10.82757) waiting.add('allocation');
    function monitor(name: keyof typeof a.rates, direction: 'higher' | 'lower', tolerance = 0.03) {
      const before = a.rates[name], after = b.rates[name];
      if (!before || !after || before.belowMinimum || after.belowMinimum || before.rate === null || after.rate === null) {
        waiting.add(name + 'Sample');
        return;
      }
      const change = after.rate - before.rate;
      if ((direction === 'higher' ? -change : change) > tolerance + 1e-12) risks.add(name);
    }
    monitor('reviewed7d', 'higher');
    if (id === 'area_v1') monitor('areaCorrection10m', 'lower');
    if (id === 'comparison_v1') {
      monitor('firstAddRemoved60s', 'lower');
      monitor('firstDetailReview1d', 'higher');
      monitor('twoSchoolsCompared1d', 'higher', 0);
      const reach = b.rates.twoSchoolsCompared1d;
      if (!reach.belowMinimum && (reach.rate! < 0.18 || reach.rate! <= (a.rates.twoSchoolsCompared1d.rate ?? 0))) {
        risks.add('twoSchoolsCompared1d');
      }
    }
    if (id === 'consultation_v1') {
      monitor('completed7d', 'higher');
      monitor('manualReopen7d', 'higher');
      if (groups.some(group => group.counts.question7d.missingSession)) waiting.add('questionSessionGap');
      if (!b.rates.completed7d.belowMinimum && b.rates.completed7d.rate! < 0.25) risks.add('completed7d');
      if (!b.rates.manualReopen7d.belowMinimum && b.rates.manualReopen7d.rate! < 0.20) risks.add('manualReopen7d');
    }
    if (!result || result.interval95[0] <= 0 || (b.rates[metric].rate ?? 0) < target) waiting.add('primaryNotEstablished');
    return {
      plan: { id, version, build, from, to, through, baseline, target, metric, minimumPerArm: minimum },
      allocationChiSquare, arms: { A: a, B: b }, primaryDifference: result,
      status: waiting.size || risks.size ? 'HOLD' : 'REVIEW', waiting: [...waiting], risks: [...risks],
    };
  }
  return { accept(input: unknown) { control.accept(input); candidate.accept(input); }, report };
}

async function run() {
  const [id, version, build, from, to, through, baseline, target] = process.argv.slice(2);
  const tracker = createExperimentReport({ id: id as StudyID, version, build, from, to, through,
    baseline: Number(baseline), target: Number(target) });
  for await (const line of createInterface({ input: process.stdin, crlfDelay: Infinity })) {
    if (line.trim()) tracker.accept(JSON.parse(line));
  }
  const result = tracker.report();
  console.log(JSON.stringify(result, null, 2));
  if (result.status === 'HOLD') process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  run().catch(() => {
    console.error('실험 설정, 사전 지정한 비율, 관찰일 또는 JSONL 형식을 확인하세요.');
    process.exitCode = 2;
  });
}
