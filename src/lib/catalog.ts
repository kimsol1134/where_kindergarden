import type { KindergartenRaw } from '@/stores/kindergartenStore';
import { validCapacity } from './capacity-disclosure';
import manifest from '../../public/data/freshness.json';

const resource = '/data/kindergartens.json';
const source = manifest.sources.kindergartens;
const cacheName = 'where-kindergarten-public-v1';

export async function verifiedCatalog(bytes: ArrayBuffer, expected = source): Promise<KindergartenRaw[]> {
  if (expected.status !== 'complete' || !Number.isFinite(Date.parse(expected.checkedAt)) ||
      Date.parse(expected.checkedAt) > Date.now() + 300_000) throw new Error('기관 자료 기준일을 확인할 수 없어요.');
  if (globalThis.crypto?.subtle) {
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    const hex = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
    if (hex !== expected.checksumSha256) throw new Error('기관 파일과 기준일이 일치하지 않아요.');
  }
  const data: unknown = JSON.parse(new TextDecoder().decode(bytes));
  if (!Array.isArray(data) || !data.length || data.length !== expected.totalCount) {
    throw new Error('기관 자료 일부가 빠져 있어요.');
  }
  const ids = new Set<string>();
  for (const row of data) {
    if (!row || typeof row.kindercode !== 'string' || !row.kindercode || ids.has(row.kindercode) ||
        typeof row.name !== 'string' || typeof row.address !== 'string' ||
        !Number.isFinite(row.lat) || !Number.isFinite(row.lng) || Math.abs(row.lat) > 90 || Math.abs(row.lng) > 180) {
      throw new Error('기관 식별 정보 또는 위치를 확인할 수 없어요.');
    }
    if ('authorized_capacity' in row && !validCapacity(row)) throw new Error('기관 정원 기준을 확인할 수 없어요.');
    ids.add(row.kindercode);
  }
  return data;
}

/** A single same-version public snapshot. No searches, geocodes, or user selections in CacheStorage. */
export async function readCatalog() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8_000);
  try {
    const response = await fetch(resource, { cache: 'no-store', signal: controller.signal });
    if (!response.ok) throw new Error('기관 자료 응답 오류');
    const bytes = await response.arrayBuffer();
    const rows = await verifiedCatalog(bytes);
    if ('caches' in globalThis && globalThis.crypto?.subtle) {
      // Cache writes must not delay initial results or turn quota failures into search errors.
      void caches.open(cacheName).then(cache => cache.put(resource, new Response(bytes))).catch(() => {});
    }
    return { rows, cached: false };
  } catch {
    try {
      if ('caches' in globalThis && globalThis.crypto?.subtle) {
        const snapshot = await (await caches.open(cacheName)).match(resource);
        if (snapshot) return { rows: await verifiedCatalog(await snapshot.arrayBuffer()), cached: true };
      }
    } catch { /* A corrupt or different release must not inherit the current date label. */ }
    throw new Error('기관 자료를 확인할 수 없어요. 연결을 확인한 뒤 다시 시도해 주세요.');
  } finally {
    clearTimeout(timer);
  }
}
