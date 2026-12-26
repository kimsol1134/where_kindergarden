import { describe, expect, it } from 'vitest';
import { getReviewInsights } from '../review-insights';
import type { ReviewLink } from '@/types';

const baseReview: ReviewLink = {
  id: 'rev-1',
  kindergartenId: 'K001',
  title: '입학설명회 후기',
  url: 'https://example.com',
  source: 'naver_blog',
  sourceName: '블로그',
  snippet: '',
  date: null,
  collectedAt: '2026-06-24T00:00:00.000Z',
};

describe('getReviewInsights', () => {
  it('labels topics without labeling sentiment, first-hand experience or freshness', () => {
    const insights = getReviewInsights({ ...baseReview,
      title: '추천하지 않아요. 입학설명회 후기',
      snippet: '상담 때 통학차량 노선과 모집 일정을 확인했습니다.',
      date: '2026-03-01',
    });
    expect(insights.map(insight => insight.label)).toEqual(['통학 관련 표현', '상담·모집 관련 표현']);
  });

  it('ignores unverified summaries, hidden content and ambiguous excerpts', () => {
    const plain = { ...baseReview, title: '체험단 이벤트', summary: '급식과 교육비', tags: ['학부모 추천'] };
    expect(getReviewInsights(plain)).toEqual([]);
    expect(getReviewInsights({ ...plain, title: '급식', sharedDestination: true })).toEqual([]);
    expect(getReviewInsights({ ...plain, title: '차량', structuredFields: { snippetOnly: true } })).toEqual([]);
    expect(getReviewInsights({ ...plain, title: '돌봄, 알레르기, 원비' }).map(r => r.label))
      .toEqual(['돌봄 관련 표현', '급식 관련 표현', '비용 관련 표현']);
  });
});
