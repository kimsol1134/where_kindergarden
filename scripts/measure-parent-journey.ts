/**
 * Local, read-only schema-2 group metrics. Accept one authorized Mixpanel event per
 * JSONL line via stdin. Keep an allow-list of analysis fields in memory, emit only
 * aggregate counts, and never print the input, a device ID or an individual path.
 */
import { createInterface } from 'node:readline';
import { pathToFileURL } from 'node:url';

const second = 1000;
const day = 86_400 * second;
const week = 7 * day;
const tenMinutes = 600 * second;
const names = new Set([
  'Experiment Viewed', 'Area Correction Reported', 'Review Link Tapped',
  'App Launched', 'Search Executed', 'Result Tapped', 'Detail Opened', 'Comparison Added',
  'Comparison Removed', 'Review Viewer Closed', 'Compare Viewed', 'Favorite Added', 'Schedule Search Submitted', 'Schedule Results Viewed',
  'Consultation Questions Saved', 'Consultation Questions Opened', 'Consultation Status Changed',
  'Compare Share Initiated', 'Compare Share Result',
]);
type AnyRow = Record<string, unknown>;
type Entry = {
  at: number; name: string; version?: string; build?: string; experiment?: string; arm?: string;
  comparison?: string; change?: string; undo: boolean; done: boolean; matched: boolean;
  query?: string; search?: string; direct: boolean; results?: number; school?: string;
  source?: string; session?: string; flow?: string; count?: number; saved?: number; share?: string; outcome?: string;
};
export type StudyID = 'area_v1' | 'comparison_v1' | 'consultation_v1';
type Options = { from: string; to: string; through: string; version?: string; build?: string; testFlight?: boolean;
  experiment?: { id: StudyID; arm: 'A' | 'B' } };
const text = (value: unknown) => typeof value === 'string' && value.length > 0 && value.length <= 255 ? value : undefined;
const integer = (value: unknown) => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : undefined;
function record(row: unknown): AnyRow | undefined {
  return row && typeof row === 'object' && !Array.isArray(row) ? row as AnyRow : undefined;
}
function kstDay(value: string) {
  const utc = Date.parse(value + 'T00:00:00Z');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(utc) || new Date(utc).toISOString().slice(0, 10) !== value) {
    throw new Error('Expected valid KST calendar days in YYYY-MM-DD format');
  }
  return utc - 9 * 3600 * second;
}

export function ratio(numerator: number, denominator: number, minimum = 100) {
  if (denominator === 0) return { numerator, denominator, rate: null, interval95: null, belowMinimum: true };
  const rate = numerator / denominator;
  const z = 1.95996398454;
  const scale = 1 + z ** 2 / denominator;
  const center = (rate + z ** 2 / (2 * denominator)) / scale;
  const width = z * Math.sqrt(rate * (1 - rate) / denominator + z ** 2 / (4 * denominator ** 2)) / scale;
  return { numerator, denominator, rate, interval95: [Math.max(0, center - width), Math.min(1, center + width)],
    belowMinimum: denominator < minimum };
}

export function createJourneyReport(options: Options) {
  const start = kstDay(options.from);
  const end = kstDay(options.to) + day;
  const observed = kstDay(options.through) + day;
  if (end <= start || observed < end) throw new Error('Check the cohort and observation dates');
  if (options.version && !/^\d+(\.\d+){1,2}$/.test(options.version) ||
      options.build && (!options.version || !/^\d+(\.\d+){0,2}$/.test(options.build))) {
    throw new Error('Invalid version or build filter');
  }
  const devices = new Map<string, Entry[]>();
  const audit = { ignored: 0, invalid: 0, counted: 0, duplicate: 0 };
  const dedup = new Set<string>();
  function accept(input: unknown) {
    const raw = record(input);
    const p = record(raw?.properties);
    const name = text(raw?.event);
    if (!name || !p) { audit.invalid++; return; }
    if (!names.has(name) || p.analytics_schema !== 2 || p.is_testflight !== Boolean(options.testFlight)) {
      audit.ignored++; return;
    }
    const subject = text(p.distinct_id);
    const time = typeof p.time === 'number' && Number.isFinite(p.time) ? p.time : 0;
    if (!subject || time <= 0) { audit.invalid++; return; }
    const at = Math.round(time < 1e12 ? time * second : time);
    if (at < start || at >= observed) { audit.ignored++; return; }
    const insert = text(p.$insert_id);
    if (insert) {
      const key = JSON.stringify([subject, name, insert]);
      if (dedup.has(key)) { audit.duplicate++; return; }
      dedup.add(key);
    }
    const rows = devices.get(subject) ?? [];
    rows.push({ name, at, version: text(p.app_version), build: text(p.build_number),
      experiment: text(p.experiment_id), arm: text(p.experiment_arm),
      comparison: text(p.comparison_id), matched: p.matched_comparison === true,
      change: text(p.change_id), undo: p.is_undo === true, done: p.is_done === true && p.is_undo === false,
      search: text(p.search_id), query: text(p.query_type), results: integer(p.result_count), direct: p.is_direct === true,
      source: name === 'Search Executed' ? text(p.trigger) : text(p.source), session: text(p.session_id), flow: text(p.flow_id), school: text(p.kindercode),
      count: integer(p.compare_count), saved: integer(p.question_count), share: text(p.share_id), outcome: text(p.result) });
    devices.set(subject, rows);
    audit.counted++;
  }

  function report() {
    const metrics = {
      reviewed7d: { eligible: 0, pending: 0, matched: 0, completed: 0, both: 0, any: 0 },
      search10m: { eligible: 0, pending: 0, opened: 0, corrected: 0 },
      assignment: { enrolled: 0, exposed: 0, mixed: 0, missing: 0, tagGaps: 0 },
      direct10m: { eligible: 0, pending: 0, opened: 0 },
      emptyKeyword10m: { eligible: 0, pending: 0, recovered: 0 },
      submittedKeywords: { devices: 0, total: 0, empty: 0 },
      launchFirstAdd1d: { eligible: 0, reachedTwo: 0 },
      add1d: { eligible: 0, pending: 0, reachedTwo: 0 },
      quickRemoval60s: { eligible: 0, pending: 0, removed: 0 },
      reviewReturn1d: { eligible: 0, pending: 0, sameSchool: 0 },
      detail1d: { eligible: 0, pending: 0, sameSchool: 0, openedReview: 0 },
      launch1d: { eligible: 0, pending: 0, compared: 0, scheduled: 0 },
      schedule1d: { eligible: 0, pending: 0, saved: 0 },
      question7d: { eligible: 0, pending: 0, reopened: 0, completed: 0, missingSession: 0 },
      shares: { attempts: 0, reported: 0, failed: 0, unconfirmed: 0, conflicting: 0 },
    };
    const target = (row: Entry) => (!options.version || row.version === options.version) &&
      (!options.build || row.build === options.build);
    const included = (row: Entry) => row.at >= start && row.at < end && target(row);
    for (const events of devices.values()) {
      let sorted = events.toSorted((a, b) => a.at - b.at);
      const assignment = options.experiment;
      if (assignment) {
        // Assign by first eligible launch. Exposure is a diagnostic and never a post-treatment filter.
        const launch = sorted.find(e => included(e) && e.name === 'App Launched');
        if (!launch) continue;
        if (launch.experiment !== assignment.id || !['A', 'B'].includes(launch.arm ?? '')) {
          metrics.assignment.missing++;
          continue;
        }
        if (launch.arm !== assignment.arm) continue;
        metrics.assignment.enrolled++;
        sorted = sorted.filter(e => e.at >= launch.at);
        if (sorted.some(e => e.experiment === assignment.id && !!e.arm && e.arm !== launch.arm)) {
          metrics.assignment.mixed++;
        }
        if (sorted.some(e => target(e) && (e.experiment !== assignment.id || !e.arm))) metrics.assignment.tagGaps++;
        if (sorted.some(e => included(e) && e.name === 'Experiment Viewed' && e.experiment === assignment.id &&
          e.arm === assignment.arm)) metrics.assignment.exposed++;
      }
      const cohort = sorted.filter(included);
      const isSearch = (e: Entry) => e.name === 'Search Executed';
      const direct = (e: Entry) => isSearch(e) && e.direct;
      const seen = (e: Entry) => e.name === 'Compare Viewed' && (e.count ?? 0) >= 2;
      const saved = (e: Entry) => e.name === 'Consultation Questions Saved' && (e.saved ?? 0) > 0;
      const undone = new Set(sorted.filter(e => e.name === 'Consultation Status Changed' && e.undo && e.change)
        .map(e => e.change));
      const completed = (e: Entry) => e.name === 'Consultation Status Changed' && e.done && !!e.change && !undone.has(e.change);
      const window = (trigger: (e: Entry) => boolean, width: number, out: { eligible: number; pending: number }) => {
        const anchor = cohort.find(trigger);
        if (!anchor) return;
        if (anchor.at + width > observed) { out.pending++; return; }
        out.eligible++;
        return sorted.filter(row => row.at >= anchor.at && row.at < anchor.at + width);
      };
      const added = (e: Entry) => e.name === 'Comparison Added' && e.source !== 'replace_undo' && !!e.school;
      let submittedKeyword = false;
      for (const event of cohort) {
        if (direct(event) && event.query === 'keyword' && event.source === 'submit' && event.results !== undefined) {
          submittedKeyword = true;
          metrics.submittedKeywords.total++;
          if (event.results === 0) metrics.submittedKeywords.empty++;
        }
      }
      if (submittedKeyword) metrics.submittedKeywords.devices++;
      const firstAdd = (e: Entry) => added(e) && e.count === 1;
      const adding = window(firstAdd, day, metrics.add1d);
      const addedSchool = adding?.find(firstAdd)?.school;
      if (adding?.some(e => added(e) && e.school !== addedSchool && (e.count ?? 0) >= 2)) metrics.add1d.reachedTwo++;
      const quick = window(added, 60 * second, metrics.quickRemoval60s);
      const original = quick?.find(added)?.school;
      if (quick?.some(e => e.name === 'Comparison Removed' && e.school === original)) metrics.quickRemoval60s.removed++;
      const closed = (e: Entry) => e.name === 'Review Viewer Closed' && !!e.school;
      const returned = window(closed, day, metrics.reviewReturn1d);
      const reviewedSchool = returned?.find(closed)?.school;
      if (returned?.some(e => e.school === reviewedSchool && (added(e) || e.name === 'Favorite Added'))) {
        metrics.reviewReturn1d.sameSchool++;
      }
      const review = window(direct, week, metrics.reviewed7d);
      if (review) {
        const compared = new Set(review.filter(e => seen(e) && e.comparison).map(e => e.comparison));
        const matched = review.some(e => (saved(e) || e.name === 'Favorite Added') && e.matched && e.comparison &&
          compared.has(e.comparison) && review.some(v => seen(v) && v.comparison === e.comparison && v.at <= e.at));
        const done = review.some(completed);
        if (matched) metrics.reviewed7d.matched++;
        if (done) metrics.reviewed7d.completed++;
        if (matched && done) metrics.reviewed7d.both++;
        if (matched || done) metrics.reviewed7d.any++;
      }
      const tapped = (rows: Entry[], keywordOnly = false) => rows.filter(e => e.name === 'Result Tapped' && e.search && e.school &&
        rows.some(s => isSearch(s) && s.at <= e.at && s.search === e.search &&
          (!keywordOnly || s.query === 'keyword' && (s.results ?? 0) > 0)));
      for (const [predicate, count] of [[isSearch, metrics.search10m], [direct, metrics.direct10m]] as const) {
        const rows = window(predicate, tenMinutes, count);
        if (count === metrics.search10m && rows?.some(e => e.name === 'Area Correction Reported')) {
          metrics.search10m.corrected++;
        }
        if (rows && tapped(rows).some(tap => rows.some(e => e.name === 'Detail Opened' && e.at >= tap.at &&
            e.school === tap.school && e.search === tap.search))) count.opened++;
      }
      const empty = window(e => isSearch(e) && e.query === 'keyword' && e.results === 0, tenMinutes, metrics.emptyKeyword10m);
      if (empty && tapped(empty, true).length) metrics.emptyKeyword10m.recovered++;
      const detail = window(e => e.name === 'Detail Opened' && !!e.school, day, metrics.detail1d);
      if (detail) {
        const school = detail.find(e => e.name === 'Detail Opened' && !!e.school)!.school;
        if (detail.some(e => e.name === 'Review Link Tapped' && e.school === school)) metrics.detail1d.openedReview++;
        if (detail.some(e => e.name === 'Comparison Added' && e.school === school && e.source !== 'replace_undo')) {
          metrics.detail1d.sameSchool++;
        }
      }
      const launch = window(e => e.name === 'App Launched', day, metrics.launch1d);
      if (launch?.some(seen)) metrics.launch1d.compared++;
      // Restrict this funnel to empty lists at the first addition after a cold start.
      // A device starting with a previous selection cannot complete both steps.
      const first = launch?.find(added);
      if (first && first.count === 1) {
        metrics.launchFirstAdd1d.eligible++;
        if (launch?.some(e => added(e) && e.at >= first.at && e.school !== first.school && (e.count ?? 0) >= 2)) {
          metrics.launchFirstAdd1d.reachedTwo++;
        }
      }
      if (launch?.some(e => e.name === 'Schedule Search Submitted')) metrics.launch1d.scheduled++;
      const positive = (e: Entry) => e.name === 'Schedule Results Viewed' && (e.results ?? 0) > 0 && !!e.flow;
      const schedule = window(positive, day, metrics.schedule1d);
      if (schedule?.some(e => saved(e) && e.source === 'schedule' &&
          schedule.some(s => positive(s) && s.flow === e.flow && s.at <= e.at))) metrics.schedule1d.saved++;
      const questions = window(saved, week, metrics.question7d);
      if (questions) {
        const session = questions.find(saved)!.session;
        if (!session) metrics.question7d.missingSession++;
        else if (questions.some(e => e.name === 'Consultation Questions Opened' && !!e.session && e.session !== session)) {
          metrics.question7d.reopened++;
        }
        if (questions.some(completed)) metrics.question7d.completed++;
      }
      const attempts = new Map(cohort.filter(e => e.name === 'Compare Share Initiated' && e.share).map(e => [e.share, e]));
      for (const [id, attempt] of attempts) {
        metrics.shares.attempts++;
        const results = new Set(sorted.filter(e => e.name === 'Compare Share Result' && e.share === id && e.at >= attempt.at)
          .map(e => e.outcome).filter(value => ['completed', 'cancelled', 'failed', 'copied', 'handoff_succeeded', 'unconfirmed']
            .includes(value ?? '')));
        if (results.size > 1) metrics.shares.conflicting++;
        if (results.size !== 1) continue;
        metrics.shares.reported++;
        if (results.has('failed')) metrics.shares.failed++;
        if (results.has('unconfirmed')) metrics.shares.unconfirmed++;
      }
    }
    const { reviewed7d, search10m, direct10m, emptyKeyword10m, detail1d, launch1d, schedule1d, question7d, shares } = metrics;
    return { period: options, audit: { ...audit }, counts: metrics, rates: {
      reviewed7d: ratio(reviewed7d.any, reviewed7d.eligible),
      tapToDetail10m: ratio(search10m.opened, search10m.eligible),
      // The explicit correction option exists only during area_v1. Absence elsewhere is not zero.
      ...(options.experiment?.id === 'area_v1'
        ? { areaCorrection10m: ratio(search10m.corrected, search10m.eligible) } : {}),
      firstDetailReview1d: ratio(detail1d.openedReview, detail1d.eligible),
      directToDetail10m: ratio(direct10m.opened, direct10m.eligible),
      recovered10m: ratio(emptyKeyword10m.recovered, emptyKeyword10m.eligible),
      submittedKeywordZeroRate: ratio(metrics.submittedKeywords.empty, metrics.submittedKeywords.total),
      secondSchool1d: ratio(metrics.add1d.reachedTwo, metrics.add1d.eligible),
      launchSecondSchool1d: ratio(metrics.launchFirstAdd1d.reachedTwo, metrics.launchFirstAdd1d.eligible),
      firstAddRemoved60s: ratio(metrics.quickRemoval60s.removed, metrics.quickRemoval60s.eligible),
      reviewSameSchoolAction1d: ratio(metrics.reviewReturn1d.sameSchool, metrics.reviewReturn1d.eligible),
      firstDetailSameSchoolAdded1d: ratio(detail1d.sameSchool, detail1d.eligible),
      twoSchoolsCompared1d: ratio(launch1d.compared, launch1d.eligible),
      scheduleSubmitted1d: ratio(launch1d.scheduled, launch1d.eligible),
      sameFlowSaved1d: ratio(schedule1d.saved, schedule1d.eligible, 30),
      completed7d: ratio(question7d.completed, question7d.eligible, 30),
      manualReopen7d: ratio(question7d.reopened, question7d.eligible - question7d.missingSession, 30),
      shareStatusCoverage: ratio(shares.reported, shares.attempts, 30),
      observedShareFailure: ratio(shares.failed, shares.reported - shares.unconfirmed, 30),
    } };
  }
  return { accept, report };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [from, to, through, version, build] = process.argv.slice(2);
  const tracker = createJourneyReport({ from, to, through, version, build });
  const lines = createInterface({ input: process.stdin, crlfDelay: Infinity });
  let number = 0;
  lines.on('line', line => {
    number++;
    if (!line.trim()) return;
    try { tracker.accept(JSON.parse(line)); }
    catch { throw new Error('Invalid input at line ' + number); }
  });
  lines.on('close', () => {
    const summary = tracker.report();
    console.log(JSON.stringify(summary, null, 2));
    if (summary.audit.invalid || !summary.audit.counted) process.exitCode = 1;
  });
}
