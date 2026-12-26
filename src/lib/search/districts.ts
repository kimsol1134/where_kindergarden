import { calculateDistance } from '@/lib/geo';
import { SIGUNGU_CODES } from '../../../scripts/data/sigungu-codes';
import type { Coordinates } from '@/types';

export const districtHistoryKey = 'kindergarten.recent-districts';

export function readRecentDistricts(): string[] {
  try {
    const codes: unknown = JSON.parse(localStorage.getItem(districtHistoryKey) || '[]');
    return Array.isArray(codes)
      ? [...new Set(codes.filter(code => typeof code === 'string' && /^\d{5}$/.test(code)))].slice(0, 10) : [];
  } catch { return []; }
}

export function rememberDistrict(code: string) {
  const codes = [code, ...readRecentDistricts().filter(id => id !== code)].slice(0, 10);
  localStorage.setItem(districtHistoryKey, JSON.stringify(codes));
  return codes;
}

export function groupByDistrict<T extends { sigungu_code: string }>(schools: readonly T[]) {
  const groups = new Map<string, T[]>();
  for (const school of schools) {
    if (!groups.has(school.sigungu_code)) groups.set(school.sigungu_code, []);
    groups.get(school.sigungu_code)!.push(school);
  }
  // A code for a whole city may coexist with separate codes for each ward.
  // Use direct assignments for province/nation totals, expanded rows for selection.
  const expanded = new Map(groups);
  for (const parent of SIGUNGU_CODES) {
    if (!parent.sggName.endsWith('시')) continue;
    const children = SIGUNGU_CODES.filter(row => row.adminSidoCode === parent.adminSidoCode
      && row.sggName.startsWith(parent.sggName + ' '));
    if (!children.length) continue;
    const rows = [parent, ...children].flatMap(row => groups.get(row.sggCode) ?? []);
    if (rows.length) expanded.set(parent.sggCode, rows);
  }
  return { direct: groups, expanded };
}

// Use an actual published school near the mean, never an invented municipal centroid.
export function districtAnchor<T extends Coordinates>(rows: readonly T[]): T | undefined {
  if (!rows.length) return;
  const center = rows.reduce((sum, row) => ({ lat: sum.lat + row.lat / rows.length, lng: sum.lng + row.lng / rows.length }),
    { lat: 0, lng: 0 });
  return rows.reduce((best, row) => calculateDistance(row, center) < calculateDistance(best, center) ? row : best);
}
