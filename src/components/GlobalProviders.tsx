'use client';

import { useEffect, useSyncExternalStore } from 'react';
import { storageWarning, subscribeToStorage } from '@/lib/local-collections';
import { ReplacementDialog } from '@/components/compare/ReplacementDialog';
import { EmailAuthModal } from '@/components/auth/EmailAuthModal';
import { connectVacancyUpdates } from '@/stores/vacancyStore';
import { connectCollectionTabs } from '@/stores/collectionSync';
import { useAuthStore } from '@/stores/authStore';

export function GlobalProviders({ children }: { children: React.ReactNode }) {
  const unreliable = useSyncExternalStore(subscribeToStorage, storageWarning, () => false);
  const initialize = useAuthStore((state) => state.initialize);

  useEffect(connectCollectionTabs, []);
  useEffect(connectVacancyUpdates, []);

  useEffect(() => {
    try {
      initialize();
    } catch {
      // Supabase not configured - silently ignore
    }
  }, [initialize]);

  return (
    <>
      {unreliable && <p className="fixed inset-x-0 bottom-0 z-[95] bg-amber-100 p-3 text-center text-sm text-amber-950" role="alert">
        브라우저 저장소를 확인해 주세요. 찜·비교·상담의 변경 사항이 다음 방문에 남지 않을 수 있어요.
      </p>}
      <EmailAuthModal />
      <ReplacementDialog />
      {children}
    </>
  );
}
