import { collectionKeys } from '@/lib/local-collections';
import { useCompareStore } from './compareStore';
import { useFavoriteStore } from './favoriteStore';
import { useConsultationStore } from './consultationStore';

// Read the latest value instead of replaying an event payload. Several updates
// can arrive together after a tab has slept, including explicit deletions.
export function connectCollectionTabs() {
  function refresh(key: string | null) {
    if (key === null || key === collectionKeys.compare) void useCompareStore.persist.rehydrate();
    if (key === null || key === collectionKeys.favorites) void useFavoriteStore.persist.rehydrate();
    if (key === null || key === collectionKeys.questions) void useConsultationStore.persist.rehydrate();
  }
  function changed(event: StorageEvent) {
    try {
      if (event.storageArea && event.storageArea !== window.localStorage) return;
    } catch { return; }
    refresh(event.key);
  }
  function restored(event: PageTransitionEvent) {
    if (event.persisted) refresh(null);
  }
  window.addEventListener('storage', changed);
  window.addEventListener('pageshow', restored);
  return () => {
    window.removeEventListener('storage', changed);
    window.removeEventListener('pageshow', restored);
  };
}
