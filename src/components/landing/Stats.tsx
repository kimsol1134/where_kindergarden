import Link from 'next/link';
import { loadReviewLinkItems } from '@/lib/review-link-index';
import { TOTAL_KINDERGARTEN_COUNT, TOTAL_SIDO_COUNT } from '@/lib/constants';

export function Stats() {
  const { items, reviewsData } = loadReviewLinkItems();

  const publiclyMarked = new Set(items.filter(({ review, kindergarten }) => kindergarten && review.accessMode === 'public')
    .map(({ review }) => review.kindergartenId)).size;

  return (
    <section className="py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6 lg:grid-cols-5">
          <div className="brand-card flex flex-row flex-wrap items-center gap-4 rounded-[1.75rem] p-[min(1.25rem,5vw)] sm:flex-col sm:gap-2 sm:p-6 sm:text-center">
            <div className="text-[clamp(1.25rem,8vw,1.875rem)] font-bold text-[var(--brand-leaf)] sm:text-4xl">
              {TOTAL_KINDERGARTEN_COUNT.toLocaleString('ko-KR')}
            </div>
            <div className="text-sm text-[var(--brand-ink-soft)]">공시 자료로 찾을 수 있는 유치원</div>
          </div>
          <div className="brand-card flex flex-row flex-wrap items-center gap-4 rounded-[1.75rem] p-[min(1.25rem,5vw)] sm:flex-col sm:gap-2 sm:p-6 sm:text-center">
            <div className="text-[clamp(1.25rem,8vw,1.875rem)] font-bold text-[var(--brand-leaf)] sm:text-4xl">
              전국 {TOTAL_SIDO_COUNT}개
            </div>
            <div className="text-sm text-[var(--brand-ink-soft)]">시·도에서 검색 가능</div>
          </div>
          <div className="brand-card flex flex-row flex-wrap items-center gap-4 rounded-[1.75rem] p-[min(1.25rem,5vw)] sm:flex-col sm:gap-2 sm:p-6 sm:text-center">
            <div className="text-[clamp(1.25rem,8vw,1.875rem)] font-bold text-[var(--brand-leaf)] sm:text-4xl">
              {items.length.toLocaleString('ko-KR')}
            </div>
            <div className="text-sm text-[var(--brand-ink-soft)]">
              {reviewsData.kindergartenCount.toLocaleString('ko-KR')}곳의 후기·목록 링크
            </div>
          </div>
          <Link
            href="/reviews/all/"
            className="brand-card flex flex-row flex-wrap items-center gap-4 rounded-[1.75rem] p-5 transition hover:-translate-y-0.5 hover:border-[rgba(78,169,109,0.28)] sm:flex-col sm:gap-2 sm:p-6 sm:text-center"
          >
            <div className="text-[clamp(1.25rem,8vw,1.875rem)] font-bold text-[var(--brand-leaf)] sm:text-4xl">{publiclyMarked.toLocaleString('ko-KR')}곳</div>
            <div className="text-sm text-[var(--brand-ink-soft)]">공개 표시 링크가 있는 원 · 전체 링크 보기</div>
          </Link>
          <div className="brand-card flex flex-row flex-wrap items-center gap-4 rounded-[1.75rem] p-[min(1.25rem,5vw)] sm:flex-col sm:gap-2 sm:p-6 sm:text-center">
            <div className="text-[clamp(1.25rem,8vw,1.875rem)] font-bold text-[var(--brand-leaf)] sm:text-4xl">무료</div>
            <div className="text-sm text-[var(--brand-ink-soft)]">회원가입 없이 바로 검색</div>
          </div>
        </div>
      </div>
    </section>
  );
}
