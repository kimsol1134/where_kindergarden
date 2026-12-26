import { describe, expect, it } from 'vitest';
import { nearbyDistrict } from '../search/districts';

describe('approximate map area', () => {
  const center = { lat: 37.5665, lng: 126.978 };
  const a = { ...center, kindercode: 'a', sigungu_code: '11140' };
  const b = { ...a, kindercode: 'b', lat: center.lat + 0.003 };
  it('shows only a nearby district supported by two distinct nearby schools', () => {
    expect(nearbyDistrict(center, [a, b])).toBe('서울 중구 인근');
    expect(nearbyDistrict(center, [a, b].map(row => ({ ...row, sigungu_code: '47130' })))).toBe('경북 경주시 인근');
    expect(nearbyDistrict(center, [b, a])).toBe('서울 중구 인근');
    expect(nearbyDistrict(center, [a])).toBeUndefined();
    expect(nearbyDistrict(center, [a, a])).toBeUndefined();
    expect(nearbyDistrict(center, [a, { ...b, lat: center.lat + 0.019 }])).toBeUndefined();
    expect(nearbyDistrict(center, [a, { ...b, sigungu_code: '11110' }])).toBeUndefined();
  });
  it('ignores farther districts but does not guess across a boundary or for unknown codes', () => {
    const c = { ...b, kindercode: 'c', sigungu_code: '11110' };
    expect(nearbyDistrict(center, [{ ...c, lat: center.lat + 0.006 }, b, a])).toBe('서울 중구 인근');
    expect(nearbyDistrict(center, [a, b, { ...c, lat: center.lat + 0.001 }])).toBeUndefined();
    expect(nearbyDistrict(center, [a, b].map(row => ({ ...row, sigungu_code: '00000' })))).toBeUndefined();
  });
});
