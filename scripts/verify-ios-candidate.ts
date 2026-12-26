/**
 * Offline check for the last two scripted cold starts on one QA device.
 * The daily counts check can warn about missing events but cannot prove order.
 * Read authorized JSONL from stdin. Never write a device, session, query or school.
 */
import { createInterface } from 'node:readline';
import { pathToFileURL } from 'node:url';
import type { Build } from './check-ios-receipts';

type Receipt = {
  name: string; at: number; search?: string; school?: string; direct: boolean; compared: boolean;
};
const required = ['App Launched', 'Session Started', 'Search Executed', 'Result Tapped', 'Detail Opened', 'Compare Viewed'];
const text = (value: unknown) => typeof value === 'string' && value.length > 0 && value.length <= 255 ? value : undefined;
const record = (value: unknown) => value && typeof value === 'object' && !Array.isArray(value)
  ? value as Record<string, unknown> : undefined;
const privateProperty = /^(?:\$?lat(?:itude)?|\$?lon(?:gitude)?|lng|coordinate[s]?|address|query|keyword|search_(?:term|text|query)|question[s]?|question_text|phone|url|share_url|memo|email|raw_query)$/i;

function checkRun(events: Receipt[]) {
  const launch = events.find(e => e.name === 'App Launched');
  if (!launch || events.filter(e => e.name === 'App Launched').length !== 1) return 'launch_count';
  if (events.filter(e => e.name === 'Session Started').length !== 1) return 'cold_start';
  const searches = events.filter(e => e.name === 'Search Executed' && e.direct && e.search && e.at >= launch.at);
  if (!searches.length) return 'direct_search';
  const taps = events.filter(e => e.name === 'Result Tapped' && e.school &&
    searches.some(search => e.search === search.search && e.at >= search.at));
  if (!taps.length) return 'linked_tap';
  const details = events.filter(e => e.name === 'Detail Opened' &&
    taps.some(tap => tap.school === e.school && tap.search === e.search && e.at >= tap.at));
  if (!details.length) return 'linked_detail';
  return events.some(e => e.compared && details.some(detail => detail.at <= e.at)) ? 'ok' : 'two_schools';
}

export function qaReceipts(target: Build) {
  if (!/^\d+(\.\d+){1,2}$/.test(target.version) || !/^\d+(\.\d+){0,2}$/.test(target.build)) {
    throw new Error('Expected a version and build');
  }
  const sessions = new Map<string, Receipt[]>();
  const devices = new Set<string>();
  const seen = new Set<string>();
  let invalid = 0, sensitive = 0, duplicate = 0;
  function accept(input: unknown) {
    const row = record(input);
    const name = text(row?.event);
    const p = record(row?.properties);
    if (!p || !name) { invalid++; return; }
    if (p.is_testflight !== true || p.app_version !== target.version || p.build_number !== target.build) return;
    if (Object.keys(p).some(key => privateProperty.test(key))) sensitive++;
    if (!required.includes(name)) return;
    const user = text(p.distinct_id), session = text(p.session_id);
    if (!user || !session || p.analytics_schema !== 2 || typeof p.time !== 'number' ||
        !Number.isFinite(p.time) || p.time <= 0) { invalid++; return; }
    if (name === 'Session Started' && p.entry !== 'cold_start') {
      // A scripted QA pair must be a fresh process launch each time.
      invalid++;
      return;
    }
    const insert = text(p.$insert_id);
    if (insert) {
      const key = JSON.stringify([user, name, insert]);
      if (seen.has(key)) { duplicate++; return; }
      seen.add(key);
    }
    devices.add(user);
    const events = sessions.get(session) ?? [];
    events.push({ name, at: p.time < 1e12 ? p.time * 1000 : p.time, search: text(p.search_id), school: text(p.kindercode),
      direct: p.is_direct === true, compared: name === 'Compare Viewed' && typeof p.compare_count === 'number'
        && [2, 3].includes(p.compare_count) && p.source === 'personal' });
    sessions.set(session, events);
  }

  function report() {
    const runs = [...sessions.values()].map(events => events.toSorted((a, b) => a.at - b.at))
      .toSorted((a, b) => a[0].at - b[0].at);
    const checks = runs.slice(-2).map(checkRun);
    const ordered = runs.length >= 2 && runs.at(-2)!.at(-1)!.at < runs.at(-1)![0].at;
    return { ...target, devices: devices.size, sessions: runs.length, invalid, sensitive, duplicate,
      checks, ordered, passed: ordered && devices.size === 1 && !invalid && !sensitive && checks.every(s => s === 'ok') };
  }
  return { accept, report };
}

async function run() {
  const [version, build] = process.argv.slice(2);
  const checker = qaReceipts({ version, build });
  const lines = createInterface({ input: process.stdin, crlfDelay: Infinity });
  for await (const line of lines) {
    if (line.trim()) checker.accept(JSON.parse(line));
  }
  const result = checker.report();
  console.log(JSON.stringify(result, null, 2));
  if (!result.passed) process.exitCode = 1;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  run().catch(() => {
    console.error('QA 데이터를 읽을 수 없습니다. 버전, 빌드와 JSONL 형식을 확인하세요.');
    process.exitCode = 2;
  });
}
