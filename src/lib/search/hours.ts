export interface SchoolHours { start: number; end: number }

function minute(value: string) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match || +match[1] > 23 || +match[2] > 59) return null;
  return +match[1] * 60 + +match[2];
}

export function parseHours(value?: string | null): SchoolHours | null {
  if (typeof value !== 'string') return null;
  const parts = value.split(/[~–-]/);
  if (parts.length !== 2) return null;
  const start = minute(parts[0]);
  const end = minute(parts[1]);
  return start !== null && end !== null && start < end ? { start, end } : null;
}

export function timeLabel(value: number) {
  return String(Math.floor(value / 60)).padStart(2, '0') + ':' + String(value % 60).padStart(2, '0');
}

export function closingTime(value?: string | null) {
  const hours = parseHours(value);
  return hours ? '공시 종료 ' + timeLabel(hours.end) : '종료 시각 확인 필요';
}

export function intervalLabel(hours: SchoolHours) {
  return timeLabel(hours.start) + '–' + timeLabel(hours.end);
}

/** Compare a complete set only. A missing time must never count as a match. */
export function hoursComparison(hours: (SchoolHours | null)[]): string | null {
  if (hours.length < 2) return null;
  const known = hours.filter((value): value is SchoolHours => value !== null);
  const missing = hours.length - known.length;
  if (missing) return `${missing}곳의 공시 운영시간을 확인할 수 없어요.`;
  const spread = (values: number[]) => Math.max(...values) - Math.min(...values);
  const start = spread(known.map(hour => hour.start));
  const end = spread(known.map(hour => hour.end));
  if (!start && !end) return `모두 공시 운영시간이 같아요. ${intervalLabel(known[0])}`;
  if (!start) return `공시 시작 시각은 같고 종료 시각은 최대 ${end}분 차이예요.`;
  if (!end) return `공시 종료 시각은 같고 시작 시각은 최대 ${start}분 차이예요.`;
  return `공시 시작 시각은 최대 ${start}분, 종료 시각은 최대 ${end}분 차이예요.`;
}

export const covers = (disclosure: SchoolHours | null, requested: SchoolHours) =>
  disclosure !== null && disclosure.start <= requested.start && disclosure.end >= requested.end;

export function fitNote(disclosure: SchoolHours | null, requested: SchoolHours) {
  if (!disclosure) return '공시 시간을 확인할 수 없어요.';
  if (!covers(disclosure, requested)) return '희망 시간대를 모두 포함하지 않아요.';
  const atStart = disclosure.start === requested.start;
  const atEnd = disclosure.end === requested.end;
  if (atStart && atEnd) return '등원과 하원이 모두 공시 경계 시각이에요. 두 시각 모두 가능한지 물어보세요.';
  if (atStart) return '등원이 공시 시작과 같아요. 이때 맡길 수 있는지 확인하세요.';
  if (atEnd) return '하원이 공시 종료와 같아요. 이때 데려갈 수 있는지 확인하세요.';
  return '공시 시작 ' + (requested.start - disclosure.start) + '분 뒤 등원 · 종료 ' + (disclosure.end - requested.end) + '분 전 하원';
}

export function timeSuggestions(rows: { operationHours?: string | null }[], requested: SchoolHours) {
  const disclosures = rows.map(row => parseHours(row.operationHours));
  return [15, 30].flatMap(delta => [
    { start: requested.start + delta, end: requested.end, label: '등원 ' + delta + '분 늦게' },
    { start: requested.start, end: requested.end - delta, label: '하원 ' + delta + '분 일찍' },
    { start: requested.start + delta, end: requested.end - delta, label: '양쪽 ' + delta + '분씩 조정' },
  ]).filter(option => option.start < option.end).map(({ start, end, label }) => ({
    hours: { start, end }, label, count: disclosures.filter(hours => covers(hours, { start, end })).length,
  }));
}
