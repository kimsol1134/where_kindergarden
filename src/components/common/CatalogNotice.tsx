'use client';

import { useKindergartenStore } from '@/stores/kindergartenStore';
import { koreanDay } from '@/lib/vacancy/presentation';
import manifest from '../../../public/data/freshness.json';

export function CatalogNotice() {
  const { usingCache, isLoading, isLoaded, loadData, error } = useKindergartenStore();
  if (!usingCache && !(isLoaded && error)) return null;
  return (
    <div className="flex items-center justify-between gap-2 bg-amber-50 px-4 py-1 text-xs text-amber-950">
      <span role="status">연결을 확인해 주세요. 저장한 기관 자료를 보여드려요 · {koreanDay(new Date(manifest.sources.kindergartens.checkedAt))} 확인</span>
      <button className="min-h-11 shrink-0 font-bold underline" disabled={isLoading}
        onClick={() => void loadData(true)}>{isLoading ? '확인 중' : '다시 확인'}</button>
    </div>
  );
}
