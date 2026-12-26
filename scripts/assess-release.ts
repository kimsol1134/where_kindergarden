/**
 * Read-only human review aid. No upload, distribution, remote edits or automatic rollback.
 * Preflight is a candidate checklist. Expansion additionally requires observed release data.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { validatePublicData } from './validate-public-data';

type Target = { version: string; build: string; revision: string };
type Stage = 'preflight' | 'expand';
type Json = Record<string, unknown>;
const record = (value: unknown): Json => typeof value === 'object' && value && !Array.isArray(value) ? value as Json : {};
const count = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
const incidents = ['privacyExposures', 'incorrectVacancies', 'lostSaves', 'criticalIncidents'] as const;
const tasks = ['xcodeVerified', 'realDeviceVerified', 'privacyAudit', 'rollbackRehearsed'] as const;
const guardrails = ['tapToDetail10m', 'firstDetailSameSchoolAdded1d', 'twoSchoolsCompared1d', 'reviewed7d', 'firstAddRemoved60s'];

function project(): Target {
  const folder = 'ios/WhereKindergartenNative/';
  const config = readFileSync(folder + 'project.yml', 'utf8');
  const xcode = readFileSync(folder + 'WhereKindergartenNative.xcodeproj/project.pbxproj', 'utf8');
  const version = config.match(/MARKETING_VERSION:\s*"?([\d.]+)"?/)?.[1];
  const build = config.match(/CURRENT_PROJECT_VERSION:\s*"?([\d.]+)"?/)?.[1];
  const values = (name: string) => [...xcode.matchAll(new RegExp('"?'+ name + '"?\\s*=\\s*"?([\\d.]+)"?;', 'g'))]
    .map(match => match[1]);
  const matches = (key: string, value: string) => values(key).length >= 2 && values(key).every(entry => entry === value);
  if (!version || !build || !matches('MARKETING_VERSION', version) || !matches('CURRENT_PROJECT_VERSION', build)
    || JSON.parse(readFileSync('package.json', 'utf8')).version !== version) throw new Error('build mismatch');
  const revision = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  return { revision, version, build };
}

export function releaseTemplate(target: Target) {
  return {
    ...target,
    qa: null,
    checks: Object.fromEntries(tasks.map(name => [name, null])),
    incidents: Object.fromEntries(incidents.map(name => [name, null])),
    live: { version: target.version, build: target.build, closedSessions: null, crashedSessions: null,
      productionReceipts: null, samePopulation: null, baseline: null, candidate: null },
  };
}

function cohortLength(period: Json) {
  if (period.testFlight !== undefined && period.testFlight !== false) return null;
  if (typeof period.version !== 'string' || !/^\d+(\.\d+){1,2}$/.test(period.version) ||
      typeof period.build !== 'string' || !/^\d+(\.\d+){0,2}$/.test(period.build)) return null;
  const dates = [period.from, period.to, period.through];
  const days = dates.map(day => Date.parse(String(day) + 'T00:00:00Z'));
  if (days.some((utc, i) => !Number.isFinite(utc) || new Date(utc).toISOString().slice(0, 10) !== dates[i])) return null;
  if (days[0] > days[1] || days[1] + 7 * 86_400_000 > days[2]) return null;
  return (days[1] - days[0]) / 86_400_000 + 1;
}

function rate(value: unknown) {
  const { numerator, denominator } = record(value);
  return count(numerator) && count(denominator) && denominator >= 100 && numerator <= denominator
    ? numerator / denominator : null;
}

export function assessRelease(target: Target, stage: Stage, evidence: unknown, blockers: string[]) {
  const input = record(evidence), qa = record(input.qa), checks = record(input.checks);
  const live = record(input.live), incidentCounts = record(input.incidents);
  const hold = [...blockers], stop: string[] = [];
  const same = (item: Json) => item.version === target.version && item.build === target.build;
  if (!same(input) || input.revision !== target.revision) hold.push('target');
  for (const key of incidents) {
    const n = incidentCounts[key];
    if (!count(n)) hold.push('unknown:' + key);
    else if (n > 0) stop.push(key);
  }
  if (count(qa.sensitive) && qa.sensitive > 0) stop.push('sensitiveReceipt');
  if (!same(qa) || qa.passed !== true || qa.ordered !== true || qa.invalid !== 0 || qa.sensitive !== 0 ||
      !Array.isArray(qa.checks) || qa.checks.length !== 2 || qa.checks.some(s => s !== 'ok') ||
      qa.devices !== 1 || !count(qa.sessions) || qa.sessions < 2) hold.push('twoColdStarts');
  for (const task of tasks) if (checks[task] !== true) hold.push(task);
  let crashFree: number | null = null;
  if (stage === 'expand') {
    if (!same(live)) hold.push('liveBuild');
    if (live.productionReceipts !== true) hold.push('productionReceipts');
    if (live.samePopulation !== true) hold.push('nonComparable');
    const total = live.closedSessions, crashed = live.crashedSessions;
    if (!count(total) || !count(crashed) || !total || crashed > total) hold.push('sessionCounts');
    else {
      crashFree = (total - crashed) / total;
      if (total < 1000) hold.push('sessionsBelow1000');
      if (crashFree < .995) hold.push('crashFreeBelow995');
    }
    const before = record(live.baseline), after = record(live.candidate);
    const previous = record(before.period), current = record(after.period);
    if (!same(current) || same(previous)) hold.push('journeyBuilds');
    if (!cohortLength(current) || cohortLength(current) !== cohortLength(previous)) hold.push('observationWindows');
    for (const report of [before, after]) {
      if (record(report.audit).invalid !== 0) hold.push('journeyIntegrity');
      if (record(record(report.counts).reviewed7d).pending !== 0) hold.push('incomplete7d');
    }
    for (const metric of guardrails) {
      const a = rate(record(before.rates)[metric]), b = rate(record(after.rates)[metric]);
      if (a === null || b === null) hold.push('sample:' + metric);
      else if ((metric === 'firstAddRemoved60s' ? b - a : a - b) >= .03 - 1e-12) hold.push('regression:' + metric);
    }
  }
  return { target, stage, decision: stop.length ? 'STOP' : hold.length ? 'HOLD' : 'REVIEW',
    stop, hold: [...new Set(hold)], crashFree };
}

function dataBlockers() {
  try {
    const actual = validatePublicData({ allowStale: true });
    const stored = JSON.parse(readFileSync('public/data/freshness.json', 'utf8'));
    const blockers = actual.staleSources.map(source => 'stale:' + source);
    const comparable = (data: unknown) => JSON.stringify(data, (key, value) =>
      ['generatedAt', 'contentAgeHours', 'contentStatus', 'attentionSources', 'overallStatus'].includes(key) ? undefined : value);
    if (comparable(actual) !== comparable(stored)) blockers.push('manifestMismatch');
    return blockers;
  } catch { return ['publicDataInvalid']; }
}

function run() {
  const [stage, filename] = process.argv.slice(2);
  const target = project();
  if (stage === '--template') { console.log(JSON.stringify(releaseTemplate(target), null, 2)); return; }
  if (stage !== 'preflight' && stage !== 'expand') throw new Error('stage');
  const status = execFileSync('git', ['status', '--porcelain'], { encoding: 'utf8' });
  const blockers = dataBlockers();
  try { execFileSync('python3', ['scripts/check-ios-privacy.py'], { stdio: 'pipe' }); }
  catch { blockers.push('privacyManifestUnavailableOrInvalid'); }
  if (status.trim()) blockers.push('uncommittedChanges');
  const evidence = filename ? JSON.parse(readFileSync(filename, 'utf8')) : null;
  const report = assessRelease(target, stage, evidence, blockers);
  console.log(JSON.stringify(report, null, 2));
  process.exitCode = report.decision === 'STOP' ? 3 : report.decision === 'HOLD' ? 1 : 0;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { run(); } catch {
    console.error('HOLD. 배포 후보 버전·빌드·리비전과 입력 파일을 확인하세요. 사용법은 docs/RELEASE_CHECKS.md를 참조하세요.');
    process.exitCode = 2;
  }
}
