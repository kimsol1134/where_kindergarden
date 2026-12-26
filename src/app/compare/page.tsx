'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import Search from 'lucide-react/dist/esm/icons/search';
import Loader2 from 'lucide-react/dist/esm/icons/loader-2';
import { useRouter, useSearchParams } from 'next/navigation';
import { CatalogNotice } from '@/components/common/CatalogNotice';
import { CompareHeader } from '@/components/compare/CompareHeader';
import { CompareGrid } from '@/components/compare/CompareGrid';
import { useCompareStore, useKindergartenStore, useSearchStore } from '@/stores';
import type { Kindergarten } from '@/types';
import { parseComparison, sharedComparison } from '@/lib/share/comparisonLink';
import { transformToKindergarten } from '@/lib/transforms';

/** Shared page wrapper with header and centered content area */
function ComparePageShell({ children, items = [], readOnly = false, canShare = true }: {
  children: React.ReactNode;
  items?: Kindergarten[];
  readOnly?: boolean;
  canShare?: boolean;
}) {
  return (
    <div className="min-h-screen safe-area-top text-[var(--brand-ink)]">
      <CompareHeader items={items} readOnly={readOnly} canShare={canShare} />
      <CatalogNotice />
      {children}
    </div>
  );
}

/** Centered content area used for loading, error, and empty states */
function CenteredMessage({ children }: { children: React.ReactNode }) {
  return (
    <main className="max-w-5xl mx-auto px-4 py-16 flex flex-col items-center justify-center">
      {children}
    </main>
  );
}

function CompareLoading() {
  return (
    <ComparePageShell>
      <CenteredMessage>
        <Loader2 className="mb-4 h-8 w-8 animate-spin text-[var(--brand-leaf)]" />
        <p className="text-sm text-[var(--brand-ink-soft)]">비교 정보를 불러오는 중...</p>
      </CenteredMessage>
    </ComparePageShell>
  );
}

export default function ComparePage() {
  return (
    <Suspense fallback={<CompareLoading />}>
      <CompareContent />
    </Suspense>
  );
}

function CompareContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isShared = searchParams.has('ids');
  const ids = parseComparison(searchParams.getAll('ids'));
  const { items: saved, setItems, removeItem } = useCompareStore();
  const { isLoaded, error, loadData, getByKindercode } = useKindergartenStore();
  const { location } = useSearchStore();
  const [loadTimedOut, setLoadTimedOut] = useState(false);

  useEffect(() => { void loadData(); }, [loadData]);

  useEffect(() => {
    if (!isShared || isLoaded) return;
    const timer = setTimeout(() => setLoadTimedOut(true), 10000);
    return () => clearTimeout(timer);
  }, [isShared, isLoaded]);

  if (isShared && !ids) {
    return (
      <ComparePageShell readOnly>
        <CenteredMessage>
          <h1 className="text-lg font-bold">비교 링크를 확인해 주세요</h1>
          <p className="mt-2">서로 다른 기관을 최대 3곳까지 볼 수 있어요.</p>
          <Link href="/compare" className="mt-5 underline">내 비교 목록으로</Link>
        </CenteredMessage>
      </ComparePageShell>
    );
  }

  if (isShared && !isLoaded) {
    if (!loadTimedOut && !error) return <CompareLoading />;
    return (
      <ComparePageShell readOnly>
        <CenteredMessage>
          <p role="alert">받은 기관 정보를 불러오지 못했어요. 연결을 확인해 주세요.</p>
          <button onClick={() => window.location.reload()} className="mt-4 rounded-full bg-emerald-800 px-5 py-3 text-white">
            다시 불러오기
          </button>
        </CenteredMessage>
      </ComparePageShell>
    );
  }

  const items = ids ? sharedComparison(ids, getByKindercode) : saved.flatMap(item => {
    if (!isLoaded) return [item];
    const current = getByKindercode(item.kindercode);
    return current ? [transformToKindergarten(current, location ?? undefined)] : [];
  });
  const missing = ids ? ids.length - items.length : saved.length - items.length;
  const importSelection = () => {
    if (!ids || missing || !items.length) return;
    if (saved.length && !window.confirm('기존 비교 목록을 받은 목록으로 바꿀까요?')) return;
    setItems(items);
    router.replace('/compare');
  };

  if (isShared || missing) {
    return (
      <ComparePageShell items={items} readOnly={isShared} canShare={!missing}>
        <main className="mx-auto max-w-5xl pb-24">
          <section className="mx-4 mt-4 rounded-2xl border border-emerald-100 bg-white p-5">
            <h1 className="text-xl font-bold">{isShared ? '공유받은 비교표' : '내 비교 목록'}</h1>
            {isShared && (
              <p className="mt-2 text-sm leading-relaxed text-slate-700">
                받은 순서대로 현재 공시 정보를 보여드려요. 위치와 메모는 공유되지 않으며 내 목록은 그대로예요.
              </p>
            )}
            {missing > 0 && (
              <p role="alert" className="mt-2 text-sm text-amber-900">
                현재 공시 목록에서 {missing}곳을 확인할 수 없어요. 확인한 원만 표시합니다.
              </p>
            )}
            {isShared ? (
              <div className="mt-4 flex flex-wrap items-center gap-4">
                {!missing && <button onClick={importSelection} className="rounded-xl bg-emerald-800 px-4 py-3 text-sm font-bold text-white">내 비교 목록으로 가져오기</button>}
                <Link className="py-3 text-sm underline" href="/compare">내 목록으로 돌아가기</Link>
              </div>
            ) : saved.filter(item => !getByKindercode(item.kindercode)).map(item => (
              <button key={item.kindercode} className="block py-3 text-sm underline" onClick={() => removeItem(item.kindercode)}>
                {item.name} 목록에서 빼기
              </button>
            ))}
          </section>
          {items.length > 0 && <CompareGrid items={items} readOnly={isShared} />}
        </main>
      </ComparePageShell>
    );
  }

  if (!items.length) {
    return (
      <ComparePageShell>
        <CenteredMessage>
          <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-[rgba(203,188,174,0.2)]">
            <Search className="h-8 w-8 text-[var(--brand-ink-soft)]" />
          </div>
          <h2 className="mb-2 text-lg font-bold text-[var(--brand-ink)]">비교할 유치원이 없어요</h2>
          <p className="mb-6 text-center text-sm text-[var(--brand-ink-soft)]">
            검색 결과에서 비교할 유치원을 선택해주세요
          </p>
          <Link
            href="/search"
            className="rounded-full bg-[var(--brand-leaf)] px-6 py-3 text-sm font-bold text-white shadow-[0_18px_36px_rgba(78,169,109,0.24)] transition-colors hover:bg-[var(--brand-leaf-deep)]"
          >
            유치원 검색하기
          </Link>
        </CenteredMessage>
      </ComparePageShell>
    );
  }

  return (
    <ComparePageShell items={items} canShare={isLoaded}>
      <main className="max-w-5xl mx-auto pb-24">
        {items.length === 1 && (
          <div className="mx-4 mt-4 flex items-center justify-between gap-3 rounded-xl bg-amber-50 border border-amber-200 px-4 py-3">
            <p className="text-sm text-amber-700">비교할 유치원을 더 추가해보세요</p>
            <Link
              href="/search"
              className="flex-shrink-0 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-white hover:bg-amber-600 transition-colors"
            >
              검색으로
            </Link>
          </div>
        )}
        <CompareGrid items={items} />
      </main>
    </ComparePageShell>
  );
}
