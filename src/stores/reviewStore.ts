import { create } from 'zustand';
import type { ReviewLink, ReviewsData } from '@/types';
import { getReviewFile, readReviewArchive } from '@/lib/review-catalog';
import { checkedGroup, groupFor, validateCounts, type ReviewCounts } from '@/lib/review-groups';

interface ReviewState {
  data: ReviewsData | null;
  isLoaded: boolean;
  isLoading: boolean;
  error: string | null;
  loadPromise: Promise<void> | null;
  index: ReviewCounts | null;
  groups: Record<number, ReviewsData['reviews']>;
}

interface ReviewActions {
  loadData: () => Promise<void>;
  loadCounts: () => Promise<ReviewCounts | null>;
  loadSchool: (kindergartenId: string) => Promise<void>;
  hasSchool: (kindergartenId: string) => boolean;
  getByKindergartenId: (kindergartenId: string) => ReviewLink[];
  getCountByKindergartenId: (kindergartenId: string) => number;
}

const empty: ReviewLink[] = [];
const initialState: ReviewState = {
  data: null, isLoaded: false, isLoading: false, error: null, loadPromise: null, index: null, groups: {},
};

export const useReviewStore = create<ReviewState & ReviewActions>((set, get) => {
  let pendingCounts: Promise<ReviewCounts | null> | null = null;
  const pending = new Map<number, Promise<void>>();
  return {
    ...initialState,

    // Keep the complete public archive as a fallback for old releases and incomplete exports.
    async loadData() {
      const { isLoaded, loadPromise } = get();
      if (isLoaded) return;
      if (loadPromise) return loadPromise;
      const promise = readReviewArchive().then(data => {
        if (!data.totalCount || data.version < (get().index?.version ?? '')) {
          throw new Error('최신 후기 목록을 확인할 수 없어요.');
        }
        set({ data, isLoaded: true, error: null, groups: {}, index: null });
      }).catch((err: unknown) => {
        const message = err instanceof Error && err.message.startsWith('후기 데이터 로드 실패')
          ? err.message : '후기 목록을 확인할 수 없어요. 연결을 확인해 주세요.';
        set({ error: message });
      }).finally(() => set({ isLoading: false, loadPromise: null }));
      set({ isLoading: true, error: null, loadPromise: promise });
      return promise;
    },

    async loadCounts() {
      const { isLoaded, index } = get();
      if (isLoaded || index) return index;
      if (!pendingCounts) {
        pendingCounts = getReviewFile('/data/review-counts.json', 6_000)
          .then(validateCounts)
          .then(next => {
            if (!get().isLoaded) set({ index: next });
            return next;
          }).catch(() => null)
          .finally(() => { pendingCounts = null; });
      }
      return pendingCounts;
    },

    async loadSchool(id) {
      if (get().hasSchool(id)) return;
      if (get().loadPromise) return get().loadPromise!;
      const index = await get().loadCounts();
      if (get().hasSchool(id)) return;
      if (!index) return get().loadData();
      const group = groupFor(id);
      if (!pending.has(group)) {
        set({ error: null });
        const request = getReviewFile('/data/review-groups/' + group + '.json', 8_000)
          .then(raw => checkedGroup(raw, group, index))
          .then(rows => {
            // A complete archive can supersede a slow group. Never combine two versions.
            if (get().index === index) set(state => ({ groups: { ...state.groups, [group]: rows } }));
          })
          .catch(() => get().loadData())
          .finally(() => { pending.delete(group); });
        pending.set(group, request);
      }
      return pending.get(group);
    },

    hasSchool(id) {
      const { data, index, groups } = get();
      return !!data || !!(index && (!Object.hasOwn(index.counts, id) || groups[groupFor(id)]));
    },

    getByKindergartenId(id) {
      const { data, groups } = get();
      return data?.reviews[id] ?? groups[groupFor(id)]?.[id] ?? empty;
    },

    getCountByKindergartenId(id) {
      const { data, index } = get();
      return data?.reviews[id]?.length ?? index?.counts[id] ?? 0;
    },
  };
});
