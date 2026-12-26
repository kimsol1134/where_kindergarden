// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { reviewDistrict, samePost } from '../lib/review-publication';
import { mergeReviews } from '../merge-sigungu-to-region';
import type { RawReviewLink } from '../lib/review-curation';

const row: RawReviewLink = {
  id: 'R', kindergartenId: 'K', title: '제목', source: 'other', url: 'https://example.org/post?id=42',
  sourceName: '원문', snippet: '', collectedAt: '2026-07-01', date: null, content: 'private text',
};

describe('regional publication', () => {
  it('preserves access, timing and moderation evidence, without publishing arbitrary content', () => {
    const current: RawReviewLink = { ...row, approvalStatus: 'approved', evidenceType: 'native_review_page',
      accessMode: 'login', structuredFields: { attendanceYear: 2021 }, evidenceChecksum: 'supplied' };
    const { merged } = mergeReviews({}, { K: [current] });
    expect(merged.K[0]).toMatchObject({ accessMode: 'login', structuredFields: { attendanceYear: 2021 },
      approvalStatus: 'approved', evidenceType: 'native_review_page', date: null, evidenceChecksum: 'supplied' });
    expect(merged.K[0].content).toBeUndefined();
    expect(mergeReviews(merged, { K: [current] })).toMatchObject({ added: 0, dupes: 1 });
    expect(mergeReviews({}, { K: [row] }).merged.K[0].accessMode).toBeUndefined();
  });
  it('stops on pending, rejected, unsafe, mismatched or ambiguous input before deduplication', () => {
    const existing = mergeReviews({}, { K: [row] }).merged;
    for (const approvalStatus of ['pending', 'rejected'] as const) {
      expect(() => mergeReviews(existing, { K: [{ ...row, approvalStatus }] })).toThrow();
    }
    expect(() => mergeReviews({}, { X: [row] })).toThrow();
    expect(() => mergeReviews({}, { K: [{ ...row, url: 'http://user:pass@example.org' }] })).toThrow();
    expect(existing.K).toHaveLength(1);
  });
  it('keeps post IDs distinct while accepting mobile variants of a known post', () => {
    expect(samePost(row.url, 'https://example.org/post?id=43')).toBe(false);
    expect(samePost('https://blog.naver.com/parent/123456789012', 'https://m.blog.naver.com/parent/123456789012')).toBe(true);
    expect(samePost('about:blank', 'about:blank')).toBe(false);
  });
  it('does not link a same-name school across district boundaries or choose among ambiguous matches', () => {
    const a = { name: '해 봄유치원', sido_code: '11', sigungu_code: '11140' };
    const b = { ...a, sigungu_code: '11110' };
    expect(reviewDistrict([a, b], '해봄유치원', '11', '중구')).toBe('11140');
    expect(reviewDistrict([b], a.name, '11', '중구')).toBeUndefined();
    expect(reviewDistrict([a, a], a.name, '11', '중구')).toBeUndefined();
    expect(reviewDistrict([a], a.name, '26', '중구')).toBeUndefined();
  });
});
