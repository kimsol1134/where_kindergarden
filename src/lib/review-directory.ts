import type { ReviewLink, ReviewsData } from '@/types/review';
import { isSafeReviewUrl, reviewDestination, reviewDates, reviewIdentityNote } from './review-presentation';

export interface KindergartenLookupItem {
  kindercode: string;
  name: string;
  address: string;
  sido_code: string;
  sigungu_code: string;
}

export type ReviewPlatformKey = ReviewLink['source'];
export type ReviewSort = 'newest' | 'oldest' | 'kindergarten';
export type AccessFilter = 'all' | 'unknown' | NonNullable<ReviewLink['accessMode']>;

export interface FlatReviewLinkItem {
  review: ReviewLink;
  kindergarten: KindergartenLookupItem | null;
  platform: ReviewPlatformKey;
  written: string | null;
  identityNote: string | null;
}

export const REVIEW_LINK_PAGE_SIZE = 100;

export const REVIEW_PLATFORM_LABELS: Record<ReviewPlatformKey, string> = {
  instagram: 'Instagram',
  threads: 'Threads',
  x: 'X',
  facebook: 'Facebook',
  naver_blog: '네이버 블로그',
  naver_cafe: '네이버 카페',
  naver_place: '네이버 플레이스',
  google: 'Google',
  learns: '런즈',
  studyholic: '스터디홀릭',
  starteacher: '별별선생',
  other: '기타 웹',
};

export const SIDO_LABELS: Record<string, string> = {
  '11': '서울',
  '12': '전남광주',
  '26': '부산',
  '27': '대구',
  '28': '인천',
  '29': '광주',
  '30': '대전',
  '31': '울산',
  '36': '세종',
  '41': '경기',
  '43': '충북',
  '44': '충남',
  '46': '전남',
  '47': '경북',
  '48': '경남',
  '50': '제주',
  '51': '강원',
  '52': '전북',
};

export const PLATFORM_CLASSES: Record<ReviewPlatformKey, string> = {
  instagram: 'bg-pink-50 text-pink-700 border-pink-100',
  threads: 'bg-neutral-100 text-neutral-800 border-neutral-200',
  x: 'bg-slate-100 text-slate-800 border-slate-200',
  facebook: 'bg-blue-50 text-blue-700 border-blue-100',
  naver_blog: 'bg-green-50 text-green-700 border-green-100',
  naver_cafe: 'bg-sky-50 text-sky-700 border-sky-100',
  naver_place: 'bg-emerald-50 text-emerald-700 border-emerald-100',
  google: 'bg-amber-50 text-amber-700 border-amber-100',
  learns: 'bg-violet-50 text-violet-700 border-violet-100',
  studyholic: 'bg-cyan-50 text-cyan-700 border-cyan-100',
  starteacher: 'bg-purple-50 text-purple-700 border-purple-100',
  other: 'bg-gray-100 text-gray-700 border-gray-200',
};

export const isWebReviewUrl = isSafeReviewUrl;

export function getReviewDisplayUrl(url: string): string {
  try {
    const parsedUrl = new URL(url);
    return `${parsedUrl.hostname.replace(/^www\./, '')}${parsedUrl.pathname}`;
  } catch {
    return url;
  }
}

function getStringField(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value : null;
}

function normalizeUrlForCompare(url: string | null): string | null {
  if (!url) return null;
  try {
    const parsedUrl = new URL(url);
    return `${parsedUrl.hostname.replace(/^www\./, '')}${parsedUrl.pathname}`.replace(/\/$/, '').toLowerCase();
  } catch {
    return url.replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/$/, '').toLowerCase();
  }
}

export function getEvidenceUrl(review: ReviewLink): string | null {
  const sourcePageUrl = getStringField(review.evidence?.sourcePageUrl);
  const structuredSearchUrl = getStringField(review.structuredFields?.searchUrl);
  const evidenceSearchUrl = getStringField(review.evidence?.structuredFields?.searchUrl);
  const evidenceUrl = sourcePageUrl ?? structuredSearchUrl ?? evidenceSearchUrl;

  const destination = evidenceUrl && reviewDestination(evidenceUrl);
  if (!destination || normalizeUrlForCompare(destination) === normalizeUrlForCompare(review.url)) {
    return null;
  }

  return destination;
}

export function detectReviewPlatform(review: ReviewLink): ReviewPlatformKey {
  if (review.source !== 'other' && Object.hasOwn(REVIEW_PLATFORM_LABELS, review.source)) return review.source;
  try {
    const host = new URL(review.url).hostname.toLowerCase();
    const matches = (domain: string) => host === domain || host.endsWith('.' + domain);
    if (matches('instagram.com')) return 'instagram';
    if (matches('threads.net') || matches('threads.com')) return 'threads';
    if (matches('x.com') || matches('twitter.com')) return 'x';
    if (matches('facebook.com')) return 'facebook';
    if (matches('blog.naver.com')) return 'naver_blog';
    if (matches('cafe.naver.com')) return 'naver_cafe';
    if (matches('map.naver.com') || matches('place.naver.com')) return 'naver_place';
    if (matches('google.com') || matches('google.co.kr') || matches('maps.app.goo.gl')) return 'google';
  } catch { /* No platform claim for unknown domains. */ }
  return 'other';
}

export function matchesAccess(review: ReviewLink, access: AccessFilter) {
  if (access === 'all') return true;
  if (access === 'unknown') return !['public', 'login', 'partner'].includes(review.accessMode ?? '');
  return review.accessMode === access;
}

// Derive expensive date and identity comparisons once per file instead of on every sort and search.
export function reviewDirectory(data: ReviewsData, schools: KindergartenLookupItem[]): FlatReviewLinkItem[] {
  const byID = new Map(schools.map(item => [item.kindercode, item]));
  return Object.values(data.reviews).flat().map(review => {
    const kindergarten = byID.get(review.kindergartenId) ?? null;
    return {
      review, kindergarten, platform: detectReviewPlatform(review),
      written: reviewDates(review).written,
      identityNote: reviewIdentityNote(review, kindergarten?.name),
    };
  });
}

const byName = new Intl.Collator('ko');
export function compareDirectory(left: FlatReviewLinkItem, right: FlatReviewLinkItem, sort: ReviewSort = 'newest') {
  if (sort === 'kindergarten') {
    const order = byName.compare(left.kindergarten?.name ?? left.review.kindergartenId,
      right.kindergarten?.name ?? right.review.kindergartenId);
    if (order) return order;
  }
  // Unknown and conflicting days always go last, even for oldest-first.
  if (!left.written || !right.written) return Number(!!right.written) - Number(!!left.written);
  if (left.written === right.written) return 0;
  return (sort === 'oldest' ? 1 : -1) * (left.written > right.written ? 1 : -1);
}
