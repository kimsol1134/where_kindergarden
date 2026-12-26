import type { ReviewsData } from '@/types/review';
import { isSafeReviewUrl, presentReviews, validReviewVersion } from './review-presentation';

export const REVIEW_GROUPS = 64;
export interface ReviewCounts {
  schema: 1;
  version: string;
  totalCount: number;
  counts: Record<string, number>;
  sharedUrls: string[];
  digests: string[];
}

// Stable distribution across schools and geographic areas. Requests contain no school ID.
export function groupFor(school: string) {
  let group = 0;
  for (const letter of school) group = (group * 31 + letter.charCodeAt(0)) % REVIEW_GROUPS;
  return group;
}

export function validateCounts(value: ReviewCounts): ReviewCounts {
  if (value?.schema !== 1 || !validReviewVersion(value.version) ||
      !value.counts || typeof value.counts !== 'object' || Array.isArray(value.counts) ||
      !Number.isSafeInteger(value.totalCount) || value.totalCount < 1 ||
      !Array.isArray(value.sharedUrls) || !value.sharedUrls.every(isSafeReviewUrl) ||
      !Array.isArray(value.digests) || value.digests.length !== REVIEW_GROUPS ||
      value.digests.some(item => !/^[0-9a-f]{64}$/.test(item))) throw new Error('후기 목록 정보 오류');
  let sum = 0;
  for (const [school, count] of Object.entries(value.counts)) {
    if (!/^[\w-]{1,80}$/.test(school) || !Number.isSafeInteger(count) || count < 1) {
      throw new Error('기관별 후기 정보 오류');
    }
    sum += count;
  }
  if (sum !== value.totalCount) throw new Error('후기 합계 오류');
  return value;
}

export async function checkedGroup(raw: ReviewsData, group: number, index: ReviewCounts) {
  if (!raw?.reviews || raw.version !== index.version || !index.digests[group]) {
    throw new Error('후기 목록 기준일 불일치');
  }
  if (globalThis.crypto?.subtle) {
    const bytes = new TextEncoder().encode(JSON.stringify(raw));
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    const actual = Array.from(new Uint8Array(digest), value => value.toString(16).padStart(2, '0')).join('');
    if (actual !== index.digests[group]) throw new Error('후기 파일 불일치');
  }
  const { reviews, totalCount } = presentReviews(raw);
  const shared = new Set(index.sharedUrls);
  const expected = Object.keys(index.counts).filter(school => groupFor(school) === group);
  if (expected.length !== Object.keys(reviews).length || raw.totalCount !== totalCount) {
    throw new Error('후기 목록 일부 누락');
  }
  for (const school of expected) {
    if (reviews[school]?.length !== index.counts[school]) throw new Error('기관별 후기 수 불일치');
    for (const review of reviews[school]) {
      // A second school sharing this URL can be in a different group.
      if (shared.has(review.url)) review.sharedDestination = true;
    }
  }
  return reviews;
}
