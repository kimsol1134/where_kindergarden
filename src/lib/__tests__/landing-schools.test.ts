// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SIGUNGU_CODES } from '../../../scripts/data/sigungu-codes';
import { landingSchools } from '@/lib/landing-schools';
import { districtAnchor, groupByDistrict } from '@/lib/search/districts';
import type { KindergartenRaw } from '@/stores/kindergartenStore';

const schools: KindergartenRaw[] = JSON.parse(readFileSync('public/data/kindergartens.json', 'utf8'));
const { districts, example } = landingSchools();

describe('public landing data', () => {
  it('counts every institution exactly once and uses only real local reference points', () => {
    expect(districts.length).toEqual(SIGUNGU_CODES.length);
    expect(districts.reduce((sum, x) => sum + x.directCount, 0)).toBe(schools.length);
    const { expanded } = groupByDistrict(schools);
    for (const district of districts) {
      const rows = expanded.get(district.sggCode) ?? [];
      const pin = districtAnchor(rows);
      expect(district.count).toBe(rows.length);
      expect(district.anchor).toEqual(pin ? { name: pin.name, lat: pin.lat, lng: pin.lng } : null);
    }
  });

  it.each(['41110', '41130', '41170', '47110', '48120'])('includes subordinate districts in city %s', code => {
    const parent = districts.find(row => row.sggCode === code)!;
    const related = districts.filter(row => row.sidoName === parent.sidoName && row.sggName.startsWith(parent.sggName + ' '));
    expect(related.length).toBeGreaterThan(0);
    expect(parent.count).toBe(parent.directCount + related.reduce((sum, x) => sum + x.directCount, 0));
    expect(parent.count).toBeGreaterThan(0);
    expect(parent.anchor).not.toBeNull();
  });

  it('reflects the actual catalog in the comparison and excludes personal fields', () => {
    expect(example.length).toBe(2);
    for (const item of example) {
      const found = schools.find(row => row.kindercode === item.id)!;
      expect(item).toMatchObject({ hours: found.operation_hours, name: found.name });
      expect(item).not.toHaveProperty('address');
    }
    expect(example[1].distance).toBeGreaterThanOrEqual(example[0].distance);
  });
});
