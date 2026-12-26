import type { VacancyDataset } from '@/types/vacancy';

export function koreanDay(date: Date) {
  return new Date(date.getTime() + 9 * 3_600_000).toISOString().slice(0, 10);
}

export function isExpired(data: VacancyDataset, now = new Date()) {
  if (data.availability) return false;
  const age = now.getTime() - Date.parse(data.version);
  return !Number.isFinite(age) || age < -300_000 || age > 72 * 3_600_000 ||
    koreanDay(now).slice(0, 4) !== data.aidYear;
}

export function validateVacancySnapshot(data: VacancyDataset): VacancyDataset {
  const items = Object.entries(data.items);
  const q = data.quality;
  if (data.totalCount !== items.length || !Number.isFinite(Date.parse(data.version)) ||
      Date.parse(data.version) > Date.now() + 300_000 ||
      items.filter(([, v]) => v.vacancyCount > 0).length !== data.positiveCount ||
      (q && (q.status !== 'complete' || q.completedAt !== data.version || q.regionsFailed !== 0 || q.detailFailed !== 0)) ||
      (data.availability ? data.availability.status !== 'outside_publication_period' || items.length > 0 :
        !items.length || items.some(([key, v]) => key !== v.kindercode || v.aidYear !== data.aidYear ||
          !Number.isInteger(v.vacancyCount) || v.vacancyCount < 0 || !Array.isArray(v.detail) ||
          v.detail.some(item => !Number.isInteger(item.vacancyCount) || item.vacancyCount < 0) ||
          (v.detail.length && v.detail.reduce((sum, item) => sum + item.vacancyCount, 0) !== v.vacancyCount)))) {
    throw new Error('공식 결원 자료를 확인할 수 없습니다.');
  }
  return data;
}

export function publicationLabel(data: VacancyDataset | null, id: string, now = new Date()) {
  if (!data) return '확인 필요';
  if (data.availability) {
    const next = data.availability.nextOpensOn;
    return next && koreanDay(now) >= next ? '공개 재개 확인 중' : '공개 기간 종료';
  }
  if (isExpired(data, now)) return '갱신 필요';
  const row = data.items[id];
  return row ? '공시 ' + row.vacancyCount + '명' : '미등록';
}
