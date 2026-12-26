'use client';

import { capacityRule } from '@/lib/capacity-disclosure';
import { useRef, useCallback, useState, useEffect } from 'react';
import Link from 'next/link';
import Search from 'lucide-react/dist/esm/icons/search';
import X from 'lucide-react/dist/esm/icons/x';
import Heart from 'lucide-react/dist/esm/icons/heart';
import ChevronDown from 'lucide-react/dist/esm/icons/chevron-down';
import ExternalLink from 'lucide-react/dist/esm/icons/external-link';
import Bus from 'lucide-react/dist/esm/icons/bus';
import MapPin from 'lucide-react/dist/esm/icons/map-pin';
import UserCheck from 'lucide-react/dist/esm/icons/user-check';
import Home from 'lucide-react/dist/esm/icons/home';
import Maximize from 'lucide-react/dist/esm/icons/maximize';
import Building2 from 'lucide-react/dist/esm/icons/building-2';
import Crosshair from 'lucide-react/dist/esm/icons/crosshair';
import { BrandMark } from '@/components/common/BrandMark';
import { KindergartenIcon } from '@/components/icons/KindergartenIcon';
import { useSearchStore, useFavoriteStore, useUIStore, type InstitutionFilter } from '@/stores';
import { useAddressSearch, type KindergartenSearchResult } from '@/hooks';
import { RADIUS_MIN, RADIUS_MAX } from '@/types';
import { ResumeRow } from './ResumeRow';
import { ChecklistButton } from './Consultation';
import { SchedulePicker } from './SchedulePicker';
import { ActionDialog } from '@/components/common/ActionDialog';
import { AreaPicker } from './AreaPicker';
import { FavoritesPanel } from './FavoritesPanel';

/** 활성/비활성 필터 칩 클래스 */
const CHIP_ACTIVE = 'border-[rgba(78,169,109,0.26)] bg-[rgba(78,169,109,0.12)] text-[var(--brand-leaf)]';
const CHIP_INACTIVE = 'brand-chip text-[var(--brand-ink-soft)] hover:border-[rgba(203,188,174,0.48)]';

/** 토글형 필터 칩 정의 */
const TOGGLE_FILTERS = [
  { key: 'hasBus', label: '셔틀버스', icon: Bus },
  { key: 'hasVacancy', label: '공시 현원 < 정원', icon: UserCheck },
  { key: 'hasIndoorPlayground', label: '실내체육장', icon: Home },
  { key: 'hasLargeSpace', label: '정원 1인당 교실 5㎡ 이상', icon: Maximize },
  { key: 'hasModernBuilding', label: '최신건물', icon: Building2 },
] as const;

/** 기관 유형 옵션 */
const TYPE_OPTIONS: { value: InstitutionFilter; label: string }[] = [
  { value: 'all', label: '전체' },
  { value: 'public', label: '국공립' },
  { value: 'private', label: '사립' },
];

type ToggleFilterKey = (typeof TOGGLE_FILTERS)[number]['key'];

export function SearchHeader({ onLocate, locating: isGeoLoading }: { onLocate: () => Promise<boolean>; locating: boolean }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [radiusDraft, setRadiusDraft] = useState<number | null>(null);
  const [isTypeOpen, setIsTypeOpen] = useState(false);
  const [hasMounted, setHasMounted] = useState(false);

  const favoriteCount = useFavoriteStore(state => state.getItemCount());

  const isFavoritesPanelOpen = useUIStore(state => state.isFavoritesPanelOpen);
  const setFavoritesPanelOpen = useUIStore(state => state.setFavoritesPanelOpen);

  // Hydration mismatch 방지: 클라이언트 마운트 후에만 localStorage 값 사용
  useEffect(() => {
    setHasMounted(true);
  }, []);

  const {
    keyword,
    setKeyword,
    beginLocationIntent,
    filters,
    setLocation,
    setRadius,
    setType,
    setHasBus,
    setHasVacancy,
    setHasIndoorPlayground,
    setHasLargeSpace,
    setHasModernBuilding,
  } = useSearchStore();

  const {
    query,
    suggestions,
    kindergartenSuggestions,
    isLoading: isSearching,
    error: addressError,
    isOpen,
    setQuery,
    selectAddress,
    selectKindergarten,
    clearSelection,
    setOpen,
  } = useAddressSearch();

  const editing = useRef(false);
  useEffect(() => {
    const input = inputRef.current;
    if (!input || !isOpen) return;
    const dismissOutside = (event: Event) => {
      if (event.target instanceof Node && !input.parentElement?.contains(event.target)) setOpen(false);
    };
    const update = () => {
      const bottom = input.getBoundingClientRect().bottom + 6;
      input.parentElement?.style.setProperty('--search-input-bottom', bottom + 'px');
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(input);
    document.addEventListener('pointerdown', dismissOutside, true);
    document.addEventListener('focusin', dismissOutside);
    window.addEventListener('scroll', update, { passive: true });
    return () => {
      observer.disconnect();
      document.removeEventListener('pointerdown', dismissOutside, true);
      document.removeEventListener('focusin', dismissOutside);
      window.removeEventListener('scroll', update);
    };
  }, [isOpen, setOpen]);

  const dismissSuggestions = (restoreFocus: boolean) => {
    // Focusing the input may open the menu. Close it last and preserve the query.
    if (restoreFocus) inputRef.current?.focus({ preventScroll: true });
    setOpen(false);
  };

  const { setDetailId } = useSearchStore();

  /** 필터 setter 맵 (토글 핸들러 통합용) */
  const filterSetters: Record<ToggleFilterKey, (value: boolean | null) => void> = {
    hasBus: setHasBus,
    hasVacancy: setHasVacancy,
    hasIndoorPlayground: setHasIndoorPlayground,
    hasLargeSpace: setHasLargeSpace,
    hasModernBuilding: setHasModernBuilding,
  };

  const handleSelectAddress = useCallback(
    (suggestion: typeof suggestions[0]) => {
      selectAddress(suggestion);
      setLocation({ lat: suggestion.lat, lng: suggestion.lng }, suggestion.address);
      inputRef.current?.blur();
    },
    [selectAddress, setLocation]
  );

  const handleSelectKindergarten = useCallback(
    (kindergarten: KindergartenSearchResult) => {
      selectKindergarten(kindergarten);
      setLocation({ lat: kindergarten.lat, lng: kindergarten.lng }, kindergarten.address);
      setDetailId(kindergarten.kindercode, 'suggestion');
      inputRef.current?.blur();
    },
    [selectKindergarten, setLocation, setDetailId]
  );

  const handleCurrentLocation = useCallback(async () => {
    if (await onLocate()) clearSelection();
  }, [onLocate, clearSelection]);

  const submitKeyword = useCallback(() => {
    if (editing.current) return;
    setKeyword(query);
    setOpen(false);
    inputRef.current?.blur();
  }, [query, setKeyword, setOpen]);

  const handleToggleFilter = useCallback(
    (key: ToggleFilterKey) => {
      const setter = filterSetters[key];
      setter(filters[key] === true ? null : true);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- filterSetters is stable (derived from store setters)
    [filters, setHasBus, setHasVacancy, setHasIndoorPlayground, setHasLargeSpace, setHasModernBuilding]
  );

  const handleClear = useCallback(() => {
    clearSelection();
    setKeyword('');
    inputRef.current?.focus();
  }, [clearSelection, setKeyword]);

  /** 기관 유형 필터 라벨 */
  function getTypeLabel(type: InstitutionFilter): string {
    return TYPE_OPTIONS.find(o => o.value === type)?.label ?? '전체';
  }

  const closeFavorites = useCallback(() => setFavoritesPanelOpen(false), [setFavoritesPanelOpen]);

  return (
    <header className="search-controls relative z-50 flex-none safe-area-top">
      <div className="mx-auto max-w-[1920px] px-[8px] pt-[6px] md:px-4 md:pt-3">
        <div className="relative z-50 bg-white/95 rounded-2xl shadow-[0_2px_12px_rgba(0,0,0,0.06)] md:brand-shell">
      <div className="flex min-h-[52px] items-center justify-between gap-[4px] md:min-h-16 md:gap-4 md:px-5">
        {/* Logo */}
        <Link href="/" aria-label="우리동네 유치원 홈" className="flex min-h-[44px] shrink-0 items-center justify-center max-md:w-[44px] max-md:overflow-hidden">
          <BrandMark compact iconClassName="max-md:!size-[36px] max-md:shrink-0" labelClassName="hidden md:block text-lg" />
        </Link>

        {/* Search Input */}
        <div className="min-w-0 flex-1 max-w-xl md:max-w-2xl relative group"
          onKeyDown={e => {
            if (e.key === 'Escape' && isOpen && !e.nativeEvent.isComposing && !editing.current) {
              e.preventDefault();
              dismissSuggestions(true);
            }
          }}>
          <div className="absolute left-3 top-1/2 max-md:hidden -translate-y-1/2 text-[var(--brand-sand)] group-focus-within:text-[var(--brand-leaf)] transition-colors">
            <Search className="w-5 h-5" />
          </div>
          <input
            ref={inputRef}
            type="search"
            inputMode="search"
            enterKeyHint="search"
            value={query}
            aria-label="유치원 또는 주소 검색"
            aria-controls={isOpen ? 'address-suggestions' : undefined}
            autoComplete="off"
            maxLength={120}
            onCompositionStart={() => { editing.current = true; }}
            onCompositionEnd={e => { editing.current = false; setQuery(e.currentTarget.value); }}
            onChange={e => {
              beginLocationIntent();
              if (keyword) setKeyword('');
              setQuery(e.target.value, editing.current);
            }}
            onKeyDown={e => {
              if (e.key === 'ArrowDown' && !isOpen && query.trim().length >= 2 && !e.nativeEvent.isComposing) {
                e.preventDefault();
                setOpen(true);
              }
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) submitKeyword();
            }}
            onFocus={() => { if (query.trim().length >= 2) setOpen(true); }}
            className={`min-h-[44px] w-full min-w-0 rounded-full border border-slate-200 bg-slate-50 py-[6px] pl-[12px] md:py-2.5 md:pl-10 ` + (query || keyword ? 'pr-[98px] md:pr-28' : 'pr-[50px] md:pr-16') + ` text-base md:text-sm text-[var(--brand-ink)] outline-none transition-all placeholder:text-[var(--brand-ink-soft)] shadow-[0_14px_28px_rgba(125,132,96,0.08)] hover:bg-white/92 focus:border-[rgba(78,169,109,0.35)] focus:bg-white`}
            placeholder="원명·주소"
          />
          <div className="absolute right-[2px] top-1/2 -translate-y-1/2 flex items-center md:right-3 md:gap-1">
            {(query || keyword) && (
              <>
                <button
                  onClick={handleClear}
                  className="min-h-[44px] min-w-[44px] rounded-full md:p-2.5 text-[var(--brand-ink-soft)] hover:bg-[rgba(203,188,174,0.18)] flex items-center justify-center"
                  title="지우기"
                >
                  <X className="size-[20px]" />
                </button>
                <div className="h-3 w-px bg-[rgba(203,188,174,0.4)]" />
              </>
            )}
            <button
              onClick={handleCurrentLocation}
              disabled={isGeoLoading}
              className={`min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full transition-colors hover:bg-[rgba(203,188,174,0.18)] ${
                isGeoLoading ? 'text-[var(--brand-ink-soft)] animate-pulse' : 'text-[var(--brand-leaf)]'
              }`}
              title="내 위치 찾기"
            >
              <Crosshair className="size-[20px]" />
            </button>
          </div>

          {/* Autocomplete Dropdown */}
          {isOpen && (
            <div role="region" id="address-suggestions" aria-label="검색 제안"
              className="search-suggestions fixed top-[var(--search-input-bottom,68px)] left-0 right-0 bottom-0 z-50 overflow-y-auto border-t border-white/70 bg-[var(--brand-page)] md:absolute md:top-full md:left-0 md:right-0 md:bottom-auto md:mt-2 md:max-h-[65dvh] md:overflow-y-auto md:rounded-[1.6rem] md:border md:bg-white/95 md:shadow-[0_28px_60px_rgba(121,128,92,0.14)]">
              {/* 모바일 검색 결과 헤더 */}
              <div className="md:hidden sticky top-0 flex items-center justify-between border-b border-[rgba(203,188,174,0.24)] bg-[var(--brand-page)] px-[12px] py-[4px]">
                <span className="text-sm font-medium text-[var(--brand-ink-soft)]">검색 결과</span>
                <button
                  onClick={event => dismissSuggestions(event.detail === 0)}
                  aria-label="검색 제안 닫기"
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-[var(--brand-ink-soft)] hover:bg-white/70"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* 현재 위치 검색 옵션 */}
              <button
                onClick={handleCurrentLocation}
                disabled={isGeoLoading}
                className="flex w-full items-center gap-[10px] border-b border-[rgba(203,188,174,0.24)] px-[14px] py-[10px] text-left hover:bg-white/72"
              >
                <div className="flex size-[32px] shrink-0 items-center justify-center rounded-full bg-[rgba(78,169,109,0.12)]">
                  <MapPin className="size-[16px] text-[var(--brand-leaf)]" />
                </div>
                <span className="font-medium text-[var(--brand-ink)]">
                  {isGeoLoading ? '위치 확인 중...' : '현재 위치로 검색'}
                </span>
              </button>

              {/* 검색 결과 */}
              <button onClick={submitKeyword} className="min-h-[44px] w-full px-[14px] py-[10px] text-left font-semibold text-emerald-800">
                현재 반경에서 ‘{query}’ 찾기
              </button>
              {/* 유치원 검색 결과 */}
              {kindergartenSuggestions.length > 0 && (
                <div>
                  <div className="px-4 py-2 text-xs font-semibold text-[var(--brand-ink-soft)] bg-[var(--brand-mist)] border-b border-[rgba(203,188,174,0.12)]">
                    유치원
                  </div>
                  <ul>
                    {kindergartenSuggestions.map((kindergarten) => (
                      <li key={kindergarten.kindercode}>
                        <button
                          onClick={() => handleSelectKindergarten(kindergarten)}
                          className="flex w-full items-start gap-[10px] px-[14px] py-[12px] text-left hover:bg-white/72"
                        >
                          <div className={`suggestion-icon size-[32px] shrink-0 rounded-full flex items-center justify-center ${
                            kindergarten.type === 'public'
                              ? 'bg-[rgba(78,169,109,0.12)]'
                              : 'bg-indigo-100'
                          }`}>
                            <KindergartenIcon className={`size-[16px] ${
                              kindergarten.type === 'public'
                                ? 'text-[var(--brand-leaf)]'
                                : 'text-indigo-800'
                            }`} />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="mb-[4px] flex flex-wrap items-start gap-x-[8px] gap-y-[4px]">
                              <span className="min-w-0 flex-[1_1_7em] font-semibold text-[var(--brand-ink)]">{kindergarten.name}</span>
                              <span className={`shrink-0 text-xs px-[7px] py-[2px] rounded-full ${
                                kindergarten.type === 'public'
                                  ? 'bg-[rgba(78,169,109,0.12)] text-[var(--brand-leaf-deep)]'
                                  : 'bg-indigo-100 text-indigo-700'
                              }`}>
                                {kindergarten.type === 'public' ? '국공립' : '사립'}
                              </span>
                            </div>
                            <div className="text-xs text-[var(--brand-ink-soft)]">
                              {kindergarten.address}
                            </div>
                            {kindergarten.distance !== null && (
                              <span className="mt-[4px] block text-xs text-emerald-800">
                                {kindergarten.outsideRadius ? '현재 반경 밖 · ' : ''}{kindergarten.distance.toFixed(1)}km
                                {kindergarten.outsideRadius && ' · 선택하면 이 원 주변으로 이동'}
                              </span>
                            )}
                          </div>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Put the async status after school choices so it cannot displace a tap. */}
              {isSearching && <p className="px-4 py-2 text-sm text-slate-600" role="status">주소도 확인 중이에요</p>}
              {addressError && <p className="px-4 py-2 text-sm text-slate-700">{addressError}</p>}
              {/* 장소/주소 검색 결과 */}
              {suggestions.length > 0 && (
                <div>
                  <div className="px-4 py-2 text-xs font-semibold text-[var(--brand-ink-soft)] bg-[var(--brand-mist)] border-b border-[rgba(203,188,174,0.12)]">
                    장소
                  </div>
                  <ul>
                    {suggestions.map((suggestion, index) => (
                      <li key={`${suggestion.lat}-${suggestion.lng}-${index}`}>
                        <button
                          onClick={() => handleSelectAddress(suggestion)}
                          className="flex w-full items-start gap-[10px] px-[14px] py-[12px] text-left hover:bg-white/72"
                        >
                          <div className="suggestion-icon flex size-[32px] shrink-0 items-center justify-center rounded-full bg-[rgba(203,188,174,0.18)]">
                            <MapPin className="size-[16px] text-[var(--brand-ink-soft)]" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="font-medium text-[var(--brand-ink)]">
                              {suggestion.placeName || suggestion.address}
                            </div>
                            {suggestion.placeName && (
                              <div className="text-xs text-[var(--brand-ink-soft)]">
                                {suggestion.address}
                              </div>
                            )}
                          </div>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* 검색 결과 없음 */}
              {!isSearching && query.length >= 2 && suggestions.length === 0 && kindergartenSuggestions.length === 0 && (
                <div className="px-4 py-6 text-center text-[var(--brand-ink-soft)]">
                  이름의 일부나 도로명, 동 이름으로 다시 찾아보세요.
                </div>
              )}
            </div>
          )}
        </div>

        {/* Header Actions - 모바일 */}
        <button
          onClick={() => setFavoritesPanelOpen(true)}
          aria-label="찜한 유치원"
          className="relative flex size-[44px] shrink-0 items-center justify-center rounded-2xl text-[var(--brand-ink-soft)] hover:bg-white/60 hover:text-[var(--brand-ink)] md:hidden"
        >
          <Heart className="size-[22px]" />
          {hasMounted && favoriteCount > 0 ? (
            <span className="absolute -top-0.5 -right-0.5 bg-red-800 text-white text-[10px] min-w-4 h-4 rounded-full flex items-center justify-center font-bold px-1">
              {favoriteCount > 99 ? '99+' : favoriteCount}
            </span>
          ) : null}
        </button>

        {/* Header Actions - 데스크톱에서만 표시 */}
        <div className="hidden md:flex items-center gap-3 flex-shrink-0">
          <Link
            href="/reviews/all"
            className="flex items-center gap-2 rounded-full px-3 py-1.5 text-sm font-medium text-[var(--brand-ink-soft)] hover:bg-white/60 hover:text-[var(--brand-ink)]"
          >
            <ExternalLink className="w-4 h-4" />
            후기 원문
          </Link>
          <button
            onClick={() => setFavoritesPanelOpen(true)}
            className="relative flex items-center gap-2 rounded-full px-3 py-1.5 text-sm font-medium text-[var(--brand-ink-soft)] hover:bg-white/60 hover:text-[var(--brand-ink)]"
          >
            <Heart className="w-4 h-4" />
            찜한 목록
            {hasMounted && favoriteCount > 0 ? (
              <span className="absolute -top-1 -right-1 bg-red-800 text-white text-[10px] min-w-5 h-5 rounded-full flex items-center justify-center font-bold px-1">
                {favoriteCount > 99 ? '99+' : favoriteCount}
              </span>
          ) : null}
          </button>
        </div>
      </div>

      {/* Filters (Scrollable) */}
      <div className="search-filters relative flex gap-2 overflow-x-auto border-t border-white/70 bg-white/44 px-[6px] py-[4px] hide-scrollbar md:px-5 md:py-3">
        <SchedulePicker />
        <ChecklistButton />
        <Link href="/reviews/all" aria-label="후기 원문 전체 확인"
          className="flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border border-slate-200 px-3 text-xs font-medium md:hidden">
          <ExternalLink className="size-4" /> 후기 원문
        </Link>
        {/* 반경 필터 버튼 */}
        <button
          onClick={() => setRadiusDraft(filters.radius)}
          aria-haspopup="dialog"
          aria-label={'검색 반경 ' + filters.radius + 'km'}
          aria-expanded={radiusDraft !== null}
          className={`flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-2 min-h-[44px] text-xs font-bold ${CHIP_ACTIVE}`}
        >
          {filters.radius}km <ChevronDown className={`w-3 h-3 transition-transform ${radiusDraft !== null ? 'rotate-180' : ''}`} />
        </button>

        {/* 기관 유형 필터 버튼 */}
        <button
          onClick={() => setIsTypeOpen(true)}
          aria-haspopup="dialog"
          aria-label={'설립 유형 ' + getTypeLabel(filters.type)}
          aria-expanded={isTypeOpen}
          className={`flex items-center gap-1.5 px-3 py-2 min-h-[44px] rounded-full border text-xs font-medium whitespace-nowrap ${
            filters.type !== 'all'
              ? `${CHIP_ACTIVE} font-bold`
              : CHIP_INACTIVE
          }`}
        >
          {getTypeLabel(filters.type)}
          <ChevronDown className={`w-3 h-3 transition-transform ${isTypeOpen ? 'rotate-180' : ''}`} />
        </button>

        {/* 토글형 필터 칩 */}
        {TOGGLE_FILTERS.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            onClick={() => handleToggleFilter(key)}
            aria-pressed={filters[key] === true}
            aria-describedby={key === 'hasVacancy' ? 'disclosed-capacity-note' : undefined}
            className={`flex items-center gap-1.5 px-3 py-2 min-h-[44px] rounded-full border text-xs font-medium whitespace-nowrap ${
              filters[key] === true ? CHIP_ACTIVE : CHIP_INACTIVE
            }`}
          >
            <Icon className="w-3.5 h-3.5" /> {label}
          </button>
        ))}
      </div>
        </div>
      </div>

      <p id="disclosed-capacity-note" className={filters.hasVacancy
        ? 'bg-amber-50 px-4 py-2 text-sm leading-relaxed text-amber-950' : 'sr-only'}>
        공시 당시 현원이 정원보다 적었던 곳이에요. {capacityRule} 지금 모집하는지는 원에 확인하세요.
      </p>
      <ResumeRow />
      <AreaPicker onPick={() => { if (!keyword) clearSelection(); else setOpen(false); }} />

      {/* Backdrop for search dropdown - positioned below header (hidden on mobile since dropdown is fullscreen) */}
      {isOpen && (
        <div
          className="hidden md:block fixed inset-x-0 top-[120px] bottom-0 z-40"
          onClick={() => setOpen(false)}
        />
      )}

      {radiusDraft !== null && (
        <ActionDialog title="검색 반경" onClose={() => setRadiusDraft(null)}>
          <label className="block font-bold">검색 중심에서 {radiusDraft}km까지
            <input type="range" min={RADIUS_MIN} max={RADIUS_MAX} step={1}
              aria-label="검색 반경" aria-valuetext={radiusDraft + '킬로미터'} value={radiusDraft}
              onChange={e => setRadiusDraft(Number(e.target.value))}
              className="block min-h-[44px] w-full accent-emerald-800" />
          </label>
          <div className="flex justify-between text-slate-700"><span>{RADIUS_MIN}km</span><span>{RADIUS_MAX}km</span></div>
          <button onClick={() => { setRadius(radiusDraft); setRadiusDraft(null); }}
            className="min-h-[48px] w-full rounded-xl bg-emerald-800 px-3 py-[8px] font-bold text-white">
            {radiusDraft}km 적용
          </button>
        </ActionDialog>
      )}
      {isTypeOpen && (
        <ActionDialog title="설립 유형" onClose={() => setIsTypeOpen(false)}>
          {TYPE_OPTIONS.map(option => (
            <button key={option.value} aria-pressed={filters.type === option.value}
              onClick={() => { setType(option.value); setIsTypeOpen(false); }}
              className="block min-h-[48px] w-full rounded-xl bg-slate-100 px-3 py-[8px] font-bold aria-pressed:bg-emerald-800 aria-pressed:text-white">
              {option.label}
            </button>
          ))}
        </ActionDialog>
      )}

      {/* 찜한 목록 패널 */}
      <FavoritesPanel
        isOpen={isFavoritesPanelOpen}
        onClose={closeFavorites}
      />
    </header>
  );
}
