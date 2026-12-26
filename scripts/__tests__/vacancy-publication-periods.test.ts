import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SIGUNGU_CODES } from '../data/sigungu-codes';
import { parseOfficialVacancyPeriod, publicationPeriods, vacancyClosure } from '../data/vacancy-publication-periods';

describe('official vacancy publication periods in Korea', () => {
  it('checks that the native completeness threshold agrees with the official district list', () => {
    const models = readFileSync('ios/NativeApp/Sources/Models/VacancyModels.swift', 'utf8');
    expect(Number(models.match(/static let expectedRegions = (\d+)/)?.[1])).toBe(SIGUNGU_CODES.length);
  });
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

describe('safe reopening', () => {
  it('rechecks the provisional opening and holds previous data until centrally confirmed', async () => {
    const { shouldCheckPublication, verifiedPublication, scheduleUrl } = await import('../data/vacancy-publication-periods');
    const now = new Date('2027-03-02T01:00:00Z');
    const provisional = [{ opensOn: '2027-03-02', closesOn: '2027-10-08', source: 'regional' }];
    expect(shouldCheckPublication(new Date('2027-02-28'), provisional)).toBe(true);
    expect(() => verifiedPublication(now, '2027', provisional)).toThrow(/Unverified/);
    const confirmed = [{ ...provisional[0], source: scheduleUrl }];
    expect(verifiedPublication(now, '2027', confirmed)).toEqual(confirmed[0]);
    expect(() => verifiedPublication(now, '2026', confirmed)).toThrow(/Unverified/);
    expect(() => verifiedPublication(new Date('2027-03-01T14:59:59Z'), '2027', confirmed)).toThrow(/Unverified/);
  });

  it('rejects partial, cross-day, wrong-year and inconsistent snapshots before publication', async () => {
    const { assertPublishableVacancy } = await import('../data/vacancy-safety');
    const now = new Date('2027-03-02T01:00:00Z');
    const item = {
      kindercode: 'a', name: '원', address: '동', aidYear: '2027', vacancyCount: 1,
      phone: null, updatedAt: null, preschCd: '1', upperEduOfficeCd: '2', eduOfficeCd: '3', foundType: '사립',
      detail: [{ rowNo: 1, age: '3세', course: '일반', vacancyCount: 1 }],
    };
    const quality = {
      status: 'complete' as const, regionsFailed: 0, regionsRequested: 1, regionsSucceeded: 1,
      listCompleteness: 1, detailCoverage: 1, detailRequested: 1, detailSucceeded: 1, detailFailed: 0, failures: [],
      startedAt: '2027-03-02T00:01:00Z', completedAt: now.toISOString(),
    };
    const data = {
      publicationPeriod: { opensOn: '2027-03-02', closesOn: '2027-10-08',
        source: 'https://www.go-firstschool.go.kr/PAMS_SS/selectHm10mGridList.do' },
      version: quality.completedAt, quality, aidYear: '2027', source: 'test', items: { a: item }, totalCount: 1, positiveCount: 1,
    };
    expect(() => assertPublishableVacancy(data, now, 1)).not.toThrow();
    expect(() => assertPublishableVacancy({ ...data, quality: { ...quality, status: 'partial' } }, now, 1)).toThrow();
    expect(() => assertPublishableVacancy({ ...data, quality: { ...quality, detailFailed: 1 } }, now, 1)).toThrow();
    expect(() => assertPublishableVacancy({ ...data, version: '2027-03-01' }, now, 1)).toThrow();
    expect(() => assertPublishableVacancy({ ...data, aidYear: '2026' }, now, 1)).toThrow();
    expect(() => assertPublishableVacancy({ ...data, items: { a: { ...item, vacancyCount: 2 } } }, now, 1)).toThrow();
  });
});
