import type { ReviewLink, ReviewsData } from '@/types/review';

/** Use the post itself for navigation and matching. Leave the raw acquisition record intact. */
export function reviewDestination(value: string): string | null {
  if (typeof value !== 'string' || value.includes('\\') || /[\r\n\t]/u.test(value)) return null;
  const url = value.replace(/^http:\/\/cafe\.naver\.com\//i, 'https://cafe.naver.com/');
  if (!/^https:\/\//i.test(url)) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' || !parsed.hostname || parsed.username || parsed.password) return null;
    if (parsed.search && (parsed.hostname === 'cafe.naver.com' || parsed.hostname === 'm.cafe.naver.com')) {
      // Cafe links to a single post can differ only by the search context. Preserve
      // article identifiers and the original encoding of all unrelated parameters.
      const fields = parsed.search.slice(1).split('&');
      const keep = fields.filter(field => new URLSearchParams(field).keys().next().value?.toLowerCase() !== 'art');
      if (keep.length !== fields.length) {
        parsed.search = keep.filter(Boolean).join('&');
        return parsed.href;
      }
    }
    return url;
  } catch {
    return null;
  }
}

export function isSafeReviewUrl(value: string): boolean {
  return reviewDestination(value) !== null;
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
  if (text < '1900-01-01') return null;
  const time = Date.parse(text);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === text ? text : null;
}

export function reviewDates(review: ReviewLink) {
  const raw = review.structuredFields?.attendanceYear;
  const year = typeof raw === 'number' || (typeof raw === 'string' && /^\d{4}$/.test(raw)) ? Number(raw) : NaN;
  const collected = day(review.collectedAt);
  const written = day(review.date);
  const conflict = !!(collected && written && written > collected);
  const latestYear = Math.min(new Date().getFullYear(), collected ? Number(collected.slice(0, 4)) : Infinity);
  return {
    attended: Number.isInteger(year) && year >= 1900 && year <= latestYear ? year : null,
    written: conflict ? null : written,
    collected, conflict,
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
  const { attended, written, collected, conflict } = reviewDates(review);
  const experience = [attended && '재원 ' + attended + '년', written && '작성 ' + written, conflict && '작성일 확인 필요']
    .filter(Boolean).join(' · ') || '시점 미상';
  return experience + ' · ' + (collected ? '수집 ' + collected : '수집일 미상');
}

function matchingName(value: string) {
  return value.normalize('NFC').replace(/\s+/gu, '').replaceAll('초등학교병설', '초병설');
}

/** An older institution name may reflect a rename. Do not assert a match or a mistake. */
export function referenceNameDiffers(review: ReviewLink, name?: string | null) {
  if (!name) return false;
  return [review.structuredFields?.institutionName, review.structuredFields?.kindergartenName].some(raw =>
    typeof raw === 'string' && !!raw.trim() && matchingName(raw) !== matchingName(name));
}

export function reviewIdentityNote(review: ReviewLink, name?: string | null) {
  const reasons = [
    review.sharedDestination && '여러 원에 연결된 링크예요.',
    referenceNameDiffers(review, name) && '출처의 원 이름이 현재 공시명과 달라요.',
  ].filter(Boolean);
  return reasons.length ? reasons.join(' ') + ' 원문에서 기관명과 주소를 확인하세요.' : null;
}

const rank = { public: 0, login: 1, partner: 2 } as const;
export function compareReviewLinks(a: ReviewLink, b: ReviewLink): number {
  const aRank = a.accessMode ? rank[a.accessMode] ?? 3 : 3;
  const bRank = b.accessMode ? rank[b.accessMode] ?? 3 : 3;
  return aRank - bRank || (reviewDates(b).written ?? '').localeCompare(reviewDates(a).written ?? '');
}

export function visibleReviewLinks(links: ReviewLink[], school: string): ReviewLink[] {
  const urls = new Set<string>();
  const ids = new Set<string>();
  return links.flatMap(item => {
    if (!item?.id || item.kindergartenId !== school || typeof item.title !== 'string' ||
        (item.approvalStatus && item.approvalStatus !== 'approved')) return [];
    const url = reviewDestination(item.url);
    return url ? [url === item.url ? item : { ...item, url }] : [];
  })
    .sort(compareReviewLinks)
    .filter(item => {
      if (urls.has(item.url) || ids.has(item.id)) return false;
      urls.add(item.url);
      ids.add(item.id);
      return true;
    });
}

export function validReviewVersion(version: string) {
  return !!day(version) && Number.isFinite(Date.parse(version)) &&
    Date.parse(version) <= Date.now() + (version.length === 10 ? 9 * 3600_000 : 300_000);
}

/** Check the unfiltered totals first. UI counters count distinct, safe destinations per school. */
export function presentReviews(raw: ReviewsData): ReviewsData {
  if (!raw?.reviews || !validReviewVersion(raw.version) ||
      Object.keys(raw.reviews).length !== raw.kindergartenCount) {
    throw new Error('후기 파일의 기준일이나 기관 수가 맞지 않습니다.');
  }
  let sourceTotal = 0;
  let totalCount = 0;
  const owner = new Map<string, ReviewLink>();
  const reviews: ReviewsData['reviews'] = Object.create(null);
  for (const [school, rows] of Object.entries(raw.reviews)) {
    if (!Array.isArray(rows) || rows.some(row => row?.kindergartenId !== school)) {
      throw new Error('후기 원문과 기관이 일치하지 않습니다.');
    }
    sourceTotal += rows.length;
    const visible = visibleReviewLinks(rows, school);
    if (visible.length) {
      reviews[school] = visible.map(row => {
        const result = { ...row };
        delete result.sharedDestination;
        const first = owner.get(row.url);
        if (first) {
          first.sharedDestination = true;
          result.sharedDestination = true;
        } else owner.set(row.url, result);
        return result;
      });
    }
    totalCount += visible.length;
  }
  if (sourceTotal !== raw.totalCount || (sourceTotal && !totalCount)) {
    throw new Error('후기 원문 수를 확인할 수 없습니다.');
  }
  return { version: raw.version, reviews, totalCount, kindergartenCount: Object.keys(reviews).length };
}
