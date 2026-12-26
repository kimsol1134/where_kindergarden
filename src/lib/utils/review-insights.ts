import type { ReviewLink } from '@/types';

// Topics cannot prove a visit, satisfaction, authorship, service availability or endorsement.
const topics = [
  ['통학 관련 표현', /통학|차량|셔틀|노선/u],
  ['돌봄 관련 표현', /돌봄|방과\s?후|연장반|방학/u],
  ['급식 관련 표현', /급식|간식|식단|알레르기/u],
  ['비용 관련 표현', /비용|원비|교육비|특별활동비/u],
  ['상담·모집 관련 표현', /상담|입학설명회|원아\s?모집|접수/u],
] as const;

export function getReviewInsights(review: ReviewLink) {
  if (review.sharedDestination || review.structuredFields?.snippetOnly === true ||
      review.evidenceType === 'structured_list_row') return [];
  const text = [review.title, review.snippet].join(' ');
  return topics.filter(([, pattern]) => pattern.test(text)).slice(0, 3).map(([label]) => ({ label }));
}
