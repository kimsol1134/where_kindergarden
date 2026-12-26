'use client';

import { visibleReviewLinks } from '@/lib/review-presentation';

import { useEffect, useState } from 'react';
import Loader2 from 'lucide-react/dist/esm/icons/loader-2';
import Plus from 'lucide-react/dist/esm/icons/plus';
import { useReviewStore } from '@/stores';
import { ReviewLinkCard } from './ReviewLinkCard';
import { ReviewEmpty } from './ReviewEmpty';
import { ReviewSuggestionModal } from './ReviewSuggestionModal';

interface ReviewLinkListProps {
  kindergartenId: string;
  schoolName?: string;
}

export function ReviewLinkList({ kindergartenId, schoolName }: ReviewLinkListProps) {
  const { isLoading, error, loadSchool, hasSchool, getByKindergartenId, index, data } = useReviewStore();
  const ready = hasSchool(kindergartenId);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [deleteModal, setDeleteModal] = useState<{
    isOpen: boolean;
    reviewId: string;
    reviewTitle: string;
  }>({ isOpen: false, reviewId: '', reviewTitle: '' });

  useEffect(() => {
    void loadSchool(kindergartenId);
  }, [kindergartenId, loadSchool]);

  const handleDeleteSuggestion = (reviewId: string, reviewTitle: string) => {
    setDeleteModal({ isOpen: true, reviewId, reviewTitle });
  };

  if (!ready && (isLoading || !error)) {
    return (
      <div className="flex flex-col items-center justify-center py-12">
        <Loader2 className="w-6 h-6 animate-spin text-gray-300" />
        <span className="text-xs text-gray-600 mt-2">후기 로딩 중...</span>
      </div>
    );
  }

  if (!ready && error) {
    return (
      <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
        <p role="alert" className="text-sm text-red-800">{error}</p>
        <button type="button" className="mt-3 min-h-11 rounded-md border border-gray-300 px-4 text-sm"
          onClick={() => void loadSchool(kindergartenId)}>다시 시도</button>
      </div>
    );
  }

  const reviews = getByKindergartenId(kindergartenId);

  if (reviews.length === 0) {
    return <ReviewEmpty kindergartenId={kindergartenId} />;
  }

  const sortedReviews = visibleReviewLinks(reviews, kindergartenId);

  return (
    <>
      <div className="space-y-3 p-4">
        <p className="text-xs leading-5 text-gray-600">
          목록 기준 {(data?.version ?? index?.version)?.slice(0, 10)} · 공개 표시는 수집 당시 기준이에요. 원문 사이트에서 로그인을 요청할 수 있어요.</p>
        {sortedReviews.map((review) => (
          <ReviewLinkCard 
            key={review.id} 
            review={review}
            schoolName={schoolName}
            onDeleteSuggestion={handleDeleteSuggestion}
          />
        ))}
        
        {/* Add Suggestion Button */}
        <button
          onClick={() => setIsAddModalOpen(true)}
          className="w-full py-3 px-4 border-2 border-dashed border-emerald-200 hover:border-emerald-400 rounded-xl text-emerald-800 hover:text-emerald-700 font-medium text-sm flex items-center justify-center gap-2 transition-colors bg-emerald-50/50 hover:bg-emerald-50"
        >
          <Plus className="w-4 h-4" />
          후기 추가 제안하기
        </button>
      </div>

      {/* Add Modal */}
      <ReviewSuggestionModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        kindergartenId={kindergartenId}
        type="add"
      />

      {/* Delete Modal */}
      <ReviewSuggestionModal
        isOpen={deleteModal.isOpen}
        onClose={() => setDeleteModal({ isOpen: false, reviewId: '', reviewTitle: '' })}
        kindergartenId={kindergartenId}
        type="delete"
        reviewId={deleteModal.reviewId}
        reviewTitle={deleteModal.reviewTitle}
      />
    </>
  );
}
