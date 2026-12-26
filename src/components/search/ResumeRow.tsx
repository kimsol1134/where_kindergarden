'use client';

import Link from 'next/link';
import { useState, useSyncExternalStore } from 'react';
import { useCompareStore, useFavoriteStore, useUIStore } from '@/stores';
import { useConsultationStore } from '@/stores/consultationStore';
import { Checklist } from './Consultation';

const subscribe = () => () => {};

export function ResumeRow() {
  const [open, setOpen] = useState(false);
  const ready = useSyncExternalStore(subscribe, () => true, () => false);
  const compared = useCompareStore(s => s.items.length);
  const favorites = useFavoriteStore(s => s.items.length);
  const showFavorites = useUIStore(s => s.setFavoritesPanelOpen);
  const { items, hideResume, setHideResume } = useConsultationStore();
  const pending = items.filter(row => !row.done).length;
  if (!open && (!ready || hideResume || (!compared && !favorites && !pending))) return null;
  return (
    <nav aria-label="이어보기" className="flex min-h-[44px] shrink-0 items-center gap-3 overflow-x-auto whitespace-nowrap border-t border-emerald-50 bg-emerald-50/60 px-4 text-xs font-semibold text-emerald-900">
      {(open || pending > 0) && <button className="min-h-[44px]" onClick={() => setOpen(true)}>미확인 질문 {pending}</button>}
      {open && <Checklist onClose={() => setOpen(false)} />}
      {compared > 0 && <Link href="/compare/" className="inline-flex min-h-[44px] items-center">비교 {compared}곳</Link>}
      {favorites > 0 && <button onClick={() => showFavorites(true)} className="min-h-[44px]">찜 {favorites}곳</button>}
      <button onClick={() => setHideResume(true)} className="ml-auto min-h-[44px] text-slate-700 underline">이어보기 숨기기</button>
    </nav>
  );
}
