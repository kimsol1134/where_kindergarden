import { readFileSync } from 'node:fs';
import type { KindergartenRaw } from '@/stores/kindergartenStore';
import { SIGUNGU_CODES } from '../../scripts/data/sigungu-codes';
import { calculateDistance } from '@/lib/geo';
import { districtAnchor, groupByDistrict } from '@/lib/search/districts';

// Server-only. Send counts and public reference points to the landing page,
// never the full national catalog or a user's location.
export function landingSchools() {
  const data: KindergartenRaw[] = JSON.parse(readFileSync('public/data/kindergartens.json', 'utf8'));
  const { direct, expanded } = groupByDistrict(data);
  const districts = SIGUNGU_CODES.map(({ sidoName, sggCode, sggName }) => {
    const rows = expanded.get(sggCode) ?? [];
    const pin = districtAnchor(rows);
    return {
      sidoName, sggCode, sggName, count: rows.length, directCount: direct.get(sggCode)?.length ?? 0,
      anchor: pin ? { name: pin.name, lat: pin.lat, lng: pin.lng } : null,
    };
  });
  // Example on the same public reference point the search screen uses on first visit.
  const cityHall = { lat: 37.5665, lng: 126.978 };
  const example = data.map(row => ({
    id: row.kindercode, name: row.name, hours: row.operation_hours, distance: calculateDistance(row, cityHall),
  })).sort((a, b) => a.distance - b.distance).slice(0, 2);
  return { districts, example };
}
