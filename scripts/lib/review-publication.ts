import type { ReviewLink } from '../../src/types/review';
import { SIGUNGU_CODES } from '../data/sigungu-codes';
import { isSafeReviewUrl } from '../../src/lib/review-presentation';
import { canonicalizeKnownReviewUrl } from '../../src/lib/utils/review-acquisition';
import { createReviewId, type RawReviewLink } from './review-curation';

/** A missing legacy status does not imply verified authorship or public access. */
export function assertPublicLink(row: RawReviewLink, school: string) {
  if (!school || row.kindergartenId !== school) throw new Error('후기와 기관 코드가 다릅니다.');
  if (row.approvalStatus != null && row.approvalStatus !== 'approved') throw new Error('승인 대기 또는 반려된 후기는 공개할 수 없습니다.');
  if (!isSafeReviewUrl(row.url) || !row.title?.trim()) throw new Error('후기 제목 또는 공개 주소를 확인하세요.');
  if (row.accessMode != null && !['public', 'login', 'partner'].includes(row.accessMode)) {
    throw new Error('알 수 없는 후기 접근 조건입니다.');
  }
}

export function regionalLink(raw: RawReviewLink, school: string): ReviewLink {
  assertPublicLink(raw, school);
  const { kindergartenId, title, url, source, sourceName, snippet, summary, tags, date, collectedAt,
    relevanceScore, accessMode, evidenceType, extractionMethod, evidenceChecksum, rating, structuredFields,
    evidence, approvalStatus, approvedAt, approvedBy } = raw;
  // Preserve supplied provenance. Never publish raw content, unknown fields, or a derived shared flag.
  return { id: createReviewId(raw), kindergartenId, title, url, source, sourceName: sourceName ?? '',
    snippet: snippet ?? '', summary, tags, date, collectedAt, relevanceScore, accessMode, evidenceType,
    extractionMethod, evidenceChecksum, rating, structuredFields, evidence, approvalStatus, approvedAt, approvedBy };
}

/** Never replace an unmatched post with an unrelated first result. Keep article-identifying query parameters. */
export function samePost(requested: string, candidate: string) {
  if (!isSafeReviewUrl(requested) || !isSafeReviewUrl(candidate)) return false;
  const key = (value: string) => canonicalizeKnownReviewUrl(value).replace(/^https?:\/\//i, '').replace(/\/$/, '');
  return key(requested) === key(candidate);
}

type SchoolKey = { name: string; sigungu_code: string; sido_code: string };
export function reviewDistrict(schools: readonly SchoolKey[], name: string, province: string, district: string) {
  const key = (v: string) => v.normalize('NFC').replace(/\s+/g, '');
  const exact = SIGUNGU_CODES.filter(row => row.adminSidoCode === province && key(row.sggName) === key(district));
  if (exact.length !== 1 || !name.trim()) return;
  const code = exact[0].sggCode;
  const matches = schools.filter(row => row.sido_code === province && row.sigungu_code === code && key(row.name) === key(name));
  return matches.length === 1 ? code : undefined;
}
