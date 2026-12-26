/**
 * Read aggregate Search Window rows only, one JSONL row per day/platform/mode/stage.
 * Usage: pnpm exec tsx scripts/measure-web-windows.ts FROM TO THROUGH < counts.jsonl
 * Inclusive KST days. THROUGH must be a closed day after the last cohort day.
 */
import { createInterface } from 'node:readline';
import { pathToFileURL } from 'node:url';
import type { WindowStage } from '../src/lib/web-milestones';
import { koreanDay } from '../src/lib/vacancy/presentation';

const stages: WindowStage[] = ['started', 'detail', 'comparison', 'question'];
const platforms = ['android_web', 'ios_web', 'other_web'];
const modes = ['browser', 'standalone'];
const columns = ['count', 'mode', 'platform', 'stage', 'start_day'];
const day = 86_400_000;

function date(value: string) {
  const parsed = Date.parse(value + 'T00:00:00Z');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(parsed) ||
      new Date(parsed).toISOString().slice(0, 10) !== value) throw new Error('날짜 형식을 확인하세요.');
  return parsed;
}

function integer(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

export function webWindowReport(from: string, to: string, through: string, today = koreanDay(new Date())) {
  const first = date(from);
  const last = date(to);
  if (first > last || last >= date(through) || date(through) >= date(today))
    throw new Error('종료일 다음 날까지 수집이 끝난 기간만 사용할 수 있습니다.');
  const days = (last - first) / day + 1;
  type Counts = Partial<Record<WindowStage, number>>;
  const data = new Map<string, Map<string, Counts>>();
  function accept(value: unknown) {
    if (!value || typeof value !== 'object' || Array.isArray(value) ||
        Object.keys(value).sort().join(',') !== columns.join(',')) throw new Error('집계 열 5개만 입력하세요.');
    const row = value as Record<string, unknown>;
    const { start_day: key, stage, platform, mode, count } = row;
    if (typeof key !== 'string' || date(key) < first || date(key) > last ||
        typeof platform !== 'string' || !platforms.includes(platform) ||
        typeof mode !== 'string' || !modes.includes(mode) ||
        typeof stage !== 'string' || !stages.includes(stage as WindowStage) || !integer(count))
      throw new Error('기간, 플랫폼, 모드, 단계와 집계 수를 확인하세요.');
    const group = platform + '/' + mode;
    if (!data.has(group)) data.set(group, new Map());
    const daily = data.get(group)!;
    if (!daily.has(key)) daily.set(key, {});
    const counts = daily.get(key)!;
    if (Object.hasOwn(counts, stage)) throw new Error('같은 날짜와 그룹의 단계가 중복됐습니다.');
    counts[stage as WindowStage] = count;
  }
  function report() {
    const groups = platforms.flatMap(platform => modes.map(mode => {
      const daily = data.get(platform + '/' + mode);
      if (!daily) return { platform, mode, status: 'no_data' };
      const total = { started: 0, detail: 0, comparison: 0, question: 0 };
      for (const counts of daily.values()) {
        if (stages.some(stage => counts[stage] === undefined))
          return { platform, mode, status: 'missing_stage' };
        for (const stage of stages) {
          if (counts[stage]! > counts.started!) throw new Error('단계 건수가 시작 건수를 초과했습니다.');
          total[stage] += counts[stage]!;
          if (!integer(total[stage])) throw new Error('집계 범위를 확인하세요.');
        }
      }
      if (daily.size !== days) return { platform, mode, status: 'missing_day', daysProvided: daily.size };
      const rate = (count: number) => total.started ? count / total.started : null;
      return {
        platform, mode, status: total.started ? 'observed' : 'zero_windows',
        windows: total.started, below100Windows: total.started < 100,
        detail: { reached: total.detail, rate: rate(total.detail) },
        comparison: { reached: total.comparison, rate: rate(total.comparison) },
        question: { reached: total.question, rate: rate(total.question) },
      };
    }));
    return { from, to, through, days, unit: '10-minute tab windows, not unique users', groups };
  }
  return { accept, report };
}

async function run() {
  const [from, to, through] = process.argv.slice(2);
  const analysis = webWindowReport(from, to, through);
  for await (const line of createInterface({ input: process.stdin, crlfDelay: Infinity }))
    if (line.trim()) analysis.accept(JSON.parse(line));
  const result = analysis.report();
  console.log(JSON.stringify(result, null, 2));
  if (result.groups.some(group => group.status.startsWith('missing_')) ||
      !result.groups.some(group => group.status === 'observed')) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  run().catch(() => {
    console.error('기간과 집계 JSONL을 확인하세요. 원문과 식별자는 입력하지 마세요.');
    process.exitCode = 2;
  });
}
