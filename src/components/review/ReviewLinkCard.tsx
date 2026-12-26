'use client';

import { getReviewAccessLabel, isSafeReviewUrl, reviewDateLabel, reviewEvidenceLabel } from '@/lib/review-presentation';

import ExternalLink from 'lucide-react/dist/esm/icons/external-link';
import Trash2 from 'lucide-react/dist/esm/icons/trash-2';
import { getReviewInsights, type ReviewInsightTone } from '@/lib/utils/review-insights';
import type { ReviewLink, ReviewSource } from '@/types';

const SOURCE_STYLES: Record<ReviewSource, { label: string; className: string }> = {
  studyholic: { label: '스터디홀릭', className: 'text-sky-700 bg-sky-100' },
  learns: { label: '런즈', className: 'text-violet-700 bg-violet-100' },
  naver_blog: { label: '블로그', className: 'text-green-700 bg-green-100' },
  naver_cafe: { label: '카페', className: 'text-blue-700 bg-blue-100' },
  google: { label: '웹', className: 'text-yellow-700 bg-yellow-100' },
  naver_place: { label: '플레이스', className: 'text-emerald-700 bg-emerald-100' },
  starteacher: { label: '별별선생', className: 'text-purple-700 bg-purple-100' },
  instagram: { label: '인스타그램', className: 'text-pink-700 bg-pink-100' },
  threads: { label: '스레드', className: 'text-neutral-800 bg-neutral-100' },
  x: { label: 'X', className: 'text-slate-800 bg-slate-100' },
  facebook: { label: '페이스북', className: 'text-blue-700 bg-blue-100' },
  other: { label: '기타', className: 'text-gray-700 bg-gray-100' },
};

const INSIGHT_STYLES: Record<ReviewInsightTone, string> = {
  positive: 'bg-emerald-50 text-emerald-700 border-emerald-100',
  caution: 'bg-rose-50 text-rose-700 border-rose-100',
  check: 'bg-amber-50 text-amber-700 border-amber-100',
  recent: 'bg-sky-50 text-sky-700 border-sky-100',
  trust: 'bg-slate-50 text-slate-700 border-slate-100',
};

interface ReviewLinkCardProps {
  review: ReviewLink;
  onDeleteSuggestion?: (reviewId: string, reviewTitle: string) => void;
}

export function ReviewLinkCard({ review, onDeleteSuggestion }: ReviewLinkCardProps) {
  if (!isSafeReviewUrl(review.url)) return null;
  const sourceStyle = SOURCE_STYLES[review.source] ?? SOURCE_STYLES.other;
  const insights = getReviewInsights(review);

  const handleDeleteClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    onDeleteSuggestion?.(review.id, review.title);
  };

  return (
    <div className="relative group/card">
      <a
        href={review.url}
        target="_blank"
        rel="noopener noreferrer"
        className="block bg-white border border-gray-200 hover:border-emerald-200 hover:shadow-sm rounded-xl p-4 transition-all group"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1.5 flex-wrap">
              <span className={`text-xs font-bold px-1.5 py-0.5 rounded ${sourceStyle.className}`}>
                {sourceStyle.label}
              </span>
              <span className="rounded bg-slate-100 px-2 py-1 text-xs font-semibold text-slate-800">
                {getReviewAccessLabel(review)}
              </span>
              <span className="text-xs text-gray-600">{reviewEvidenceLabel(review)}</span>
              {review.tags && review.tags.length > 0 && (
                <div className="flex gap-1">
                  {review.tags.map((tag, i) => (
                    <span key={i} className="text-[10px] px-1.5 py-0.5 rounded bg-gray-100 text-gray-600 font-medium">
                      #{tag}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {insights.length > 0 && (
              <div className="mb-2 flex flex-wrap gap-1.5">
                {insights.map((insight) => (
                  <span
                    key={insight.label}
                    className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${INSIGHT_STYLES[insight.tone]}`}
                  >
                    {insight.label}
                  </span>
                ))}
              </div>
            )}
            
            <h5 className="text-sm font-medium text-gray-900 group-hover:text-emerald-700 transition-colors line-clamp-2 mb-1">
              {review.title}
            </h5>
            
            {review.summary ? (
              <p className="text-sm text-gray-600 font-medium mt-1 line-clamp-2 bg-emerald-50/50 p-2 rounded-md border border-emerald-100/50">
                요약  {review.summary}
              </p>
            ) : (
              review.snippet && (
                <p className="text-xs text-gray-600 line-clamp-2"><span>발췌·요약  </span><span>{review.snippet}</span></p>
              )
            )}
            
            <div className="mt-2 space-y-1 pr-11 text-xs text-gray-600">
              {review.sourceName && <p className="truncate">{review.sourceName}</p>}
              <p>{reviewDateLabel(review)}</p>
              <span className="font-semibold text-emerald-800">원문 확인</span>
            </div>
          </div>
          <ExternalLink className="w-4 h-4 text-gray-300 group-hover:text-emerald-800 flex-shrink-0 mt-1 transition-colors" />
        </div>
      </a>
      
      {onDeleteSuggestion && (
        <button
          onClick={handleDeleteClick}
          className="absolute bottom-2 right-2 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg bg-white/80 backdrop-blur-sm border border-gray-200 opacity-100 md:opacity-0 md:group-hover/card:opacity-100 focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-emerald-700 hover:bg-red-50 hover:border-red-200 transition-all"
          title="삭제 제안"
          aria-label="잘못된 정보 정정·삭제 요청"
        >
          <Trash2 className="w-3.5 h-3.5 text-red-800 hover:text-red-900" />
        </button>
      )}
    </div>
  );
}
