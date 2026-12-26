'use client';

/* eslint-disable react-hooks/incompatible-library -- TanStack Virtual은 React Compiler와 호환되지 않음 */
import { busLabel } from '@/lib/bus-disclosure';
import { useCallback, useMemo, useRef, useEffect } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import Heart from 'lucide-react/dist/esm/icons/heart';
import ChevronDown from 'lucide-react/dist/esm/icons/chevron-down';
import Loader2 from 'lucide-react/dist/esm/icons/loader-2';
import SearchX from 'lucide-react/dist/esm/icons/search-x';
import MapPin from 'lucide-react/dist/esm/icons/map-pin';
import {
  useSearchStore,
  useKindergartenStore,
  useCompareStore,
  useFavoriteStore,
  useReviewStore,
  useVacancyStore,
  useUIStore,
} from '@/stores';
import { KindergartenDetailPanel } from './KindergartenDetailPanel';
import { closingTime, fitNote, parseHours } from '@/lib/search/hours';
import { previewRelaxations, suggestSchools, visibleSchools } from '@/lib/search/schools';
import { TYPE_STYLES } from '@/lib/constants';
import type { Kindergarten } from '@/types';
import type { SortOption } from '@/stores/searchStore';

/** 정렬 옵션 라벨 */
const SORT_LABELS: Record<SortOption, string> = {
  distance: '거리순',
  capacity: '정원순',
  areaPerChild: '면적순',
};

/** 모바일 뷰 모드 타입 */
type MobileViewMode = 'list' | 'map';

interface KindergartenListProps {
  mobileView: MobileViewMode;
  onToggleMobileView: () => void;
  /** 데스크탑에서 패널 너비 (px) */
  panelWidth?: number;
}

export function KindergartenList({ mobileView, onToggleMobileView, panelWidth }: KindergartenListProps) {
  const {
    keyword,
    location,
    setLocation,
    setKeyword,
    filters,
    undoFilters,
    applyRelaxation,
    undoRelaxation,
    isLoading,
    error,
    selectedId,
    sortBy,
    totalCount,
    results: storeResults,
    setDetailId,
    getDetailKindergarten,
    setSortBy,
    setRadius,
    search,
  } = useSearchStore();

  const {
    requestAdd,
    removeItem,
    isInCompare,
    canAdd,
  } = useCompareStore();

  const {
    isFavorite,
    toggleItem: toggleFavorite,
  } = useFavoriteStore();

  const loadReviewCounts = useReviewStore(state => state.loadCounts);
  const counts = useReviewStore(state => state.index?.counts);
  const archive = useReviewStore(state => state.data);
  const {
    loadData: loadVacancyData,
    getCountByKindergartenId: getVacancyCountByKindergartenId,
  } = useVacancyStore();

  const showToast = useUIStore((state) => state.showToast);
  const compareBarHeight = useUIStore((state) => state.compareBarHeight);
  const compareItemCount = useCompareStore((state) => state.items.length);

  // Memoize filtered and sorted results to avoid recalculation on every render
  // storeResults를 의존성에 추가하여 검색 결과 변경 시 재계산
  const results = useMemo(() => visibleSchools(storeResults, filters, keyword, sortBy), [storeResults, filters, keyword, sortBy]);
  const allData = useKindergartenStore(s => s.allData);
  const relaxations = useMemo(() => previewRelaxations(storeResults, filters, keyword), [storeResults, filters, keyword]);
  const outside = useMemo(() => results.length === 0 && keyword && location
    ? suggestSchools(allData, keyword, location, filters.radius, 20).filter(row => row.outsideRadius).slice(0, 3)
    : [], [results.length, keyword, allData, location, filters.radius]);
  const detailKindergarten = getDetailKindergarten();

  // Scroll container ref for virtualization
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  // Scroll position preservation for list/map toggle
  const scrollPositionRef = useRef<number>(0);
  const hasScrolledRef = useRef(false);

  // Results need counts only. Detail loads a small, anonymous group of schools.
  useEffect(() => {
    if (results.length > 0) {
      void loadReviewCounts();
      loadVacancyData();
    }
  }, [results.length, loadReviewCounts, loadVacancyData]);

  // Save scroll position when switching to map view
  useEffect(() => {
    if (mobileView === 'map' && scrollContainerRef.current) {
      scrollPositionRef.current = scrollContainerRef.current.scrollTop;
      hasScrolledRef.current = true;
    }
  }, [mobileView]);

  // Restore scroll position when returning to list view
  useEffect(() => {
    if (mobileView === 'list' && scrollContainerRef.current && hasScrolledRef.current) {
      // Use requestAnimationFrame to ensure DOM is ready
      requestAnimationFrame(() => {
        if (scrollContainerRef.current) {
          scrollContainerRef.current.scrollTop = scrollPositionRef.current;
        }
      });
    }
  }, [mobileView]);

  // Virtual list configuration
  const rowVirtualizer = useVirtualizer({
    count: results.length,
    getScrollElement: () => scrollContainerRef.current,
    estimateSize: () => 255,
    getItemKey: index => results[index]?.kindercode ?? index,
    overscan: 5, // Render 5 extra items above/below viewport
    scrollPaddingEnd: compareBarHeight,
  });

  useEffect(() => {
    if (!selectedId) return;
    const index = results.findIndex(item => item.kindercode === selectedId);
    if (index >= 0) rowVirtualizer.scrollToIndex(index, { align: 'auto' });
  }, [selectedId, results, rowVirtualizer]);

  // 정렬 변경 핸들러
  const handleSortChange = useCallback(
    (e: React.ChangeEvent<HTMLSelectElement>) => {
      setSortBy(e.target.value as SortOption);
    },
    [setSortBy]
  );

  // 반경 확대 핸들러
  const handleExpandRadius = useCallback(
    (newRadius: 2 | 5) => {
      setRadius(newRadius);
    },
    [setRadius]
  );

  // 비교함 토글 핸들러
  const handleCompareToggle = useCallback(
    (kindergarten: Kindergarten) => {
      if (isInCompare(kindergarten.kindercode)) {
        removeItem(kindergarten.kindercode);
        showToast('비교 목록에서 뺐어요', 'success');
      } else if (requestAdd(kindergarten) === 'added') {
        showToast(`비교에 담았어요 (${compareItemCount + 1}/3)`, 'success');
      }
    },
    [isInCompare, removeItem, requestAdd, showToast, compareItemCount]
  );

  // 상세 패널 닫기 핸들러
  const handleCloseDetail = useCallback(() => {
    setDetailId(null);
  }, [setDetailId]);

  // 모바일에서 지도 뷰일 때는 리스트 숨김
  const isHiddenOnMobile = mobileView === 'map';

  return (
    <aside
      className={`max-md:!w-full bg-white flex flex-col border-r border-[rgba(203,188,174,0.18)] z-20 absolute md:relative h-full transition-transform duration-300 transform md:translate-x-0 flex-shrink-0 ${
        isHiddenOnMobile ? '-translate-x-full md:translate-x-0' : 'translate-x-0'
      }`}
      style={{ width: panelWidth ?? 450 }}
      id="listPanel"
    >
      {/* List Header */}
      <div className="school-list-header flex shrink-0 items-center justify-between gap-[6px] border-b border-slate-100 bg-white px-[10px] py-[6px] md:px-5 md:py-4">
        <div className="school-result-count min-w-0">
          <h1 className="truncate text-base font-bold md:text-lg text-[var(--brand-ink)]">
            주변 유치원 <span className="text-[var(--brand-leaf)]">{results.length}</span>곳
          </h1>
          <p className="truncate text-xs text-[var(--brand-ink-soft)] mt-1">
            {keyword ? '‘' + keyword + '’ 검색' : '거리 기준은 직선거리예요'}
            {/* 필터로 인해 결과가 줄어든 경우 안내 표시 */}
            {totalCount > results.length && (
              <span className="ml-2 text-amber-800">
                (전체 {totalCount}곳 중 조건 적용)
              </span>
            )}
          </p>
        </div>
        <div className="relative shrink-0">
          <select
            value={sortBy}
            onChange={handleSortChange}
            aria-label="정렬 기준"
            className="min-h-[44px] max-w-full appearance-none bg-[var(--brand-mist)] border border-[rgba(203,188,174,0.18)] rounded-xl pl-[9px] pr-[24px] py-[4px] text-xs text-[var(--brand-ink)] cursor-pointer hover:border-[rgba(203,188,174,0.24)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-leaf)] focus:border-[var(--brand-leaf)]"
          >
            {(Object.entries(SORT_LABELS) as [SortOption, string][]).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <ChevronDown className="absolute right-[8px] top-1/2 -translate-y-1/2 size-[12px] text-[var(--brand-ink-soft)] pointer-events-none" />
        </div>
        {mobileView === 'list' && (
          <button onClick={onToggleMobileView}
            className="flex min-h-[44px] shrink-0 items-center gap-[4px] rounded-xl bg-emerald-50 px-[10px] text-xs font-bold text-emerald-800 md:hidden">
            <MapPin className="size-[16px]" /> 지도
          </button>
        )}
      </div>

      {relaxations.length > 0 || undoFilters?.after === filters || keyword ? (
        <div className="flex shrink-0 gap-2 overflow-x-auto border-b border-slate-100 px-4 py-1 text-xs">
          {undoFilters?.after === filters && (
            <button onClick={undoRelaxation} className="min-h-11 shrink-0 font-bold text-emerald-800">조건 되돌리기</button>
          )}
          {relaxations.map(choice => (
            <button key={choice.key} className="min-h-11 shrink-0 rounded-xl bg-slate-50 px-3 text-slate-800"
              onClick={() => applyRelaxation(choice.updated)}>{choice.label} 해제 시 {choice.count}곳</button>
          ))}
          {keyword && <button className="min-h-11 shrink-0 px-2 underline" onClick={() => setKeyword('')}>검색어 조건 해제</button>}
        </div>
      ) : null}

      {/* List Content */}
      <div
        ref={scrollContainerRef}
        className="school-results flex-1 overflow-y-auto p-[12px] md:p-4 bg-[var(--brand-mist)]"
      >
        {/* 로딩 상태 */}
        {isLoading && (
          <div className="flex flex-col items-center justify-center py-12 text-[var(--brand-ink-soft)]">
            <Loader2 className="w-8 h-8 animate-spin mb-3" />
            <p className="text-sm">검색 중...</p>
          </div>
        )}

        {/* 에러 상태 */}
        {!isLoading && error && (
          <div className="flex flex-col items-center justify-center py-12">
            <p role="alert" className="text-red-700 text-sm">{error}</p>
            <button onClick={() => void search()} className="mt-3 min-h-11 rounded-xl bg-white px-4">기관 자료 다시 확인</button>
          </div>
        )}

        {/* 빈 상태 */}
        {!isLoading && !error && results.length === 0 && (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <SearchX className="h-12 w-12 text-[var(--brand-ink-soft)] mb-4" />
            <p className="text-[var(--brand-ink-soft)] mb-4">
              {filters.radius}km 안에 {keyword ? '‘' + keyword + '’ 검색과 ' : ''}현재 조건에 맞는 원이 없어요.
            </p>
            {outside.length > 0 && (
              <div className="mb-4 space-y-2 text-left">
                <h2 className="font-bold">현재 반경 밖 · 선택하면 이 원 주변으로 이동</h2>
                {outside.map(row => (
                  <button key={row.kindercode} className="block w-full rounded-xl bg-white p-3 text-left"
                    onClick={() => {
                      setLocation({ lat: row.lat, lng: row.lng }, row.address);
                      setDetailId(row.kindercode, 'outside_radius');
                    }}>
                    <strong>{row.name} · {row.distance?.toFixed(1)}km</strong>
                    <span className="block text-sm text-slate-600">{row.address}</span>
                  </button>
                ))}
              </div>
            )}

            {filters.radius < 5 && (
              <div className="flex flex-col gap-2">
                {filters.radius < 2 && (
                  <button
                    onClick={() => handleExpandRadius(2)}
                    className="px-4 py-2 text-sm font-medium text-[var(--brand-ink)] bg-white border border-[rgba(203,188,174,0.24)] rounded-xl hover:bg-[var(--brand-mist)] transition-colors"
                  >
                    반경 2km로 검색하기
                  </button>
                )}
                <button
                  onClick={() => handleExpandRadius(5)}
                  className="px-4 py-2 text-sm font-medium text-[var(--brand-ink)] bg-white border border-[rgba(203,188,174,0.24)] rounded-xl hover:bg-[var(--brand-mist)] transition-colors"
                >
                  반경 5km로 검색하기
                </button>
              </div>
            )}

            <p className="text-sm text-[var(--brand-ink-soft)] mt-4">
              다른 주소나 동네로 다시 검색해보세요
            </p>
          </div>
        )}

        {/* 결과 목록 - Virtualized */}
        {!isLoading && results.length > 0 && (
          <div
            style={{
              height: `${rowVirtualizer.getTotalSize()}px`,
              width: '100%',
              position: 'relative',
            }}
          >
            {rowVirtualizer.getVirtualItems().map((virtualItem) => {
              const kindergarten = results[virtualItem.index];
              return (
                <div
                  key={kindergarten.kindercode}
                  data-index={virtualItem.index}
                  ref={rowVirtualizer.measureElement}
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    width: '100%',
                    transform: `translateY(${virtualItem.start}px)`,
                  }}
                  className="pb-4"
                >
                  <KindergartenCard
                    kindergarten={kindergarten}
                    isSelected={selectedId === kindergarten.kindercode}
                    isInCompare={isInCompare(kindergarten.kindercode)}
                    canAddToCompare={canAdd()}
                    isFavorite={isFavorite(kindergarten.kindercode)}
                    reviewCount={archive?.reviews[kindergarten.kindercode]?.length ?? counts?.[kindergarten.kindercode] ?? 0}
                    vacancyCount={getVacancyCountByKindergartenId(kindergarten.kindercode)}
                    onClick={() => setDetailId(kindergarten.kindercode)}
                    onCompareToggle={() => handleCompareToggle(kindergarten)}
                    onFavoriteToggle={() => toggleFavorite(kindergarten)}
                  />
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 상세 정보 패널 */}
      {detailKindergarten && (
        <KindergartenDetailPanel
          kindergarten={detailKindergarten}
          onClose={handleCloseDetail}
          onCompareToggle={() => handleCompareToggle(detailKindergarten)}
          isInCompare={isInCompare(detailKindergarten.kindercode)}
          canAddToCompare={canAdd()}
        />
      )}

    </aside>
  );
}

/** 유치원 카드 Props */
interface KindergartenCardProps {
  kindergarten: Kindergarten;
  isSelected: boolean;
  isInCompare: boolean;
  canAddToCompare: boolean;
  isFavorite: boolean;
  reviewCount: number;
  vacancyCount: number;
  onClick: () => void;
  onCompareToggle: () => void;
  onFavoriteToggle: () => void;
}

/** 유치원 카드 컴포넌트 */
function KindergartenCard({
  kindergarten,
  isSelected,
  isInCompare,
  canAddToCompare,
  isFavorite,
  reviewCount,
  vacancyCount,
  onClick,
  onCompareToggle,
  onFavoriteToggle,
}: KindergartenCardProps) {
  const typeStyle = TYPE_STYLES[kindergarten.type];
  const hours = useSearchStore(s => s.filters.hours);

  return (
    <div
      className={`bg-white rounded-2xl p-[16px] md:p-5 shadow-[0_2px_8px_rgba(129,136,97,0.04)] relative group cursor-pointer transition-all hover:shadow-[0_8px_24px_rgba(129,136,97,0.08)] hover:-translate-y-0.5 ${
        isSelected
          ? 'border-2 border-[var(--brand-leaf)] z-10'
          : 'border border-[rgba(203,188,174,0.12)] hover:border-[rgba(78,169,109,0.24)]'
      }`}
    >
      <div className="absolute top-[12px] right-[12px] z-10">
        <button
          onClick={(e) => {
            e.stopPropagation();
            onFavoriteToggle();
          }}
          className={`min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full transition-colors ${
            isFavorite
              ? 'text-red-800 hover:text-red-900'
              : 'text-[var(--brand-ink-soft)] bg-[var(--brand-mist)] hover:text-red-800 hover:bg-red-50'
          }`}
          title={isFavorite ? '찜 해제' : '찜하기'}
          aria-label={kindergarten.name + (isFavorite ? ' 찜 해제' : ' 찜하기')}
          aria-pressed={isFavorite}
        >
          <Heart className={`w-5 h-5 ${isFavorite ? 'fill-red-500' : ''}`} />
        </button>
      </div>

      <div className="flex flex-col gap-3">
        {/* 헤더: 유형 + 이름 */}
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full tracking-wide ${typeStyle.className}`}>
              {typeStyle.label}
            </span>
          </div>
          <h3 className="font-bold text-[var(--brand-ink)] text-xl tracking-tight leading-snug pr-[46px]">
            <button onClick={onClick} className="text-left after:absolute after:inset-0 after:rounded-2xl focus-visible:after:ring-2 focus-visible:after:ring-emerald-700">
              {kindergarten.name}
            </button>
          </h3>
        </div>

        {/* 주요 정보 */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-700 font-medium">
          <div className="flex items-center gap-1">
            <MapPin className="w-3.5 h-3.5 text-[var(--brand-ink-soft)]" />
            <span>{kindergarten.distance.toFixed(1)}km</span>
          </div>
          <div className="w-0.5 h-3 bg-[rgba(203,188,174,0.18)]" />
          <span>{closingTime(kindergarten.operationHours)}</span>
          <div className="w-0.5 h-3 bg-[rgba(203,188,174,0.18)]" />
          <span>통학차량 {busLabel(kindergarten)}</span>
        </div>

        {hours && <p className="rounded-xl bg-emerald-50 p-2 text-xs leading-relaxed text-emerald-950">{fitNote(parseHours(kindergarten.operationHours), hours)}</p>}
        {/* 태그들 */}
        <div className="flex gap-1.5 flex-wrap mt-1">
          {vacancyCount > 0 && (
            <span className="px-2 py-1 rounded-md bg-rose-50 border border-rose-100 text-rose-800 text-xs font-medium">
              공식 결원 {vacancyCount}명
            </span>
          )}
          {kindergarten.hasAfterSchool && (
            <span className="px-2 py-1 rounded-md bg-[var(--brand-mist)] border border-[rgba(203,188,174,0.12)] text-[var(--brand-ink-soft)] text-xs font-medium">
              방과후과정
            </span>
          )}
          {reviewCount > 0 && (
            <span className="px-2 py-1 rounded-md bg-amber-50 border border-amber-100 text-amber-800 text-xs font-medium">
              후기 {reviewCount}건
            </span>
          )}
        </div>

        {/* 하단: 주소 + 비교함 버튼 */}
        <div className="mt-2 pt-4 border-t border-[rgba(203,188,174,0.08)] flex flex-wrap items-center justify-between gap-[10px]">
          <div className="text-xs text-slate-600 break-words flex-[1_1_8em] min-w-0 font-medium">
            {kindergarten.address}
          </div>
          
          <button
            onClick={(e) => {
              e.stopPropagation();
              onCompareToggle();
            }}
            aria-label={kindergarten.name + (isInCompare ? ' 비교 목록에서 빼기' : canAddToCompare ? ' 비교 목록에 추가' : ' 비교 교체')}
            aria-pressed={isInCompare}
            className={`relative z-10 flex-shrink-0 text-xs font-bold px-3 py-2 min-h-[44px] rounded-lg transition-all active:scale-95 border ${
              isInCompare
                ? 'bg-[rgba(78,169,109,0.06)] text-[var(--brand-leaf-deep)] border-[rgba(78,169,109,0.18)] hover:bg-[rgba(78,169,109,0.12)]'
                : canAddToCompare
                ? 'bg-[var(--brand-mist)] text-[var(--brand-ink-soft)] border-[rgba(203,188,174,0.18)] hover:bg-[var(--brand-mist-strong)] hover:text-[var(--brand-ink)]'
                : 'bg-white text-emerald-800 border-emerald-200'
            }`}
          >
            {isInCompare ? '비교 중' : canAddToCompare ? '+ 비교' : '교체'}
          </button>
        </div>
      </div>
    </div>
  );
}
