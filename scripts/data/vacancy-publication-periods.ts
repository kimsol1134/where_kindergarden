import publicationPeriods from './vacancy-periods.json';

export { publicationPeriods };
export const scheduleUrl = 'https://www.go-firstschool.go.kr/PAMS_SS/selectHm10mGridList.do';

// Only accept the range explicitly labelled as vacancy publication on the
// official admissions homepage. Other ranges there are for recruitment.
export function parseOfficialVacancyPeriod(html: string, year: string) {
  const text = html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>|&nbsp;|&#160;/g, ' ').replace(/\s+/g, ' ');
  const found = text.match(/(\d{4})년\s*(\d{1,2})월\s*(\d{1,2})일(?:\s*\([월화수목금토일]\))?\s*[~～]\s*(?:(\d{4})년\s*)?(\d{1,2})월\s*(\d{1,2})일(?:\s*\([월화수목금토일]\))?\s*결원\s*정보\s*안내\s*기간/u);
  if (!found || found[1] !== year || (found[4] && found[4] !== year)) return null;
  const dates = [[found[2], found[3]], [found[5], found[6]]].map(([month, day]) =>
    `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`);
  if (dates.some((date) => !Number.isFinite(Date.parse(date)) ||
    new Date(date).toISOString().slice(0, 10) !== date) || dates[0] >= dates[1]) return null;
  return { opensOn: dates[0], closesOn: dates[1], source: scheduleUrl };
}

export function koreanDate(date: Date): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(date);
}

export function vacancyClosure(date: Date, periods = publicationPeriods) {
  const today = koreanDate(date);
  const previous = periods.findLast((period) => period.closesOn < today);
  if (!previous) return null;
  const next = periods.find((period) => period.opensOn > previous.closesOn);
  if (next ? today >= next.opensOn : today.slice(0, 4) !== previous.closesOn.slice(0, 4)) return null;
  return {
    closedAfter: previous.closesOn,
    nextOpensOn: next?.opensOn ?? null,
    scheduleSource: next?.source ?? previous.source,
  };
}

/** A regional announcement is provisional until the central portal agrees. */
export function shouldCheckPublication(now: Date, periods = publicationPeriods): boolean {
  const today = koreanDate(now);
  const period = periods.find(item => item.opensOn.startsWith(today.slice(0, 4)));
  if (!period) return true;
  const remaining = Date.parse(period.opensOn) - Date.parse(today);
  return period.source !== scheduleUrl && remaining <= 14 * 86_400_000 && today <= period.closesOn;
}

export function verifiedPublication(now: Date, year: string, periods = publicationPeriods) {
  const today = koreanDate(now);
  const active = periods.find(period => period.opensOn <= today && today <= period.closesOn);
  if (!active || active.source !== scheduleUrl || !active.opensOn.startsWith(year + '-')) {
    throw new Error('Unverified vacancy period or school year. Retaining prior publication.');
  }
  return active;
}
