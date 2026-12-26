import { describe, expect, it } from 'vitest';
import { isExpired, publicationLabel, validateVacancySnapshot } from '../presentation';
import type { VacancyDataset } from '@/types/vacancy';

const row = { kindercode: 'A', name: '가', address: '동', aidYear: '2027', vacancyCount: 0,
  updatedAt: null, preschCd: null, upperEduOfficeCd: null, eduOfficeCd: null, foundType: null,
  phone: null, detail: [] };
const data: VacancyDataset = {
  publicationPeriod: { opensOn: '2027-03-02', closesOn: '2027-10-08',
    source: 'https://www.go-firstschool.go.kr/PAMS_SS/selectHm10mGridList.do' },
  quality: {
    status: 'complete', regionsFailed: 0, regionsRequested: 261, regionsSucceeded: 261, listCompleteness: 1,
    detailCoverage: 1, detailRequested: 0, detailSucceeded: 0, detailFailed: 0, failures: [],
    startedAt: '2027-03-01T23:50:00Z', completedAt: '2027-03-02T00:00:00Z',
  },
  aidYear: '2027', version: '2027-03-02T00:00:00Z', source: 'portal', totalCount: 1, positiveCount: 0, items: { A: row },
};
const now = new Date('2027-03-02T05:00:00Z');

describe('vacancy presentation', () => {
  it('keeps closure and reopening separate from zero, positive, expired, missing and error', () => {
    const closed: VacancyDataset = { ...data, publicationPeriod: undefined, quality: undefined, totalCount: 0, items: {}, availability: {
      status: 'outside_publication_period', closedAfter: '2026-10-08', nextOpensOn: '2027-03-02',
      scheduleSource: 'notice', archivePath: 'archive', archiveSha256: 'test',
    } };
    expect(publicationLabel(closed, 'A', new Date('2027-03-01T14:59:59Z'))).toBe('공개 기간 종료');
    expect(publicationLabel(closed, 'A', new Date('2027-03-01T15:00:00Z'))).toBe('공개 재개 확인 중');
    expect(publicationLabel(data, 'A', now)).toBe('공시 0명');
    expect(publicationLabel(data, 'B', now)).toBe('미등록');
    expect(publicationLabel(null, 'A', now)).toBe('확인 필요');
    expect(publicationLabel({ ...data, positiveCount: 1, items: { A: { ...row, vacancyCount: 3 } } }, 'A', now)).toBe('공시 3명');
    expect(publicationLabel(data, 'A', new Date('2027-03-07'))).toBe('갱신 필요');
    expect(isExpired(data, new Date('2027-03-05T00:00:00Z'))).toBe(false);
    expect(validateVacancySnapshot(closed, now)).toEqual(closed);
    expect(() => validateVacancySnapshot({ ...closed, items: { A: row }, totalCount: 1 }, now)).toThrow();
    expect(() => validateVacancySnapshot({ ...data, items: { A: { ...row, aidYear: '2026' } } }, now)).toThrow();
  });
});

describe('verified public snapshots', () => {
  const period = data.publicationPeriod!;
  const q = data.quality!;
  const positive: VacancyDataset = {
    ...data, positiveCount: 1, quality: { ...q, detailRequested: 1, detailSucceeded: 1 },
    items: { A: { ...row, vacancyCount: 3, updatedAt: '2027-03-02', detail: [
      { rowNo: 1, age: '만 3세', course: '일반', vacancyCount: 3 },
    ] } },
  };

  it('keeps verified zero, positive counts and the exact Korean end of a publication window distinct', () => {
    expect(validateVacancySnapshot(data, now).items.A.vacancyCount).toBe(0);
    expect(validateVacancySnapshot(positive, now).items.A.vacancyCount).toBe(3);
    const lastDay = { ...positive, publicationPeriod: { ...period, closesOn: '2027-03-03' } };
    expect(publicationLabel(lastDay, 'A', new Date('2027-03-03T14:59:59.999Z'))).toBe('공시 3명');
    expect(publicationLabel(lastDay, 'A', new Date('2027-03-03T15:00:00Z'))).toBe('갱신 필요');
    expect(isExpired(data, new Date('2027-03-05T00:00:00.001Z'))).toBe(true);
  });

  it.each([
    ['no quality report', { quality: undefined }],
    ['unverified schedule', { publicationPeriod: undefined }],
    ['unconfirmed source', { publicationPeriod: { ...period, source: 'notice' } }],
    ['pre-opening snapshot', { publicationPeriod: { ...period, opensOn: '2027-03-03' } }],
    ['nonexistent close date', { publicationPeriod: { ...period, closesOn: '2027-09-31' } }],
    ['unreported districts', { quality: { ...q, regionsRequested: 1, regionsSucceeded: 1 } }],
    ['missing district', { quality: { ...q, regionsSucceeded: 260 } }],
    ['missing details', { quality: { ...q, detailRequested: 1 } }],
    ['inconsistent period', { quality: { ...q, startedAt: '2027-03-01T14:59:59Z' } }],
    ['collection not complete', { quality: { ...q, status: 'partial' } }],
    ['future change', { items: { A: { ...row, updatedAt: '2027-03-03' } } }],
    ['count too large', { items: { A: { ...row, vacancyCount: 999999 } }, positiveCount: 1 }],
  ] as const)('holds %s', (_, change) => {
    expect(() => validateVacancySnapshot({ ...data, ...change }, now)).toThrow();
  });

  it('rejects a positive school total without verified detail rows', () => {
    expect(() => validateVacancySnapshot({ ...positive,
      items: { A: { ...positive.items.A, detail: [] } } }, now)).toThrow();
  });
});
