import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { KindergartenRaw } from '@/stores/kindergartenStore';
import { filterSchools, isComposing, normalizeKeyword, previewRelaxations, schoolMatcher, suggestSchools } from '../search/schools';
import { transformToKindergarten } from '../transforms';
import cases from '../../__tests__/fixtures/school-search-cases.json';

const rows: KindergartenRaw[] = JSON.parse(readFileSync('public/data/kindergartens.json','utf8'));
const center = { lat: 37.5665, lng: 126.978 };

describe('web / native shared catalog fixtures', () => {
  it('ranks target schools in the top three, including 20 outside the area, with consistent local matches', () => {
    const times: number[] = [];
    const misses: string[] = [];
    let outside = 0;
    expect(cases).toHaveLength(60);
    for (let i = 0; i < 100; ++i) {
      const sample = cases[i % cases.length];
      const row = rows.find(k => k.kindercode === sample.expected)!;
      const far = ['spacing', 'namesake'].includes(sample.kind);
      const start = performance.now();
      const results = suggestSchools(rows, sample.query,
        far ? center : { lat: row.lat + 0.005, lng: row.lng + 0.005 }, 2);
      expect(schoolMatcher(sample.query)(row)).not.toBeNull();
      times.push(performance.now() - start);
      if (i >= 60) continue;
      const hit = results.slice(0, 3).find(k => k.kindercode === sample.expected);
      if (!hit) misses.push(sample.query);
      if (far && hit?.outsideRadius) ++outside;
    }
    const p95 = times.sort((a, b) => a - b)[94];
    console.info('학교 수', rows.length, '상위 3위', 60 - misses.length, '반경 밖', outside, '100회 p95 ms', p95);
    expect(misses).toEqual([]);
    expect(outside).toBe(20);
    expect(p95).toBeLessThan(300);
  });

  it('recognizes incomplete input and repeated jamo without changing the search area', () => {
    expect(normalizeKeyword('  학교ㄱㄴ  ')).toBe('학교');
    expect(normalizeKeyword('학교'.normalize('NFD'))).toBe('학교');
    expect(isComposing('학교ㅂ')).toBe(true);
    for (const query of [' ', 'ㄱㄴ', '...']) expect(suggestSchools(rows, query, center, 2)).toEqual([]);
  });

  it('previews one filter change for 20 combinations while preserving the submitted text and radius', () => {
    const candidates = rows.slice(0, 250).map(row => transformToKindergarten(row));
    for (let i = 1; i <= 20; ++i) {
      const filters = {
        radius: 3, type: i & 1 ? 'public' as const : 'all' as const,
        hasBus: i & 2 ? true : null, hasVacancy: i & 4 ? true : null,
        hasIndoorPlayground: i & 8 ? true : null, hasLargeSpace: i & 16 ? true : null, hasModernBuilding: null,
      };
      const changes = previewRelaxations(candidates, filters, '병설');
      expect(changes).toHaveLength(i.toString(2).replaceAll('0', '').length);
      for (const { key, updated, count } of changes) {
        expect(updated).toEqual({ ...filters, [key]: key === 'type' ? 'all' : null });
        expect(count).toBe(filterSchools(candidates, updated, '병설').length);
      }
    }
  });
});
