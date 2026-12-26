import type { ReviewLink, ReviewsData } from '@/types/review';

export function isSafeReviewUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return ['https:', 'http:'].includes(parsed.protocol) && !!parsed.hostname &&
      !parsed.username && !parsed.password;
  } catch {
    return false;
  }
}

export function getReviewAccessLabel(review: ReviewLink): string {
  switch (review.accessMode) {
    case 'public': return '공개 표시';
    case 'login': return '로그인 필요';
    case 'partner': return '별도 권한 필요';
    default: return '접근 조건 미확인';
  }
}

function day(value: string | null | undefined): string | null {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}(T|$)/.test(value)) return null;
  const text = value.slice(0, 10);
  const time = Date.parse(text);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === text ? text : null;
}

export function reviewDates(review: ReviewLink) {
  const raw = review.structuredFields?.attendanceYear;
  const year = typeof raw === 'number' || (typeof raw === 'string' && /^\d{4}$/.test(raw)) ? Number(raw) : NaN;
  return {
    attended: Number.isInteger(year) && year >= 1900 && year <= new Date().getFullYear() ? year : null,
    written: day(review.date),
    collected: day(review.collectedAt),
  };
}

export function reviewEvidenceLabel(review: ReviewLink): string {
  switch (review.structuredFields?.verifiedAuthorType) {
    case 'guardian': return '보호자 경험';
    case 'institution': return '기관 소식·홍보';
  }
  if (review.structuredFields?.snippetOnly === true) return '검색 목록 발췌 · 홍보 글 포함 가능';
  switch (review.evidenceType) {
    case 'native_review_page': return reviewDates(review).attended ? '재원 경험 후기' : '후기 플랫폼';
    case 'structured_list_row': return '목록형 정보';
    case 'longform_post': return '게시글 · 작성자 미확인';
    default: return '자료 유형 미확인';
  }
}

export function reviewDateLabel(review: ReviewLink): string {
  const { attended, written, collected } = reviewDates(review);
  const experience = [attended && '재원 ' + attended + '년', written && '작성 ' + written]
    .filter(Boolean).join(' · ') || '시점 미상';
  return experience + ' · ' + (collected ? '수집 ' + collected : '수집일 미상');
}

const rank = { public: 0, login: 1, partner: 2 } as const;
export function compareReviewLinks(a: ReviewLink, b: ReviewLink): number {
  const aRank = a.accessMode ? rank[a.accessMode] ?? 3 : 3;
  const bRank = b.accessMode ? rank[b.accessMode] ?? 3 : 3;
  return aRank - bRank || (b.date ?? '').localeCompare(a.date ?? '');
}

export function visibleReviewLinks(links: ReviewLink[], school: string): ReviewLink[] {
  const urls = new Set<string>();
  const ids = new Set<string>();
  return links.filter(item => item && item.id && item.kindergartenId === school &&
    (!item.approvalStatus || item.approvalStatus === 'approved') &&
    typeof item.title === 'string' && isSafeReviewUrl(item.url))
    .sort(compareReviewLinks)
    .filter(item => {
      if (urls.has(item.url) || ids.has(item.id)) return false;
      urls.add(item.url);
      ids.add(item.id);
      return true;
    });
}

/** Check the unfiltered totals first. UI counters count distinct, safe destinations per school. */
export function presentReviews(raw: ReviewsData): ReviewsData {
  if (!raw?.reviews || !day(raw.version) || !Number.isFinite(Date.parse(raw.version)) ||
      Date.parse(raw.version) > Date.now() + (raw.version.length === 10 ? 9 * 3600_000 : 300_000) ||
      Object.keys(raw.reviews).length !== raw.kindergartenCount) {
    throw new Error('후기 파일의 기준일이나 기관 수가 맞지 않습니다.');
  }
  let sourceTotal = 0;
  let totalCount = 0;
  const reviews: ReviewsData['reviews'] = Object.create(null);
  for (const [school, rows] of Object.entries(raw.reviews)) {
    if (!Array.isArray(rows) || rows.some(row => row?.kindergartenId !== school)) {
      throw new Error('후기 원문과 기관이 일치하지 않습니다.');
    }
    sourceTotal += rows.length;
    const visible = visibleReviewLinks(rows, school);
    if (visible.length) reviews[school] = visible;
    totalCount += visible.length;
  }
  if (sourceTotal !== raw.totalCount || (sourceTotal && !totalCount)) {
    throw new Error('후기 원문 수를 확인할 수 없습니다.');
  }
  return { version: raw.version, reviews, totalCount, kindergartenCount: Object.keys(reviews).length };
}
