import { SITE_URL } from '@/lib/constants';
import { transformToKindergarten } from '@/lib/transforms';
import type { KindergartenRaw } from '@/stores/kindergartenStore';

export const validSchoolId = (value: string) => /^[a-zA-Z0-9_-]{1,64}$/.test(value);

export function validComparison(ids: readonly string[]): boolean {
  return ids.length >= 1 && ids.length <= 3 && new Set(ids).size === ids.length && ids.every(validSchoolId);
}

/** Missing parameter opens the personal list. Invalid input must never show someone else's list. */
export function parseComparison(values: string[]): string[] | null {
  if (values.length !== 1) return null;
  const ids = values[0].split(',');
  return validComparison(ids) ? ids : null;
}

export function comparisonUrl(ids: string[]): string {
  if (!validComparison(ids)) throw new Error('올바른 기관을 선택해 주세요.');
  return SITE_URL + '/compare?ids=' + ids.join(',');
}

/** Never use this device's saved search location or persisted rows for an incoming link. */
export function sharedComparison(ids: string[], lookup: (id: string) => KindergartenRaw | undefined) {
  if (!validComparison(ids)) return [];
  return ids.flatMap(id => {
    const row = lookup(id);
    return row?.kindercode === id ? [transformToKindergarten(row)] : [];
  });
}
