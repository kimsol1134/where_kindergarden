'use client';

import { useEffect, useState, useCallback, useRef, Suspense } from 'react';
import X from 'lucide-react/dist/esm/icons/x';
import { CatalogNotice } from '@/components/common/CatalogNotice';
import { SearchHeader } from '@/components/search/SearchHeader';
import { KindergartenList } from '@/components/search/KindergartenList';
import { MapView } from '@/components/search/MapView';
import { CompareFloatingBar } from '@/components/search/CompareFloatingBar';
import { PanelResizer } from '@/components/search/PanelResizer';
import { LocationPermissionModal } from '@/components/search/LocationPermissionModal';
import { useSearchStore, useCompareStore, useUIStore, useKindergartenStore } from '@/stores';
import { useGeolocation } from '@/hooks/useGeolocation';
import { useURLSync } from '@/hooks/useURLSync';
import {
  LOCATION_PERMISSION_KEY,
  PANEL_MIN_WIDTH,
  PANEL_MAX_WIDTH,
  PANEL_DEFAULT_WIDTH,
  TOAST_FADE_DELAY,
  TOAST_DISMISS_DELAY,
  TOAST_MANUAL_DISMISS_DELAY,
} from '@/lib/constants';

type MobileViewMode = 'list' | 'map';

function SearchPageContent() {
  const { location, filters: { radius }, setLocation, search, error, beginLocationIntent } = useSearchStore();
  const { items } = useCompareStore();
  const { getSearchMode } = useURLSync();

  // 위치 권한 사전 설명 모달
  const [isPermissionModalOpen, setIsPermissionModalOpen] = useState(false);
  const permissionResolveRef = useRef<((value: boolean) => void) | null>(null);

  const handleBeforeLocationRequest = useCallback(async (): Promise<boolean> => {
    try {
      if (localStorage.getItem(LOCATION_PERMISSION_KEY)) return true;
    } catch { /* Ask on each use if storage is unavailable. */ }

    return new Promise<boolean>((resolve) => {
      permissionResolveRef.current = resolve;
      setIsPermissionModalOpen(true);
    });
  }, []);

  const resolvePermission = useCallback((allowed: boolean) => {
    if (allowed) {
      try { localStorage.setItem(LOCATION_PERMISSION_KEY, 'true'); } catch { /* Session only. */ }
    }
    setIsPermissionModalOpen(false);
    permissionResolveRef.current?.(allowed);
    permissionResolveRef.current = null;
  }, []);

  const { getCurrentPosition, isLoading: isGeoLoading } = useGeolocation({
    onBeforeRequest: handleBeforeLocationRequest,
  });
  const { loadData: loadKindergartenData } = useKindergartenStore();

  const [mobileView, setMobileView] = useState<MobileViewMode>('list');
  const [panelWidth, setPanelWidth] = useState(PANEL_DEFAULT_WIDTH);

  const toggleMobileView = useCallback(() => {
    setMobileView((prev) => (prev === 'list' ? 'map' : 'list'));
  }, []);

  // Toast
  const toast = useUIStore((state) => state.toast);
  const showToast = useUIStore((state) => state.showToast);
  const dismissToast = useUIStore((state) => state.dismissToast);
  const [fadingToast, setFadingToast] = useState<typeof toast>(null);
  const manualDismissTimer = useRef<ReturnType<typeof setTimeout>>(null);

  useEffect(() => {
    loadKindergartenData();
  }, [loadKindergartenData]);

  useEffect(() => {
    if (error) {
      showToast(error, 'error');
    }
  }, [error, showToast]);

  useEffect(() => {
    if (!toast) return;

    if (manualDismissTimer.current) {
      clearTimeout(manualDismissTimer.current);
      manualDismissTimer.current = null;
    }

    const fadeTimer = setTimeout(() => setFadingToast(toast), TOAST_FADE_DELAY);
    const hideTimer = setTimeout(() => dismissToast(), TOAST_DISMISS_DELAY);
    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(hideTimer);
    };
  }, [toast, dismissToast]);

  const handleDismissToast = useCallback(() => {
    setFadingToast(toast);
    manualDismissTimer.current = setTimeout(() => dismissToast(), TOAST_MANUAL_DISMISS_DELAY);
  }, [dismissToast, toast]);

  const didRequestLocation = useRef(false);
  const requestLocation = useCallback(async () => {
    const intent = beginLocationIntent();
    try {
      const coords = await getCurrentPosition();
      if (intent !== useSearchStore.getState().locationIntent) return false;
      setLocation(coords, '현재 위치');
      return true;
    } catch {
      if (intent === useSearchStore.getState().locationIntent) {
        showToast('검색 지역을 유지했어요. 다른 동네 찾기에서 직접 고를 수 있어요.', 'error');
      }
      return false;
    }
  }, [getCurrentPosition, setLocation, beginLocationIntent, showToast]);

  useEffect(() => {
    if (didRequestLocation.current || getSearchMode() !== 'location') return;
    didRequestLocation.current = true;
    void requestLocation();
  }, [getSearchMode, requestLocation]);

  useEffect(() => {
    if (location) void search();
  }, [location, radius, search]);

  const toastBgClass = toast?.type === 'success' ? 'bg-emerald-800' : 'bg-red-800';

  return (
    <div className="flex h-dvh flex-col text-[var(--brand-ink)]">
      <SearchHeader onLocate={requestLocation} locating={isGeoLoading} />
      <CatalogNotice />
      <main className="flex-1 flex min-h-[min(35dvh,16rem)] overflow-hidden relative">
        <KindergartenList
          mobileView={mobileView}
          onToggleMobileView={toggleMobileView}
          panelWidth={panelWidth}
        />
        <PanelResizer
          onResize={setPanelWidth}
          minWidth={PANEL_MIN_WIDTH}
          maxWidth={PANEL_MAX_WIDTH}
          initialWidth={panelWidth}
        />
        <MapView
          onLocate={requestLocation}
          locating={isGeoLoading}
          mobileView={mobileView}
          onToggleMobileView={toggleMobileView}
        />
      </main>
      {items.length > 0 && <CompareFloatingBar />}

      <LocationPermissionModal
        isOpen={isPermissionModalOpen}
        onAllow={() => resolvePermission(true)}
        onSelectDistrict={() => {
          beginLocationIntent();
          resolvePermission(false);
          useUIStore.getState().setAreaPickerOpen(true);
        }}
        onDismiss={() => resolvePermission(false)}
      />

      {toast ? (
        <div
          className={`fixed bottom-[calc(var(--total-bottom-offset,0px)+var(--compare-bar-height,0px)+1rem)] left-1/2 -translate-x-1/2 max-w-[94vw] w-max ${toastBgClass} text-white px-[12px] py-[4px] rounded-xl shadow-lg z-[46] flex items-center gap-[6px] text-sm transition-opacity duration-300 ${
            fadingToast === toast ? 'opacity-0' : 'opacity-100'
          }`}
        >
          <span role="status">{toast.message}</span>
          <button
            onClick={handleDismissToast}
            className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center hover:bg-white/20 rounded-full transition-colors"
            aria-label="닫기"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ) : null}
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense fallback={<SearchPageSkeleton />}>
      <SearchPageContent />
    </Suspense>
  );
}

function SearchPageSkeleton() {
  return (
    <div className="flex h-dvh flex-col text-[var(--brand-ink)]">
      <header className="z-30 flex-none px-4 pt-3">
        <div className="brand-shell mx-auto flex h-16 max-w-[1920px] items-center justify-between gap-4 px-4">
          <div className="h-10 w-10 rounded-2xl bg-[rgba(203,188,174,0.22)] animate-pulse" />
          <div className="h-10 max-w-xl flex-1 rounded-full bg-[rgba(255,255,255,0.82)] animate-pulse" />
          <div className="h-8 w-20 rounded-full bg-[rgba(255,255,255,0.82)] animate-pulse" />
        </div>
      </header>
      <CatalogNotice />
      <main className="flex-1 flex min-h-[min(35dvh,16rem)] overflow-hidden relative">
        <aside className="z-20 flex w-full flex-col border-r border-white/70 bg-white/72 md:w-[450px] lg:w-[500px]">
          <div className="border-b border-[rgba(203,188,174,0.18)] px-5 py-4">
            <div className="h-6 w-32 rounded bg-[rgba(203,188,174,0.22)] animate-pulse" />
          </div>
          <div className="flex-1 space-y-4 overflow-y-auto bg-[rgba(246,245,239,0.72)] p-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="brand-card rounded-[1.4rem] p-4">
                <div className="flex gap-4">
                  <div className="h-20 w-20 rounded-[1rem] bg-[rgba(203,188,174,0.22)] animate-pulse" />
                  <div className="flex-1 space-y-2">
                    <div className="h-4 w-24 rounded bg-[rgba(203,188,174,0.22)] animate-pulse" />
                    <div className="h-5 w-32 rounded bg-[rgba(203,188,174,0.22)] animate-pulse" />
                    <div className="h-3 w-40 rounded bg-[rgba(203,188,174,0.22)] animate-pulse" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </aside>
        <div className="flex-1 animate-pulse bg-[linear-gradient(180deg,rgba(255,255,255,0.76),rgba(78,169,109,0.12))]" />
      </main>
    </div>
  );
}
