import { reviewDateLabel, reviewEvidenceLabel } from '@/lib/review-presentation';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import ExternalLink from 'lucide-react/dist/esm/icons/external-link';
import LinkIcon from 'lucide-react/dist/esm/icons/link';
import {
  getReviewAccessLabel,
  getReviewDisplayUrl,
  isWebReviewUrl,
  loadReviewLinkItems,
  REVIEW_LINK_PAGE_SIZE,
  REVIEW_PLATFORM_LABELS,
  SIDO_LABELS,
  type FlatReviewLinkItem,
  getEvidenceUrl,
  PLATFORM_CLASSES,
} from '@/lib/review-link-index';

function getPageHref(pageNumber: number): string {
  return pageNumber === 1 ? '/reviews/all/' : `/reviews/all/page/${pageNumber}/`;
}

function PaginationLinks({ currentPage, totalPages }: { currentPage: number; totalPages: number }) {
  return (
    <nav aria-label="후기 목록 페이지" className="flex flex-col gap-3 rounded-lg border border-gray-200 bg-white p-3">
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
        <Link
          prefetch={false}
          tabIndex={currentPage === 1 ? -1 : 0}
          href={getPageHref(Math.max(1, currentPage - 1))}
          aria-disabled={currentPage === 1}
          className="inline-flex h-10 items-center justify-center rounded-lg border border-gray-200 px-3 font-semibold text-gray-700 aria-disabled:pointer-events-none aria-disabled:opacity-40"
        >
          이전
        </Link>
        <span className="font-semibold text-gray-600">
          {currentPage} / {totalPages} 페이지
        </span>
        <Link
          prefetch={false}
          tabIndex={currentPage === totalPages ? -1 : 0}
          href={getPageHref(Math.min(totalPages, currentPage + 1))}
          aria-disabled={currentPage === totalPages}
          className="inline-flex h-10 items-center justify-center rounded-lg border border-gray-200 px-3 font-semibold text-gray-700 aria-disabled:pointer-events-none aria-disabled:opacity-40"
        >
          다음
        </Link>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {Array.from({ length: totalPages }, (_, index) => index + 1)
          .filter(page => page === 1 || page === totalPages || Math.abs(page - currentPage) <= 2)
          .map(pageNumber => (
          <Link
            key={pageNumber}
            prefetch={false}
            aria-current={pageNumber === currentPage ? 'page' : undefined}
            aria-label={pageNumber + '페이지'}
            href={getPageHref(pageNumber)}
            className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-md px-2 text-xs font-bold ${
              pageNumber === currentPage
                ? 'bg-emerald-800 text-white'
                : 'bg-gray-50 text-gray-600 hover:bg-gray-100'
            }`}
          >
            {pageNumber}
          </Link>
        ))}
      </div>
    </nav>
  );
}

export function AllReviewLinksPage({ pageNumber = 1 }: { pageNumber?: number }) {
  const { items, reviewsData, publicCount } = loadReviewLinkItems();
  const totalPages = Math.max(1, Math.ceil(items.length / REVIEW_LINK_PAGE_SIZE));

  if (pageNumber < 1 || pageNumber > totalPages) {
    notFound();
  }

  const startIndex = (pageNumber - 1) * REVIEW_LINK_PAGE_SIZE;
  const pageItems = items.slice(startIndex, startIndex + REVIEW_LINK_PAGE_SIZE);

  return (
    <main className="min-h-screen [overflow-wrap:anywhere] bg-[var(--brand-page)] px-4 py-6 text-[var(--brand-ink)] sm:px-6 lg:px-8">
      <div className="mx-auto flex max-w-6xl flex-col gap-5">
        <header className="flex flex-col gap-4 border-b border-[rgba(203,188,174,0.45)] pb-5 md:flex-row md:items-end md:justify-between">
          <div>
            <Link
              href="/"
              className="mb-4 inline-flex text-sm font-semibold text-emerald-800 hover:text-[var(--brand-leaf-deep)]"
            >
              우리동네 유치원
            </Link>
            <h1 className="text-2xl font-bold tracking-normal text-[var(--brand-ink)] sm:text-3xl">
              전체 후기 원문 링크
            </h1>
            <p className="mt-2 text-sm text-[var(--brand-ink-soft)]">
              수집된 모든 후기 원문을 정적 웹 페이지에서 페이지 단위로 확인할 수 있습니다.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Link
                href="/reviews"
                className="inline-flex h-10 items-center justify-center rounded-lg border border-gray-200 bg-white px-3 text-sm font-semibold text-gray-700 transition hover:bg-gray-50"
              >
                후기 검색
              </Link>
              <a
                href="/data/reviews.json"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-10 items-center justify-center rounded-lg border border-gray-200 bg-white px-3 text-sm font-semibold text-gray-700 transition hover:bg-gray-50"
              >
                JSON 열기
              </a>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2 text-center sm:min-w-96 sm:grid-cols-4">
            <div className="rounded-lg border border-[rgba(203,188,174,0.45)] bg-white/80 px-3 py-2">
              <div className="text-lg font-bold">{items.length.toLocaleString()}</div>
              <div className="text-xs text-[var(--brand-ink-soft)]">전체 링크</div>
            </div>
            <div className="rounded-lg border border-[rgba(203,188,174,0.45)] bg-white/80 px-3 py-2">
              <div className="text-lg font-bold">{publicCount.toLocaleString()}</div>
              <div className="text-xs text-[var(--brand-ink-soft)]">공개 표시</div>
            </div>
            <div className="rounded-lg border border-[rgba(203,188,174,0.45)] bg-white/80 px-3 py-2">
              <div className="text-lg font-bold">{reviewsData.kindergartenCount.toLocaleString()}</div>
              <div className="text-xs text-[var(--brand-ink-soft)]">유치원</div>
            </div>
            <div className="rounded-lg border border-[rgba(203,188,174,0.45)] bg-white/80 px-3 py-2">
              <div className="text-lg font-bold">{totalPages.toLocaleString()}</div>
              <div className="text-xs text-[var(--brand-ink-soft)]">목록 페이지</div>
            </div>
          </div>
        </header>

        <p className="text-sm text-gray-700">목록 기준 {reviewsData.version.slice(0, 10)} · 공개 표시는 수집 당시 기준으로, 지금은 로그인이 필요할 수 있어요.</p>
        <PaginationLinks currentPage={pageNumber} totalPages={totalPages} />

        <div className="flex flex-col gap-2 text-sm text-[var(--brand-ink-soft)] sm:flex-row sm:items-center sm:justify-between">
          <span>
            {items.length.toLocaleString()}건 중 {(startIndex + 1).toLocaleString()}-
            {(startIndex + pageItems.length).toLocaleString()}번 표시
          </span>
          <span>{pageNumber}페이지</span>
        </div>

        <section className="overflow-hidden rounded-lg border border-gray-200 bg-white shadow-sm">
          <div className="hidden grid-cols-[60px_minmax(150px,1fr)_minmax(180px,1.5fr)_195px_182px] border-b border-gray-200 bg-gray-50 px-4 py-3 text-xs font-bold text-gray-600 xl:grid">
            <div>번호</div>
            <div>유치원</div>
            <div>후기</div>
            <div>출처</div>
            <div className="text-right">원문 열기</div>
          </div>
          <div className="divide-y divide-gray-100">
            {pageItems.map((item, index) => (
              <ReviewLinkRow
                key={`${item.review.kindergartenId}-${item.review.id}-${item.review.url}`}
                item={item}
                rowNumber={startIndex + index + 1}
              />
            ))}
          </div>
        </section>

        <PaginationLinks currentPage={pageNumber} totalPages={totalPages} />
      </div>
    </main>
  );
}

function ReviewLinkRow({ item, rowNumber }: { item: FlatReviewLinkItem; rowNumber: number }) {
  const { review, kindergarten, platform } = item;
  const note = item.identityNote;
  const evidenceUrl = getEvidenceUrl(review);
  const hasWebUrl = isWebReviewUrl(review.url);
  const regionLabel = kindergarten?.sido_code ? SIDO_LABELS[kindergarten.sido_code] ?? kindergarten.sido_code : '지역 미상';

  return (
    <article className="grid gap-3 px-4 py-4 xl:grid-cols-[60px_minmax(150px,1fr)_minmax(180px,1.5fr)_195px_182px] xl:items-center">
      <div className="flex items-center gap-2 text-xs font-semibold text-gray-600 xl:block">
        <span className="xl:hidden">번호</span>
        <span>{rowNumber.toLocaleString()}</span>
      </div>

      <div className="min-w-0">
        <div className="truncate text-sm font-bold text-gray-950" title={kindergarten?.name ?? review.kindergartenId}>
          {kindergarten ? (
            <Link prefetch={false} className="text-emerald-800 underline underline-offset-2"
              href={'/search/?school=' + encodeURIComponent(kindergarten.kindercode)}
              aria-label={kindergarten.name + ' 상세 정보 보기'}>
              {kindergarten.name}
            </Link>
          ) : '유치원 정보 없음'}
        </div>
        <div className="mt-1 line-clamp-2 text-xs leading-5 text-gray-600">
          {kindergarten?.address ?? review.kindergartenId}
        </div>
      </div>

      <div className="min-w-0">
        {hasWebUrl ? (
          <a
            href={review.url}
            target="_blank"
            rel="noopener noreferrer"
            className="group inline-flex max-w-full items-start gap-2 text-sm font-semibold text-gray-900 hover:text-[var(--brand-leaf-deep)]"
          >
            <span className="line-clamp-2">{review.title}</span>
            <ExternalLink className="mt-0.5 h-4 w-4 flex-shrink-0 text-gray-300 group-hover:text-emerald-800" />
          </a>
        ) : (
          <div className="line-clamp-2 text-sm font-semibold text-gray-900">{review.title}</div>
        )}
        <div className="mt-1 truncate text-xs text-gray-600" title={review.url}>
          {getReviewDisplayUrl(review.url)}
        </div>
      </div>

      <div className="flex min-w-0 flex-wrap items-center gap-2 xl:block">
        <span className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-bold ${PLATFORM_CLASSES[platform]}`}>
          {REVIEW_PLATFORM_LABELS[platform]}
        </span>
        <div className="mt-0 truncate text-xs text-gray-600 md:mt-2" title={review.sourceName}>
          {review.sourceName || regionLabel}
        </div>
        <div className="text-xs font-medium text-gray-700">{getReviewAccessLabel(review)} · {reviewEvidenceLabel(review)}</div>
        <div className="text-xs text-gray-600">{reviewDateLabel(review)}</div>
        {note && <p className="mt-1 text-xs font-semibold text-amber-900">{note}</p>}
      </div>

      <div className="flex flex-wrap justify-start gap-2 md:justify-end">
        {hasWebUrl ? (
          <a
            href={review.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 text-sm font-semibold text-gray-700 transition hover:border-[var(--brand-leaf)] hover:bg-[rgba(78,169,109,0.06)] hover:text-[var(--brand-leaf-deep)]"
            title={review.url}
          >
            원문
            <ExternalLink className="h-4 w-4" />
          </a>
        ) : (
          <span className="inline-flex h-9 items-center justify-center rounded-lg border border-amber-200 bg-amber-50 px-3 text-sm font-semibold text-amber-700">
            URL 확인 필요
          </span>
        )}
        {evidenceUrl && (
          <a
            href={evidenceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-gray-200 bg-gray-50 px-3 text-sm font-semibold text-gray-700 transition hover:border-[var(--brand-leaf)] hover:bg-[rgba(78,169,109,0.06)] hover:text-[var(--brand-leaf-deep)]"
            title={evidenceUrl}
          >
            근거
            <LinkIcon className="h-4 w-4" />
          </a>
        )}
      </div>
    </article>
  );
}
