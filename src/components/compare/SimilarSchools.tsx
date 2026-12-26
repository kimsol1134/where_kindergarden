'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { useCompareStore, useKindergartenStore, useSearchStore } from '@/stores';
import { similarSchools } from '@/lib/search/comparison';
import { transformToKindergarten } from '@/lib/transforms';
import type { Kindergarten } from '@/types';

export function SimilarSchools({ first }: { first: Kindergarten }) {
  const rows = useKindergartenStore(state => state.allData);
  const location = useSearchStore(state => state.location);
  const requestAdd = useCompareStore(state => state.requestAdd);
  const suggestions = useMemo(() => similarSchools(first, rows), [first, rows]);
  return (
    <section aria-labelledby="suggestions-title" className="mx-[10px] mt-4 space-y-3 rounded-2xl border border-emerald-100 bg-white p-[14px] sm:mx-4 sm:p-5">
      <h2 id="suggestions-title" className="text-lg font-bold">둘째 원 찾기</h2>
      <p className="text-sm leading-relaxed text-slate-700">
        {first.name}에서 5km 이내인 원 중 공시 종료 시각이 30분 이내로 비슷한 곳을 먼저 보여드려요.
      </p>
      {suggestions.length === 0 && <p className="text-sm">이 거리에서 다른 원을 찾지 못했어요. 다른 동네도 확인해 보세요.</p>}
      <ul className="divide-y divide-slate-100">
        {suggestions.map(({ row, reason }) => (
          <li key={row.kindercode} className="flex flex-wrap items-center justify-between gap-[10px] py-3">
            <div className="min-w-0 flex-[1_1_12em]">
              <strong>{row.name}</strong>
              <p className="mt-1 text-xs text-slate-700">{row.address}</p>
              <p className="mt-1 text-sm font-medium text-emerald-800">{reason}</p>
            </div>
            <button onClick={() => requestAdd(transformToKindergarten(row, location ?? undefined))}
              aria-label={row.name + ' 비교에 담기'} className="min-h-[44px] shrink-0 rounded-xl bg-emerald-800 px-[14px] text-sm font-bold text-white">담기</button>
          </li>
        ))}
      </ul>
      <Link href="/search" className="inline-flex min-h-11 items-center font-bold text-emerald-800 underline">직접 찾아보기</Link>
    </section>
  );
}
