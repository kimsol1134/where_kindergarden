import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { getReviewAccessLabel, isSafeReviewUrl, presentReviews, reviewDateLabel, reviewEvidenceLabel,
  visibleReviewLinks } from '../review-presentation';
import type { ReviewLink, ReviewsData } from '../../types/review';

const base: ReviewLink = {
  id: 'R1', kindergartenId: 'K1', title: '원문', source: 'naver_blog',
  sourceName: '블로그', url: 'https://example.com/post', date: null, snippet: '',
  collectedAt: '2026-12-01T00:00:00Z',
};

describe('review access, time and evidence', () => {
  it('leaves legacy conditions unknown and distinguishes attendance and publication from crawling', () => {
    expect(getReviewAccessLabel(base)).toBe('접근 조건 미확인');
    expect(getReviewAccessLabel({ ...base, accessMode: 'login' })).toBe('로그인 필요');
    expect(getReviewAccessLabel({ ...base, accessMode: 'public' })).toBe('공개 표시');
    expect(getReviewAccessLabel({ ...base, accessMode: 'partner' })).toBe('별도 권한 필요');
    expect(reviewDateLabel(base)).toBe('시점 미상 · 수집 2026-12-01');
    expect(reviewDateLabel({ ...base, date: '2025-02-29', structuredFields: { attendanceYear: '2018' } }))
      .toBe('재원 2018년 · 수집 2026-12-01');
    expect(reviewDateLabel({ ...base, date: '2021-02-02', structuredFields: { attendanceYear: 2019 } }))
      .toBe('재원 2019년 · 작성 2021-02-02 · 수집 2026-12-01');
    expect(reviewEvidenceLabel({ ...base, structuredFields: { snippetOnly: true } })).toContain('목록');
    expect(reviewEvidenceLabel({ ...base, structuredFields: { verifiedAuthorType: 'institution' } })).toBe('기관 소식·홍보');
    expect(reviewEvidenceLabel({ ...base, evidenceType: 'longform_post' })).not.toContain('보호자 경험');
  });

  it('filters unsafe, duplicate, rejected and mismatched links before rendering', () => {
    const open: ReviewLink = { ...base, id: 'R2', accessMode: 'public' };
    const login: ReviewLink = { ...base, id: 'R3', accessMode: 'login', url: 'https://example.org/login' };
    expect(visibleReviewLinks([base, login, open, { ...open, id: 'R4', approvalStatus: 'rejected' }], 'K1'))
      .toEqual([open, login]);
    expect(visibleReviewLinks([open], 'K2')).toEqual([]);
    for (const url of ['javascript:alert(1)', 'file:///tmp', 'https://user:pass@example.org/', 'intent://app/']) {
      expect(isSafeReviewUrl(url)).toBe(false);
    }
    expect(() => presentReviews({ version: '2026-11-01', totalCount: 1, kindergartenCount: 1, reviews: { K2: [base] } })).toThrow();
  });

  it('validates every published row and accounts for duplicate destinations per school', () => {
    const raw = JSON.parse(readFileSync('public/data/reviews.json', 'utf8')) as ReviewsData;
    const result = presentReviews(raw);
    const links = Object.values(result.reviews).flat();
    expect(links).toHaveLength(result.totalCount);
    expect(links.length).toBeGreaterThan(100);
    expect(links.filter(link => !link.date && !link.structuredFields?.attendanceYear)
      .every(link => reviewDateLabel(link).startsWith('시점 미상'))).toBe(true);
    expect(links.filter(link => !link.accessMode).every(link => getReviewAccessLabel(link) === '접근 조건 미확인')).toBe(true);
    expect(Object.values(result.reviews).every(items => new Set(items.map(item => item.url)).size === items.length)).toBe(true);
  });
});
