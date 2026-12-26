import { SIGUNGU_CODES } from '../../../scripts/data/sigungu-codes';
import { assertPublishableVacancy } from '../../../scripts/data/vacancy-safety';
import type { VacancyDataset } from '@/types/vacancy';

export function koreanDay(date: Date) {
  return new Date(date.getTime() + 9 * 3_600_000).toISOString().slice(0, 10);
}

export function isExpired(data: VacancyDataset, now = new Date()) {
  if (data.availability) return false;
  const age = now.getTime() - Date.parse(data.version);
  const day = koreanDay(now);
  const period = data.publicationPeriod;
  return !period || !data.quality || day < period.opensOn || day > period.closesOn ||
    !Number.isFinite(age) || age < -300_000 || age > 72 * 3_600_000 ||
    day.slice(0, 4) !== data.aidYear;
}

export function validateVacancySnapshot(data: VacancyDataset, now = new Date()): VacancyDataset {
  const observed = Date.parse(data.version);
  if (!Number.isFinite(observed) || observed > now.getTime() + 300_000) {
    throw new Error('공식 결원 자료의 확인 시각을 검증할 수 없습니다.');
  }
  if (data.availability) {
    if (data.availability.status !== 'outside_publication_period' || data.totalCount !== 0 ||
        data.positiveCount !== 0 || Object.keys(data.items).length || data.quality || data.publicationPeriod) {
      throw new Error('공개 기간 외의 자료에는 결원 인원이 없어야 합니다.');
    }
  } else {
    try {
      assertPublishableVacancy(data, new Date(observed), SIGUNGU_CODES.length);
    } catch {
      throw new Error('공식 결원 자료의 공개 기간과 수집 범위를 확인할 수 없습니다.');
    }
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
