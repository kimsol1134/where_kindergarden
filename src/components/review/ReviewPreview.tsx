'use client';

import { getReviewAccessLabel, reviewDateLabel, reviewEvidenceLabel, reviewIdentityNote, visibleReviewLinks } from '@/lib/review-presentation';

import { useEffect } from 'react';
import Newspaper from 'lucide-react/dist/esm/icons/newspaper';
import { useReviewStore } from '@/stores';
import { getReviewInsights } from '@/lib/utils/review-insights';
import type { ReviewLink } from '@/types';

interface ReviewPreviewProps {
  kindergartenId: string;
  schoolName?: string;
  onViewAll: () => void;
}

function PreviewCard({ review, schoolName }: { review: ReviewLink; schoolName?: string }) {
  const note = reviewIdentityNote(review, schoolName);
  const primaryInsight = note ? null : getReviewInsights(review)[0];

  return (
    <a
      href={review.url}
      target="_blank"
      rel="noopener noreferrer"
      className="block p-3.5 bg-white hover:bg-amber-50 rounded-xl border border-amber-100 hover:border-amber-200 transition-all group shadow-sm"
    >
      <p className="mb-1 text-xs font-semibold text-emerald-800">{getReviewAccessLabel(review)} · {reviewEvidenceLabel(review)}</p>
      <h5 className="text-sm font-semibold text-gray-900 group-hover:text-amber-800 line-clamp-1 mb-1">
        {review.title}
      </h5>
      <p className="mb-1 text-xs text-gray-600">{reviewDateLabel(review)}</p>
      {primaryInsight && (
        <span className="mb-1 inline-flex rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-amber-700">
          {primaryInsight.label}
        </span>
      )}
      {note && <p className="text-xs leading-5 text-amber-900">{note}</p>}
      {!note && review.snippet && (
        <p className="text-xs text-gray-600 line-clamp-1">출처 설명  {review.snippet}</p>
      )}
    </a>
  );
}

export function ReviewPreview({ kindergartenId, schoolName, onViewAll }: ReviewPreviewProps) {
  const reviews = useReviewStore(state => state.getByKindergartenId(kindergartenId));
  const load = useReviewStore(state => state.loadSchool);
  useEffect(() => { void load(kindergartenId); }, [kindergartenId, load]);

  if (reviews.length === 0) {
    return null;
  }

  const sortedReviews = visibleReviewLinks(reviews, kindergartenId);

  const previewReviews = sortedReviews.slice(0, 2);

  return (
    <div className="p-5 border-b border-gray-100">
      <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5">
        <h4 className="text-sm font-bold text-amber-900 mb-3 flex items-center gap-2">
          <div className="w-7 h-7 bg-amber-100 rounded-full flex items-center justify-center">
            <Newspaper className="w-4 h-4 text-amber-800" />
          </div>
          후기와 관련 글
          <span className="ml-auto text-xs font-bold text-white bg-amber-800 px-2.5 py-1 rounded-full shadow-sm">
            {sortedReviews.length}건
          </span>
        </h4>

        <div className="space-y-2">
          {previewReviews.map((review) => (
            <PreviewCard key={review.id} review={review} schoolName={schoolName} />
          ))}
        </div>

        <button
          onClick={onViewAll}
          className="mt-3 w-full text-center text-sm font-bold text-white bg-amber-800 hover:bg-amber-900 py-2.5 rounded-xl transition-colors shadow-sm"
        >
          후기 전체보기 →
        </button>
      </div>
    </div>
  );
}
