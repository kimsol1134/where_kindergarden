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
