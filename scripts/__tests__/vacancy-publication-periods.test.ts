import { describe, expect, it } from 'vitest';
import { parseOfficialVacancyPeriod, publicationPeriods, vacancyClosure } from '../data/vacancy-publication-periods';

describe('official vacancy publication periods in Korea', () => {
  it('uses a newly announced year from the labelled portal schedule', () => {
    const html = '<p>2028년 03월 06일(월)~&nbsp; 10월 06일(금)</p><b>결원 정보 안내 기간 입니다.</b>';
    const period = parseOfficialVacancyPeriod(html, '2028');
    expect(period?.opensOn).toBe('2028-03-06');
    expect(period?.closesOn).toBe('2028-10-06');
    expect(vacancyClosure(new Date('2028-02-01'), [...publicationPeriods, period!])?.nextOpensOn).toBe('2028-03-06');
    expect(vacancyClosure(new Date('2028-03-06'), [...publicationPeriods, period!])).toBeNull();
    expect(parseOfficialVacancyPeriod(html.replace('결원 정보', '추가모집'), '2028')).toBeNull();
    expect(parseOfficialVacancyPeriod(html.replace('03월 06일', '02월 31일'), '2028')).toBeNull();
    expect(parseOfficialVacancyPeriod(html, '2029')).toBeNull();
  });

  it('keeps the last published day open and closes at midnight in Seoul', () => {
    expect(vacancyClosure(new Date('2026-10-08T14:59:59Z'))).toBeNull();
    expect(vacancyClosure(new Date('2026-10-08T15:00:00Z'))?.nextOpensOn).toBe('2027-03-02');
  });

  it('keeps the closure across New Year and resumes on the published reopening day', () => {
    expect(vacancyClosure(new Date('2027-01-01T00:00:00Z'))?.closedAfter).toBe('2026-10-08');
    expect(vacancyClosure(new Date('2027-03-01T14:59:59Z'))?.nextOpensOn).toBe('2027-03-02');
    expect(vacancyClosure(new Date('2027-03-01T15:00:00Z'))).toBeNull();
  });

  it('does not invent a reopening date or indefinitely suspend an unannounced year', () => {
    expect(vacancyClosure(new Date('2027-11-01T00:00:00Z'))).toMatchObject({
      closedAfter: '2027-10-08', nextOpensOn: null,
    });
    expect(vacancyClosure(new Date('2028-01-01T00:00:00Z'))).toBeNull();
  });
});
