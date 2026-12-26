import type { SchoolHours } from '@/lib/search/hours';
import type { DetailSource } from '@/lib/web-milestones';
import { create } from 'zustand';
import type { Coordinates, Kindergarten, RadiusOption } from '@/types';
import { RADIUS_DEFAULT } from '@/types';
import { useKindergartenStore } from './kindergartenStore';
import { transformToKindergartenWithDistance } from '@/lib/transforms';
import { calculateDistance } from '@/lib/geo';
import { visibleSchools, normalizeKeyword } from '@/lib/search/schools';

/** 기관 유형 필터 (공립/사립) */
export type InstitutionFilter = 'all' | 'public' | 'private';

/** 정렬 옵션 */
export type SortOption = 'distance' | 'capacity' | 'areaPerChild';

/** 뷰 모드 */
export type ViewMode = 'list' | 'map' | 'split';

/** 검색 필터 */
export interface SearchFilters {
  radius: RadiusOption;
  type: InstitutionFilter;
  hours?: SchoolHours;
  hasBus: boolean | null;
  hasVacancy: boolean | null; // 공시 현원 < 정원 있음
  hasIndoorPlayground: boolean | null; // 실내체육장
  hasLargeSpace: boolean | null; // 넓은 공간 (1인당 5㎡ 이상)
  hasModernBuilding: boolean | null; // 최신 건물 (2010년 이후)
}

/** 검색 스토어 상태 */
interface SearchState {
  // 위치 정보
  location: Coordinates | null;
  address: string;
  keyword: string;
  locationIntent: number;
  undoFilters: { before: SearchFilters; after: SearchFilters } | null;

  // 검색 결과
  results: Kindergarten[];
  totalCount: number;
  isLoading: boolean;
  error: string | null;

  // 필터 및 정렬
  filters: SearchFilters;
  sortBy: SortOption;

  // UI 상태
  viewMode: ViewMode;
  selectedId: string | null;
  detailSource: DetailSource;
  detailId: string | null; // 상세 패널에 표시할 유치원 ID
}

/** 검색 스토어 액션 */
interface SearchActions {
  // 위치 관련
  setLocation: (location: Coordinates, address?: string) => void;
  setAddress: (address: string) => void;
  setKeyword: (value: string) => void;
  beginLocationIntent: () => number;
  applyRelaxation: (updated: SearchFilters) => void;
  undoRelaxation: () => void;
  clearLocation: () => void;

  // 검색
  search: () => Promise<void>;
  setResults: (results: Kindergarten[], count: number) => void;
  setLoading: (isLoading: boolean) => void;
  setError: (error: string | null) => void;

  // 필터
  setRadius: (radius: RadiusOption) => void;
  setHours: (hours?: SchoolHours) => void;
  setType: (type: InstitutionFilter) => void;
  setHasBus: (hasBus: boolean | null) => void;
  setHasVacancy: (hasVacancy: boolean | null) => void;
  setHasIndoorPlayground: (hasIndoorPlayground: boolean | null) => void;
  setHasLargeSpace: (hasLargeSpace: boolean | null) => void;
  setHasModernBuilding: (hasModernBuilding: boolean | null) => void;
  resetFilters: () => void;

  // 정렬
  setSortBy: (sortBy: SortOption) => void;

  // UI
  setViewMode: (mode: ViewMode) => void;
  setSelectedId: (id: string | null) => void;
  setDetailId: (id: string | null, source?: DetailSource) => void;
  getDetailKindergarten: () => Kindergarten | null;

  // 유틸리티
  getFilteredAndSortedResults: () => Kindergarten[];
  reset: () => void;
}

const DEFAULT_FILTERS: SearchFilters = {
  radius: RADIUS_DEFAULT,
  type: 'all',
  hasBus: null,
  hasVacancy: null,
  hasIndoorPlayground: null,
  hasLargeSpace: null,
  hasModernBuilding: null,
};

const initialState: SearchState = {
  location: null,
  address: '',
  keyword: '',
  locationIntent: 0,
  undoFilters: null,
  results: [],
  totalCount: 0,
  isLoading: false,
  error: null,
  filters: DEFAULT_FILTERS,
  sortBy: 'distance',
  viewMode: 'split',
  selectedId: null,
  detailSource: 'list',
  detailId: null,
};

export const useSearchStore = create<SearchState & SearchActions>((set, get) => ({
  ...initialState,

  // 위치 관련 액션
  setLocation: (location, address = '') => {
    if (!Number.isFinite(location.lat) || !Number.isFinite(location.lng) ||
        Math.abs(location.lat) > 90 || Math.abs(location.lng) > 180) return;
    set({ location, address, keyword: '', selectedId: null, detailId: null, error: null,
      locationIntent: get().locationIntent + 1, undoFilters: null });
  },

  beginLocationIntent: () => {
    const next = get().locationIntent + 1;
    set({ locationIntent: next });
    return next;
  },

  setKeyword: keyword => {
    set({ keyword: normalizeKeyword(keyword), selectedId: null, undoFilters: null,
      locationIntent: get().locationIntent + 1 });
  },

  applyRelaxation: updated => {
    set({ filters: updated, undoFilters: { before: get().filters, after: updated } });
  },

  undoRelaxation: () => {
    const { filters, undoFilters } = get();
    if (undoFilters?.after === filters) set({ filters: undoFilters.before, undoFilters: null });
  },

  setAddress: (address) => {
    set({ address });
  },

  clearLocation: () => {
    set({ location: null, address: '', keyword: '', results: [], totalCount: 0, isLoading: false,
      locationIntent: get().locationIntent + 1, detailId: null, selectedId: null, undoFilters: null });
  },

  // 검색 액션
  search: async () => {
    const { location } = get();

    if (!location) {
      set({ error: '위치 정보가 필요합니다.' });
      return;
    }

    set({ isLoading: true, error: null });

    try {
      // kindergartenStore에서 데이터 로드 확인
      const kindergartenStore = useKindergartenStore.getState();

      if (!kindergartenStore.isLoaded) {
        await kindergartenStore.loadData();
      }

      // A slower location search cannot overwrite a more recent selection or reset.
      if (get().location !== location) return;
      const { filters } = get();
      const allData = kindergartenStore.getAll();

      if (allData.length === 0) {
        set({
          error: useKindergartenStore.getState().error || '기관 자료를 불러오지 못했어요.',
          isLoading: false,
        });
        return;
      }

      // 거리 계산 및 반경 필터링
      // 원본 거리로 필터링 후 반올림된 거리를 사용 (경계값 문제 해결)
      const results: Kindergarten[] = [];
      for (const row of allData) {
        const distance = calculateDistance(location, row);
        if (distance <= filters.radius) {
          results.push(transformToKindergartenWithDistance(row, Math.round(distance * 100) / 100));
        }
      }
      results.sort((a, b) => a.distance - b.distance);
      set({
        results,
        totalCount: results.length,
        isLoading: false,
        error: null,
      });
    } catch (err) {
      if (get().location !== location) return;
      const errorMessage =
        err instanceof Error ? err.message : '검색 중 오류가 발생했습니다.';
      set({ error: errorMessage, isLoading: false });
    }
  },

  setResults: (results, count) => {
    set({ results, totalCount: count });
  },

  setLoading: (isLoading) => {
    set({ isLoading });
  },

  setError: (error) => {
    set({ error });
  },

  // 필터 액션
  setHours: hours => set(state => ({ filters: { ...state.filters, hours }, undoFilters: null })),

  setRadius: (radius) => {
    set((state) => ({
      filters: { ...state.filters, radius },
    }));
  },

  setType: (type) => {
    set((state) => ({
      filters: { ...state.filters, type },
    }));
  },

  setHasBus: (hasBus) => {
    set((state) => ({
      filters: { ...state.filters, hasBus },
    }));
  },

  setHasVacancy: (hasVacancy) => {
    set((state) => ({
      filters: { ...state.filters, hasVacancy },
    }));
  },

  setHasIndoorPlayground: (hasIndoorPlayground) => {
    set((state) => ({
      filters: { ...state.filters, hasIndoorPlayground },
    }));
  },

  setHasLargeSpace: (hasLargeSpace) => {
    set((state) => ({
      filters: { ...state.filters, hasLargeSpace },
    }));
  },

  setHasModernBuilding: (hasModernBuilding) => {
    set((state) => ({
      filters: { ...state.filters, hasModernBuilding },
    }));
  },

  resetFilters: () => {
    set({ filters: DEFAULT_FILTERS });
  },

  // 정렬 액션
  setSortBy: (sortBy) => {
    set({ sortBy });
  },

  // UI 액션
  setViewMode: (mode) => {
    set({ viewMode: mode });
  },

  setSelectedId: (id) => {
    set({ selectedId: id });
  },

  setDetailId: (id, source = 'list') => {
    set({ detailId: id, selectedId: id, detailSource: source, locationIntent: get().locationIntent + 1 });
  },

  getDetailKindergarten: () => {
    const { results, detailId } = get();
    if (!detailId) return null;
    return results.find((k) => k.kindercode === detailId) ?? null;
  },

  // 필터링 및 정렬된 결과 반환
  getFilteredAndSortedResults: () => {
    const { results, filters, sortBy, keyword } = get();
    return visibleSchools(results, filters, keyword, sortBy);
  },

  // 리셋
  reset: () => {
    set({ ...initialState, locationIntent: get().locationIntent + 1 });
  },
}));
