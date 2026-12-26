import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { getReviewAccessLabel, isSafeReviewUrl, presentReviews, reviewDestination, reviewDateLabel, reviewEvidenceLabel,
  referenceNameDiffers, reviewDates, reviewIdentityNote, visibleReviewLinks } from '../review-presentation';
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

  it('does not treat the collection day or conflicting dates as recent experience', () => {
    const conflict = { ...base, date: '2026-12-02', structuredFields: { attendanceYear: 2027 } };
    const valid = { ...base, date: '2024-02-29', id: 'new', url: base.url + '/2024' };
    expect(reviewDates(conflict)).toEqual({ written: null, attended: null, collected: '2026-12-01', conflict: true });
    expect(reviewDateLabel(conflict)).toBe('작성일 확인 필요 · 수집 2026-12-01');
    expect(visibleReviewLinks([conflict, valid], 'K1')).toEqual([valid, conflict]);
    expect(reviewDates({ ...base, date: '0001-01-01' }).written).toBeNull();
  });

  it('removes Cafe search context before comparison while preserving access labels and article numbers', () => {
    const clean = 'https://cafe.naver.com/parent/42';
    const first = { ...base, url: clean + '?art=old', accessMode: 'login' as const };
    const duplicate = { ...first, url: clean + '?a%72t=other&ART=', id: 'R2' };
    const related = { ...first, url: clean, kindergartenId: 'K2', id: 'R3' };
    const data = presentReviews({ version: '2026-12-01', totalCount: 3, kindergartenCount: 2,
      reviews: { K1: [first, duplicate], K2: [related] } });
    expect(data.totalCount).toBe(2);
    expect(data.reviews.K1).toHaveLength(1);
    for (const row of Object.values(data.reviews).flat()) {
      expect(row.url).toBe(clean);
      expect(getReviewAccessLabel(row)).toBe('로그인 필요');
      expect(row.sharedDestination).toBe(true);
    }
    expect(first.url).toBe(clean + '?art=old');
    expect(reviewDestination('http://cafe.naver.com/read?clubid=7&art=x&articleid=89&sort=a%20b#post'))
      .toBe('https://cafe.naver.com/read?clubid=7&articleid=89&sort=a%20b#post');
    expect(reviewDestination('https://m.cafe.naver.com/c/24?art=')).toBe('https://m.cafe.naver.com/c/24');
    const other = 'https://cafe.naver.com.example.org/parent/42?art=other';
    expect(reviewDestination(other)).toBe(other);
  });

  it('derives multi-school warnings after moderation without mutating the source', () => {
    const next = { ...base, kindergartenId: 'K2', id: 'R2' };
    const raw = { version: '2026-11-01', totalCount: 3, kindergartenCount: 2, reviews: { K1: [base, base], K2: [next] } };
    const data = presentReviews(raw);
    expect(data.totalCount).toBe(2);
    for (const row of Object.values(data.reviews).flat()) expect(reviewIdentityNote(row)).toContain('여러 원');
    expect(base.sharedDestination).toBeUndefined();
    const single = presentReviews({ ...raw, reviews: { K1: [{ ...base, sharedDestination: true }, base],
      K2: [{ ...next, approvalStatus: 'rejected' }] } });
    expect(reviewIdentityNote(single.reviews.K1[0])).toBeNull();
  });

  it('accounts for abbreviation, whitespace and a potential change of name', () => {
    const item = { ...base, structuredFields: { kindergartenName: '솔 초등학교 병설 유치원' } };
    expect(reviewIdentityNote(item, '솔초병설유치원')).toBeNull();
    expect(referenceNameDiffers(item, '솔초병설유치원'.normalize('NFD'))).toBe(false);
    expect(reviewIdentityNote(item, '다른유치원')).toContain('공시명');
    expect(reviewIdentityNote({ ...item, structuredFields: { institutionName: '  ' } }, '원')).toBeNull();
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

  it('opens old Cafe posts over HTTPS without changing IDs and merges the same destination once', () => {
    const legacy = { ...base, url: 'http://cafe.naver.com/ArticleRead.nhn?clubid=20&articleid=137' };
    const secure = { ...legacy, id: 'r2', url: 'https://cafe.naver.com/ArticleRead.nhn?clubid=20&articleid=137' };
    const other = { ...secure, id: 'r3', url: secure.url.replace('137','138') };
    const result = visibleReviewLinks([legacy, secure, other], 'K1');
    expect(result.map(item => item.url)).toEqual([secure.url, other.url]);
    expect(result.map(item => item.id)).toEqual([legacy.id, other.id]);
    expect(legacy.url.startsWith('http:')).toBe(true);
    expect(isSafeReviewUrl('http://example.org/')).toBe(false);
    expect(isSafeReviewUrl('http://cafe.naver.com.example.org/post')).toBe(false);
  });

  it('validates every published row and accounts for duplicate destinations per school', () => {
    const raw = JSON.parse(readFileSync('public/data/reviews.json', 'utf8')) as ReviewsData;
    const result = presentReviews(raw);
    const links = Object.values(result.reviews).flat();
    expect(links).toHaveLength(result.totalCount);
    expect(links.every(link => link.url.startsWith('https://'))).toBe(true);
    const uses = new Map<string, number>();
    for (const link of links) uses.set(link.url, (uses.get(link.url) ?? 0) + 1);
    expect(links.every(link => !!link.sharedDestination === ((uses.get(link.url) ?? 0) > 1))).toBe(true);
    expect(links.length).toBeGreaterThan(100);
    expect(links.filter(link => !link.date && !link.structuredFields?.attendanceYear)
      .every(link => reviewDateLabel(link).startsWith('시점 미상'))).toBe(true);
    expect(links.filter(link => !link.accessMode).every(link => getReviewAccessLabel(link) === '접근 조건 미확인')).toBe(true);
    expect(Object.values(result.reviews).every(items => new Set(items.map(item => item.url)).size === items.length)).toBe(true);
  });
});
