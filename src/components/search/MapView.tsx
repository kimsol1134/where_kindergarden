'use client';

import { useRef, useEffect, useCallback, useMemo } from 'react';
import Crosshair from 'lucide-react/dist/esm/icons/crosshair';
import Plus from 'lucide-react/dist/esm/icons/plus';
import Minus from 'lucide-react/dist/esm/icons/minus';
import RotateCw from 'lucide-react/dist/esm/icons/rotate-cw';
import List from 'lucide-react/dist/esm/icons/list';
import Loader2 from 'lucide-react/dist/esm/icons/loader-2';
import MapPin from 'lucide-react/dist/esm/icons/map-pin';
import { useSearchStore, useCompareStore } from '@/stores';
import { visibleSchools } from '@/lib/search/schools';
import { useKakaoMap } from '@/hooks';
import type { Kindergarten } from '@/types';

/** 모바일 뷰 모드 타입 */
type MobileViewMode = 'list' | 'map';

interface MapViewProps {
  mobileView: MobileViewMode;
  onLocate: () => Promise<boolean>;
  locating: boolean;
  onToggleMobileView: () => void;
}

export function MapView({ mobileView, onToggleMobileView, onLocate, locating: isGeoLoading }: MapViewProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null);

  const {
    location,
    results: nearby,
    filters,
    keyword,
    sortBy,
    setDetailId,
    beginLocationIntent,
    setKeyword,
    isLoading,
    selectedId,
    setSelectedId,
    setLocation,
  } = useSearchStore();

  const { items: compareItems } = useCompareStore();

  // 비교함 아이템 ID 추출 (순서 보존)
  const compareItemIds = useMemo(
    () => compareItems.map((item) => item.kindercode),
    [compareItems]
  );

  const results = useMemo(() => visibleSchools(nearby, filters, keyword, sortBy), [nearby, filters, sortBy, keyword]);
  const selected = results.find(item => item.kindercode === selectedId);

  // 마커 클릭 핸들러
  const handleMarkerClick = useCallback(
    (kindergarten: Kindergarten) => {
      setSelectedId(kindergarten.kindercode);
    },
    [setSelectedId]
  );

  const {
    isLoaded,
    isError,
    errorMessage,
    getLevel,
    getMap,
    setLevel,
    updateMarkers,
    selectMarker,
    updateCompareItems,
    showCurrentLocation,
  } = useKakaoMap(mapContainerRef, {
    center: location ?? { lat: 37.5665, lng: 126.978 },
    level: 5,
    onMarkerClick: handleMarkerClick,
  });

  // 결과가 변경되면 마커 업데이트 (사용자 위치 포함)
  useEffect(() => {
    if (isLoaded) {
      updateMarkers(results, location ?? undefined);
    }
  }, [isLoaded, results, location, updateMarkers]);

  // 선택된 마커 하이라이트
  useEffect(() => {
    if (isLoaded) {
      selectMarker(selectedId);
    }
  }, [isLoaded, selectedId, selectMarker]);

  // 현재 위치 표시
  useEffect(() => {
    if (isLoaded && location) {
      showCurrentLocation(location);
    }
  }, [isLoaded, location, showCurrentLocation]);

  // 비교함 상태가 변경되면 마커 업데이트
  useEffect(() => {
    if (isLoaded) {
      updateCompareItems(compareItemIds);
    }
  }, [isLoaded, compareItemIds, updateCompareItems]);

  // 지도 에러 시 모바일에서 목록 뷰로 자동 전환
  useEffect(() => {
    if (isError && mobileView === 'map') {
      onToggleMobileView();
    }
  }, [isError, mobileView, onToggleMobileView]);

  useEffect(() => {
    const map = getMap();
    if (!isLoaded || !map) return;
    const onDrag = () => { beginLocationIntent(); setSelectedId(null); };
    window.kakao.maps.event.addListener(map, 'dragstart', onDrag);
    return () => window.kakao.maps.event.removeListener(map, 'dragstart', onDrag);
  }, [isLoaded, getMap, beginLocationIntent, setSelectedId]);

  // 확대
  const handleZoomIn = useCallback(() => {
    const currentLevel = getLevel();
    setLevel(Math.max(1, currentLevel - 1));
  }, [getLevel, setLevel]);

  // 축소
  const handleZoomOut = useCallback(() => {
    const currentLevel = getLevel();
    setLevel(Math.min(14, currentLevel + 1));
  }, [getLevel, setLevel]);

  // 이 지역 재검색
  const handleResearch = useCallback(() => {
    const center = getMap()?.getCenter();
    if (!center) return;
    setLocation({ lat: center.getLat(), lng: center.getLng() }, '지도에서 선택한 곳');
    if (keyword) setKeyword(keyword);
  }, [getMap, setLocation, keyword, setKeyword]);

  return (
    <div className="flex-1 bg-[var(--brand-mist-strong)] relative h-full w-full">
      {/* 지도 컨테이너 */}
      <div ref={mapContainerRef} className="absolute inset-0">
        {/* 로딩 상태 */}
        {!isLoaded && !isError && (
          <div className="absolute inset-0 flex items-center justify-center bg-[rgba(203,188,174,0.18)]">
            <div className="flex flex-col items-center text-[var(--brand-ink-soft)]">
              <Loader2 className="w-8 h-8 animate-spin mb-2" />
              <span className="text-sm">지도를 불러오는 중...</span>
            </div>
          </div>
        )}

        {/* 에러 상태 */}
        {isError && (
          <div className="absolute inset-0 flex items-center justify-center bg-[var(--brand-mist-strong)]/80">
            <div className="bg-white rounded-xl shadow-[0_12px_28px_rgba(129,136,97,0.08)] p-5 mx-4 max-w-xs text-center">
              <MapPin className="w-8 h-8 text-[var(--brand-ink-soft)]/60 mx-auto mb-2" />
              <p className="text-sm font-medium text-[var(--brand-ink)] mb-1">지도를 불러올 수 없습니다</p>
              <p className="text-xs text-[var(--brand-ink-soft)] mb-3">{errorMessage}</p>
              <button
                onClick={() => window.location.reload()}
                className="px-4 py-2 bg-[var(--brand-leaf)] text-white rounded-xl font-medium text-sm hover:bg-[var(--brand-leaf-deep)] transition-colors min-h-[44px] min-w-[120px]"
              >
                다시 시도
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Map Controls - 44px min touch targets */}
      <div className="absolute top-4 right-4 flex flex-col gap-2 z-10">
        <button
          onClick={onLocate}
          disabled={isGeoLoading}
          className="bg-white min-w-[44px] min-h-[44px] rounded-xl shadow-[0_8px_20px_rgba(129,136,97,0.06)] text-[var(--brand-ink-soft)] hover:text-[var(--brand-leaf)] hover:bg-[var(--brand-mist)] disabled:opacity-50 flex items-center justify-center"
          aria-label="현재 위치로 이동"
        >
          {isGeoLoading ? (
            <Loader2 className="w-5 h-5 animate-spin" />
          ) : (
            <Crosshair className="w-5 h-5" />
          )}
        </button>
        <button
          onClick={handleZoomIn}
          className="bg-white min-w-[44px] min-h-[44px] rounded-xl shadow-[0_8px_20px_rgba(129,136,97,0.06)] text-[var(--brand-ink-soft)] hover:text-[var(--brand-leaf)] hover:bg-[var(--brand-mist)] flex items-center justify-center"
          aria-label="확대"
        >
          <Plus className="w-5 h-5" />
        </button>
        <button
          onClick={handleZoomOut}
          className="bg-white min-w-[44px] min-h-[44px] rounded-xl shadow-[0_8px_20px_rgba(129,136,97,0.06)] text-[var(--brand-ink-soft)] hover:text-[var(--brand-leaf)] hover:bg-[var(--brand-mist)] flex items-center justify-center"
          aria-label="축소"
        >
          <Minus className="w-5 h-5" />
        </button>
      </div>

      {/* Re-search Button */}
      <div className="absolute top-4 left-1/2 -translate-x-1/2 z-10">
        <button
          onClick={handleResearch}
          disabled={isLoading || !isLoaded}
          className="bg-white px-4 py-2 rounded-full shadow-[0_8px_20px_rgba(129,136,97,0.06)] text-[var(--brand-leaf)] text-sm font-bold flex items-center gap-2 hover:bg-[var(--brand-mist)] transition-transform hover:scale-105 disabled:opacity-50 disabled:hover:scale-100"
        >
          {isLoading ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <RotateCw className="w-4 h-4" />
          )}
          이 지역 검색
        </button>
      </div>

      {/* 모바일 목록 탭 - 좌측 중앙 플로팅 탭 */}
      {mobileView === 'map' && (
        <button
          onClick={onToggleMobileView}
          className="md:hidden fixed left-0 top-1/2 -translate-y-1/2 bg-white/95 backdrop-blur-sm text-[var(--brand-ink)] pr-3 pl-2 py-2.5 rounded-r-full shadow-[0_2px_12px_rgba(129,136,97,0.08)] border border-l-0 border-[rgba(203,188,174,0.18)] flex items-center gap-1 font-medium text-xs z-50 active:scale-95 transition-transform"
        >
          <span className="text-xs text-[var(--brand-ink-soft)]">목록</span>
          <List className="w-4 h-4 text-[var(--brand-leaf)]" />
        </button>
      )}

      {selected && isLoaded && (
        <div className="absolute inset-x-4 bottom-4 z-20 mx-auto flex max-w-md items-center gap-2 rounded-2xl bg-white p-4 shadow-lg">
          <button className="min-h-11 min-w-0 flex-1 text-left" onClick={() => setDetailId(selected.kindercode, 'map')}>
            <strong className="block text-emerald-900">{selected.name} 상세 보기</strong>
            <span className="text-sm">{selected.distance.toFixed(1)}km · {selected.operationHours || '시간 확인 필요'}</span>
          </button>
          <button className="min-h-11 min-w-11" aria-label="선택한 원 닫기" onClick={() => setSelectedId(null)}>닫기</button>
        </div>
      )}
      {/* 결과 개수 표시 */}
      {isLoaded && !selected && results.length > 0 && (
        <div className="absolute bottom-4 left-4 bg-white px-3 py-1.5 rounded-full shadow-[0_8px_20px_rgba(129,136,97,0.06)] text-xs text-[var(--brand-ink-soft)] z-10 hidden md:block">
          {results.length}개 기관 표시 중
        </div>
      )}
    </div>
  );
}
