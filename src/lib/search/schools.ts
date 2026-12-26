import { busAvailability } from '../bus-disclosure';
import type { Coordinates, Kindergarten } from '@/types';
import type { KindergartenRaw } from '@/stores/kindergartenStore';
import type { SearchFilters, SortOption } from '@/stores/searchStore';
import { covers, parseHours } from './hours';
import { calculateDistance } from '@/lib/geo';

const aliases = Object.entries({
  서울특별시: '서울', 서울시: '서울', 부산광역시: '부산', 대구광역시: '대구', 인천광역시: '인천',
  대전광역시: '대전', 울산광역시: '울산', 광주광역시: '광주', 경기도: '경기', 세종특별자치시: '세종',
  제주특별자치도: '제주', 제주도: '제주', 전북특별자치도: '전북', 전라북도: '전북', 전라남도: '전남',
  강원특별자치도: '강원', 강원도: '강원', 경상북도: '경북', 경상남도: '경남', 충청북도: '충북', 충청남도: '충남',
});

function region(value: string) {
  for (const [from, to] of aliases) if (value.startsWith(from)) return to + value.slice(from.length);
  return value;
}

const trailingJamo = /[\u1100-\u11ff\u3130-\u318f\ua960-\ua97f\ud7b0-\ud7ff]+$/u;
export const isComposing = (value: string) => trailingJamo.test(value.normalize('NFC').trim());
export const normalizeKeyword = (value: string) =>
  value.normalize('NFC').trim().replace(trailingJamo, '').trim();

const compact = (value: string) => value.normalize('NFC').toLowerCase()
  .replace(/[^\p{L}\p{N}]/gu, '').replaceAll('초등학교병설', '초병설').replaceAll('초등학교부설', '초부설');

type SchoolText = Pick<KindergartenRaw, 'name' | 'address'>;
const index = new WeakMap<SchoolText, SchoolText>();

/** Rows are immutable. Let the engine discard the index with each old catalog. */
function lookup(row: SchoolText) {
  let key = index.get(row);
  if (!key) {
    key = { name: compact(row.name), address: region(compact(row.address)) };
    index.set(row, key);
  }
  return key;
}

export function schoolMatcher(value: string) {
  const clean = normalizeKeyword(value);
  const nameKey = compact(clean);
  const addressKey = region(nameKey);
  const terms = clean.split(/\s+/).map(word => region(compact(word))).filter(Boolean);
  return (row: SchoolText): number | null => {
    if (!nameKey) return null;
    const { name, address } = lookup(row);
    if (name === nameKey) return 0;
    if (name.startsWith(nameKey)) return 1;
    if (name.includes(nameKey)) return 2;
    if (address.includes(addressKey)) return 3;
    if (terms.length > 1 && terms.every(word => name.includes(word) || address.includes(word))) return 4;
    return null;
  };
}

export type KindergartenSearchResult = Pick<KindergartenRaw, 'kindercode' | 'name' | 'address' | 'lat' | 'lng' | 'type'> & {
  distance: number | null;
  outsideRadius: boolean;
};

export function suggestSchools(rows: KindergartenRaw[], text: string, center: Coordinates | null,
                               radius: number, limit = 10): KindergartenSearchResult[] {
  if (limit <= 0 || !normalizeKeyword(text)) return [];
  const match = schoolMatcher(text);
  const hits: { row: KindergartenRaw; rank: number; distance: number }[] = [];
  for (const row of rows) {
    const rank = match(row);
    if (rank === null) continue;
    hits.push({ row, rank, distance: center ? calculateDistance(center, row) : 0 });
  }
  hits.sort((a, b) => a.rank - b.rank || a.distance - b.distance ||
    a.row.name.localeCompare(b.row.name, 'ko') || a.row.kindercode.localeCompare(b.row.kindercode));
  return hits.slice(0, limit).map(({ row, distance }) => ({
    kindercode: row.kindercode, name: row.name, address: row.address, type: row.type, lat: row.lat, lng: row.lng,
    distance: center ? distance : null, outsideRadius: center !== null && distance > radius,
  }));
}

export function filterSchools(rows: Kindergarten[], filters: SearchFilters, keyword = ''): Kindergarten[] {
  const match = keyword ? schoolMatcher(keyword) : null;
  return rows.filter(k =>
    (!match || match(k) !== null) &&
    (!filters.hours || covers(parseHours(k.operationHours), filters.hours)) &&
    (filters.type === 'all' || k.type === filters.type) &&
    (filters.hasBus === null || busAvailability(k) === filters.hasBus) &&
    (!filters.hasVacancy || k.capacity > k.currentCount) &&
    (!filters.hasIndoorPlayground || k.indoorPlaygroundArea > 0) &&
    (!filters.hasLargeSpace || k.areaPerChild >= 5) &&
    (!filters.hasModernBuilding || (k.buildingYear !== null && k.buildingYear >= 2010))
  );
}

export function previewRelaxations(rows: Kindergarten[], filters: SearchFilters, keyword: string) {
  const fields = {
    type: filters.type === 'public' ? '국공립' : '사립', hasBus: '통학차량', hasVacancy: '공시 현원 조건',
    hasIndoorPlayground: '실내체육장', hasLargeSpace: '정원 1인당 교실 5㎡ 이상', hasModernBuilding: '건축 연도',
  };
  return (Object.keys(fields) as (keyof typeof fields)[]).flatMap(key => {
    if (filters[key] === null || filters[key] === 'all') return [];
    const updated = { ...filters, [key]: key === 'type' ? 'all' : null };
    return [{ key, label: fields[key], updated, count: filterSchools(rows, updated, keyword).length }];
  });
}

export function visibleSchools(results: Kindergarten[], filters: SearchFilters, keyword: string, sortBy: SortOption) {
  const filtered = filterSchools(results, filters, keyword);
  const sorted = filtered.sort((a, b) => {
    switch (sortBy) {
      case 'distance':
        return a.distance - b.distance;
      case 'capacity':
        return b.capacity - a.capacity;
      case 'areaPerChild':
        return b.areaPerChild - a.areaPerChild;
      default:
        return 0;
    }
  });

  return sorted;
}
