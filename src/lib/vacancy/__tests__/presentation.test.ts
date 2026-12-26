import { describe, expect, it } from 'vitest';
import { isExpired, publicationLabel, validateVacancySnapshot } from '../presentation';
import type { VacancyDataset } from '@/types/vacancy';

const row = { kindercode: 'A', name: '가', address: '동', aidYear: '2027', vacancyCount: 0,
  updatedAt: null, preschCd: null, upperEduOfficeCd: null, eduOfficeCd: null, foundType: null,
  phone: null, detail: [] };
const data: VacancyDataset = {
  aidYear: '2027', version: '2027-03-02T00:00:00Z', source: 'portal', totalCount: 1, positiveCount: 0, items: { A: row },
};
const now = new Date('2027-03-02T05:00:00Z');

describe('vacancy presentation', () => {
  it('keeps closure and reopening separate from zero, positive, expired, missing and error', () => {
    const closed: VacancyDataset = { ...data, totalCount: 0, items: {}, availability: {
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
    expect(() => validateVacancySnapshot({ ...closed, items: { A: row }, totalCount: 1 })).toThrow();
    expect(() => validateVacancySnapshot({ ...data, items: { A: { ...row, aidYear: '2026' } } })).toThrow();
  });
});
