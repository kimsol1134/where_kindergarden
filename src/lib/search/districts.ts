import { abbreviateRegion } from './regions';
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

type NearbySchool = Coordinates & { sigungu_code: string; kindercode: string };

/** A local hint from the two closest public addresses, not the user's administrative address. */
export function nearbyDistrict(center: Coordinates, schools: readonly NearbySchool[]) {
  let first: NearbySchool | undefined;
  let second: NearbySchool | undefined;
  let nearest = Infinity, runnerUp = Infinity;
  for (const row of schools) {
    if (Math.abs(center.lat - row.lat) > 0.02 || Math.abs(center.lng - row.lng) > 0.03) continue;
    const km = calculateDistance(center, row);
    if (km > 2) continue;
    if (km < nearest) {
      second = first;
      runnerUp = nearest;
      first = row;
      nearest = km;
    } else if (km < runnerUp) {
      second = row;
      runnerUp = km;
    }
  }
  if (!first || !second || first.kindercode === second.kindercode || first.sigungu_code !== second.sigungu_code) return;
  const district = SIGUNGU_CODES.find(entry => entry.sggCode === first.sigungu_code);
  if (!district) return;
  const { sidoName, sggName } = district;
  if (sidoName.startsWith('세종')) return '세종 인근';
  const province = sidoName === '전남광주통합특별시' ? '전남광주' : abbreviateRegion(sidoName);
  return (sggName.includes(' ') ? sggName : province + ' ' + sggName) + ' 인근';
}
