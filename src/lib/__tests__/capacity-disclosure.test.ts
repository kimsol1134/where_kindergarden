import { describe, expect, it } from 'vitest';
import { capacityBreakdown, classCapacity, comparisonCapacity, validCapacity } from '../capacity-disclosure';

const inputs = { capacity_age3: 10, capacity_age4: 20, capacity_age5: 25, capacity_mix: 10, capacity_special: 5 };

describe('comparison capacity is distinct from approved and per-class capacity', () => {
  it('includes all groups, including mixed ages and special classes', () => {
    const school = { ...inputs, capacity: 70, authorized_capacity: 60 };
    expect(classCapacity(school)).toBe(70);
    expect(validCapacity(school)).toBe(true);
    expect(capacityBreakdown(school)).toBe('인가 총정원 60명 · 학급별 정원 합계 70명');
    expect(comparisonCapacity(60, 70)).toBe(70);
    expect(comparisonCapacity(72, 70)).toBe(72);
    expect(comparisonCapacity(null, 70)).toBe(70);
  });
  it('handles legacy values without inferring an approved capacity', () => {
    for (const capacity of [70, 120]) {
      expect(validCapacity({ ...inputs, capacity })).toBe(true);
      expect(capacityBreakdown({ ...inputs, capacity })).toBe('인가 총정원 확인 필요 · 학급별 정원 합계 70명');
    }
    expect(validCapacity({ ...inputs, authorized_capacity: null, capacity: 71 })).toBe(false);
    expect(validCapacity({ ...inputs, authorized_capacity: null, capacity: 70 })).toBe(true);
    expect(capacityBreakdown({capacityAge3: 10, capacityAge4: 20, capacityAge5: 25, capacityMix: 10,
      capacitySpecial: 5, capacity: 90, authorizedCapacity: 90})).toBe('인가 총정원 90명 · 학급별 정원 합계 70명');
  });
  it('rejects malformed, overflowing or conflicting new totals', () => {
    for (const count of [NaN, Infinity, -1, 0.5, Number.MAX_SAFE_INTEGER + 1]) {
      expect(validCapacity({ ...inputs, capacity_age5: count, capacity: 70 })).toBe(false);
      expect(validCapacity({ ...inputs, authorized_capacity: count, capacity: 70 })).toBe(false);
      expect(() => comparisonCapacity(count, 70)).toThrow();
    }
    expect(validCapacity({ ...inputs, authorized_capacity: 71, capacity: 70 })).toBe(false);
    expect(validCapacity({ ...inputs, capacity: 55 })).toBe(false);
    expect(validCapacity({ ...inputs, capacity: 70, capacity_age3: Number.MAX_SAFE_INTEGER })).toBe(false);
  });
});
