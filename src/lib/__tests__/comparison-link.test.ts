import { expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import type { KindergartenRaw } from '@/stores/kindergartenStore';
import { comparisonUrl, parseComparison, sharedComparison } from '../share/comparisonLink';

it('round trips 20 real comparisons in order, ignoring all private and unknown query parameters', () => {
  const rows = JSON.parse(readFileSync('public/data/kindergartens.json', 'utf8')) as KindergartenRaw[];
  const lookup = new Map(rows.map(row => [row.kindercode, row]));
  for (let i = 0; i < 20; i++) {
    const original = [rows[i + 500], rows[i], ...(i % 2 ? [rows[i + 97]] : [])];
    const ids = original.map(row => row.kindercode);
    const link = new URL(comparisonUrl(ids));
    expect(Array.from(link.searchParams.keys())).toEqual(['ids']);
    link.searchParams.set('lat', '37.51');
    link.searchParams.set('memo', 'never-forward');
    const decoded = parseComparison(new URL(link.toString()).searchParams.getAll('ids'));
    expect(decoded).toEqual(ids);
    const restored = sharedComparison(decoded!, id => lookup.get(id));
    expect(restored.map(row => row.name)).toEqual(original.map(row => row.name));
    expect(restored.map(row => row.operationHours)).toEqual(original.map(row => row.operation_hours));
    expect(restored.every(row => row.distance === -1)).toBe(true);
    expect(comparisonUrl(restored.map(row => row.kindercode))).toBe(comparisonUrl(ids));
  }
});

it('rejects duplicate, empty, ambiguous, oversized or injectable IDs', () => {
  for (const fields of [[], [''], ['a,a'], ['a,,b'], ['a,b,c,d'], ['a', 'b'], ['a&lat=3'], ['a/b'], ['x'.repeat(65)]]) {
    expect(parseComparison(fields)).toBeNull();
  }
  expect(() => comparisonUrl(['a', 'b&memo=x'])).toThrow();
});
