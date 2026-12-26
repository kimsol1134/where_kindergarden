// @vitest-environment node
import { expect, it } from 'vitest';
import { discloseBus } from '../sync-kindergartens';
import { busAvailability, busLabel } from '../../src/lib/bus-disclosure';

it('distinguishes published values from missing or contradictory vehicle rows', () => {
  for (const [flag, count, expected, availability] of [
    ['운영', 2, '운영 · 2대', true], ['운영', '-', '운영 · 대수 확인 필요', true],
    ['미운영', 0, '미운영', false], [undefined, undefined, '확인 필요', null],
    ['-', 0, '확인 필요', null], ['미운영', 2, '확인 필요', null], ['비공개', 0, '확인 필요', null],
  ] as const) {
    const row = discloseBus(flag, count);
    const school = { hasBus: row.has_bus, busCount: row.bus_count, busStatus: row.bus_status };
    expect(busAvailability(school)).toBe(availability);
    expect(busLabel(school)).toBe(expected);
  }
});

it('never treats unknown legacy data as an explicit negative', () => {
  expect(busLabel({ hasBus: false, busCount: 0 })).toBe('운영 표기 없음');
  expect(busAvailability({ hasBus: false, busCount: 0 })).toBeNull();
  expect(busLabel({ hasBus: true, busCount: 2 })).toBe('운영 · 2대');
  expect(busLabel({ hasBus: false, busCount: 1 })).toBe('확인 필요');
  expect(busLabel({ hasBus: true, busCount: 2, busStatus: 'unknown' })).toBe('확인 필요');
});
