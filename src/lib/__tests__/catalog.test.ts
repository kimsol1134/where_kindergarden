// @vitest-environment node
import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import manifest from '../../../public/data/freshness.json';
import { verifiedCatalog } from '../catalog';

const legacy = { kindercode: 'S1', name: '테스트유치원', address: '테스트로 1', lat: 37, lng: 127,
  capacity_age3: 10, capacity_age4: 20, capacity_age5: 25, capacity_mix: 10, capacity_special: 5, capacity: 80 };

async function check(input: unknown[], bytesForDigest = input, checkedAt = '2025-11-12T03:00:00.000Z') {
  const bytes = new TextEncoder().encode(JSON.stringify(input));
  return verifiedCatalog(bytes.buffer, {
    ...manifest.sources.kindergartens,
    checkedAt,
    totalCount: input.length,
    checksumSha256: createHash('sha256').update(JSON.stringify(bytesForDigest)).digest('hex'),
  });
}

it('accepts earlier school files and reconciles the entire capacity record when published separately', async () => {
  await expect(check([legacy])).resolves.toEqual([legacy]);
  const updated = { ...legacy, authorized_capacity: 80 };
  await expect(check([updated])).resolves.toEqual([updated]);
  await expect(check([{ ...updated, capacity: 70, authorized_capacity: null }])).resolves.toHaveLength(1);
  await expect(check([{ ...updated, authorized_capacity: 81 }])).rejects.toThrow('정원');
  await expect(check([{ ...updated, authorized_capacity: null }])).rejects.toThrow('정원');
});

it('does not cache an inconsistent manifest, duplicate code, impossible coordinates or a mismatched file', async () => {
  await expect(check([legacy], [legacy], '9999-01-01T00:00:00Z')).rejects.toThrow('기준일');
  await expect(check([legacy, legacy])).rejects.toThrow('식별');
  await expect(check([{ ...legacy, lat: -91 }])).rejects.toThrow('위치');
  await expect(check([legacy], [])).rejects.toThrow('일치');
});
