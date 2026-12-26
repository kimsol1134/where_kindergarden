import type { VacancyDataset } from '../../src/types/vacancy';
import { koreanDate, scheduleUrl } from './vacancy-publication-periods';

function validDay(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value;
}

function validUpdate(value: string, now: Date, day: string) {
  // The portal returns calendar dates. A 00:01 KST collection is already on the new day.
  if (value.length === 10) return validDay(value) && value <= day;
  return Number.isFinite(Date.parse(value)) && Date.parse(value) <= now.getTime();
}

/** Validate before replacing any public file. start/end use the Korean collection day. */
export function assertPublishableVacancy(data: VacancyDataset, now: Date, regions: number) {
  const q = data.quality;
  const period = data.publicationPeriod;
  const day = koreanDate(now);
  if (!period || period.source !== scheduleUrl || !validDay(period.opensOn) || !validDay(period.closesOn) ||
      !period.opensOn.startsWith(data.aidYear + '-') || !period.closesOn.startsWith(data.aidYear + '-') ||
      period.opensOn >= period.closesOn || day < period.opensOn || day > period.closesOn) {
    throw new Error('Unverified vacancy publication window');
  }
  if (!q || q.status !== 'complete' || data.availability || q.regionsFailed !== 0 ||
      q.regionsRequested !== regions || q.regionsSucceeded !== regions || q.listCompleteness !== 1 ||
      q.detailFailed !== 0 || q.detailRequested !== q.detailSucceeded || q.detailRequested !== data.positiveCount ||
      !Array.isArray(q.failures) || q.failures.length || q.detailCoverage !== 1) throw new Error('Incomplete vacancy snapshot');
  const entries = Object.entries(data.items);
  if (data.version !== q.completedAt || !Number.isFinite(Date.parse(data.version)) ||
      !Number.isFinite(Date.parse(q.startedAt)) || Date.parse(q.startedAt) > Date.parse(q.completedAt) ||
      Date.parse(data.version) > now.getTime() || koreanDate(new Date(q.startedAt)) !== day ||
      koreanDate(new Date(data.version)) !== day || data.aidYear !== day.slice(0, 4)) {
    throw new Error('Inconsistent observation date');
  }
  if (!entries.length || data.totalCount !== entries.length ||
      data.positiveCount !== entries.filter(([, row]) => row.vacancyCount > 0).length) {
    throw new Error('Vacancy count mismatch');
  }
  for (const [id, row] of entries) {
    if (row.kindercode !== id || row.aidYear !== data.aidYear || !row.name.trim() || !row.address.trim() ||
        !Number.isInteger(row.vacancyCount) || row.vacancyCount < 0 || row.vacancyCount > 100_000 || !Array.isArray(row.detail) ||
        row.detail.some(item => !Number.isInteger(item.vacancyCount) || item.vacancyCount < 0 || item.vacancyCount > 100_000) ||
        row.detail.reduce((n, item) => n + item.vacancyCount, 0) !== row.vacancyCount ||
        (row.updatedAt && !validUpdate(row.updatedAt, now, day))) {
      throw new Error('Invalid vacancy item or detail total');
    }
  }
}
