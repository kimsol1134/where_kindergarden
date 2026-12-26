import { describe, expect, it } from 'vitest';
import { compareDirectory, detectReviewPlatform, getEvidenceUrl, matchesAccess, reviewDirectory } from '../review-directory';
import { loadReviewLinkItems } from '../review-link-index';
import type { ReviewLink } from '@/types/review';

const base: ReviewLink = {
  id: 'R1', kindergartenId: 'K1', title: '원글', source: 'other', snippet: '',
  url: 'https://blog.naver.com/post', date: null, sourceName: '글', collectedAt: '2026-01-01',
};

describe('review directory', () => {
  it('orders known publication days before unknown dates in both directions', () => {
    const rows = [null, '2026-01-02', '2024-01-02', '2026-01-01'].map((date, i) => ({ ...base, date, id: String(i) }));
    const data = reviewDirectory({ version: '2026-01-01', reviews: { K1: rows }, totalCount: 4, kindergartenCount: 1 }, []);
    expect(data.toSorted(compareDirectory).map(item => item.review.id)).toEqual(['3', '2', '0', '1']);
    expect(data.toSorted((a, b) => compareDirectory(a, b, 'oldest')).map(item => item.review.id))
      .toEqual(['2', '3', '0', '1']);
  });

  it('classifies only matching host suffixes and treats missing conditions as unknown', () => {
    expect(detectReviewPlatform(base)).toBe('naver_blog');
    expect(detectReviewPlatform({ ...base, url: 'https://blog.naver.com.example.org/post' })).toBe('other');
    expect(detectReviewPlatform({ ...base, url: 'https://newfacebook.com/' })).toBe('other');
    expect(matchesAccess(base, 'unknown')).toBe(true);
    expect(matchesAccess(base, 'public')).toBe(false);
    expect(matchesAccess({ ...base, accessMode: 'login' }, 'unknown')).toBe(false);
    expect(matchesAccess({ ...base, accessMode: 'partner' }, 'partner')).toBe(true);
    expect(getEvidenceUrl({ ...base, structuredFields: { searchUrl: 'javascript:void(0)' } })).toBeNull();
  });

  it('reuses a validated snapshot and partitions public, private and unspecified links exactly once', () => {
    const first = loadReviewLinkItems();
    const second = loadReviewLinkItems();
    expect(second).toBe(first);
    expect(first.items.filter(item => matchesAccess(item.review, 'public'))).toHaveLength(first.publicCount);
    expect(first.items.every(({ review }) => (['public', 'login', 'partner', 'unknown'] as const)
      .filter(mode => matchesAccess(review, mode)).length === 1)).toBe(true);
  });
});
