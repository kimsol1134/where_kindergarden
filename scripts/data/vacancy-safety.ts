import type { VacancyDataset } from '../../src/types/vacancy';
import { koreanDate } from './vacancy-publication-periods';

/** Validate before replacing any public file. start/end use the Korean collection day. */
export function assertPublishableVacancy(data: VacancyDataset, now: Date, regions: number) {
  const q = data.quality;
  if (!q || q.status !== 'complete' || data.availability || q.regionsFailed ||
      q.regionsRequested !== regions || q.regionsSucceeded !== regions || q.listCompleteness !== 1 ||
      q.detailFailed || q.detailRequested !== q.detailSucceeded || q.detailRequested !== data.positiveCount ||
      q.failures.length || q.detailCoverage !== 1) throw new Error('Incomplete vacancy snapshot');
  const entries = Object.entries(data.items);
  if (data.version !== q.completedAt || !Number.isFinite(Date.parse(data.version)) ||
      !Number.isFinite(Date.parse(q.startedAt)) || Date.parse(q.startedAt) > Date.parse(q.completedAt) ||
      Date.parse(data.version) > now.getTime() || koreanDate(new Date(q.startedAt)) !== koreanDate(now) ||
      koreanDate(new Date(data.version)) !== koreanDate(now) || data.aidYear !== koreanDate(now).slice(0, 4)) {
    throw new Error('Inconsistent observation date');
  }
  if (!entries.length || data.totalCount !== entries.length ||
      data.positiveCount !== entries.filter(([, row]) => row.vacancyCount > 0).length) {
    throw new Error('Vacancy count mismatch');
  }
  for (const [id, row] of entries) {
    if (row.kindercode !== id || row.aidYear !== data.aidYear || !row.name.trim() || !row.address.trim() ||
        !Number.isInteger(row.vacancyCount) || row.vacancyCount < 0 ||
        row.detail.some(item => !Number.isInteger(item.vacancyCount) || item.vacancyCount < 0) ||
        row.detail.reduce((n, item) => n + item.vacancyCount, 0) !== row.vacancyCount ||
        (row.updatedAt && (!Number.isFinite(Date.parse(row.updatedAt)) || Date.parse(row.updatedAt) > now.getTime()))) {
      throw new Error('Invalid vacancy item or detail total');
    }
  }
}
