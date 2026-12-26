import type { Kindergarten } from '@/types/kindergarten';
import type { KindergartenRaw } from '@/stores/kindergartenStore';

// Capacity here is a comparison baseline, never an offer of a place.
type PublicCapacity = Pick<KindergartenRaw, 'capacity_age3' | 'capacity_age4' | 'capacity_age5'
  | 'capacity_mix' | 'capacity_special' | 'authorized_capacity' | 'capacity'>;
type DisplayCapacity = Pick<Kindergarten, 'capacityAge3' | 'capacityAge4' | 'capacityAge5'
  | 'capacityMix' | 'capacitySpecial' | 'authorizedCapacity' | 'capacity'>;

export function classCapacity(row: PublicCapacity | DisplayCapacity): number | null {
  const parts = 'capacity_age3' in row
    ? [row.capacity_age3, row.capacity_age4, row.capacity_age5, row.capacity_mix, row.capacity_special]
    : [row.capacityAge3, row.capacityAge4, row.capacityAge5, row.capacityMix, row.capacitySpecial];
  if (!parts.every(n => Number.isSafeInteger(n) && n >= 0)) return null;
  const sum = parts.reduce((total, n) => total + n, 0);
  return Number.isSafeInteger(sum) ? sum : null;
}

export function comparisonCapacity(authorized: number | null, classes: number) {
  if (!Number.isSafeInteger(classes) || classes < 0 ||
      (authorized !== null && (!Number.isSafeInteger(authorized) || authorized <= 0))) {
    throw new Error('정원 항목을 확인하세요.');
  }
  return Math.max(authorized ?? 0, classes);
}

export function validCapacity(row: PublicCapacity) {
  const total = classCapacity(row);
  if (total === null || !Number.isSafeInteger(row.capacity) || row.capacity < total) return false;
  // Early files only kept the maximum. Never reconstruct an unpublished field.
  const authorized = row.authorized_capacity;
  if (authorized === undefined) return true;
  if (authorized !== null && (!Number.isSafeInteger(authorized) || authorized <= 0)) return false;
  return comparisonCapacity(authorized, total) === row.capacity;
}

export const capacityRule = '정원은 인가 총정원과 학급별 정원 합계 중 큰 값으로 비교해요.';

export function capacityBreakdown(row: PublicCapacity | DisplayCapacity) {
  const authorized = 'capacity_age3' in row ? row.authorized_capacity : row.authorizedCapacity;
  const value = (n?: number | null) => n && n > 0 && Number.isSafeInteger(n) ? n + '명' : '확인 필요';
  return '인가 총정원 ' + value(authorized) + ' · 학급별 정원 합계 ' + value(classCapacity(row));
}
