import { create } from 'zustand';
import { collectionStorage } from '@/lib/local-collections';
import { persist } from 'zustand/middleware';
import type { Kindergarten } from '@/types';

/** 비교함 최대 아이템 수 */
export const MAX_COMPARE_ITEMS = 3;

/** 비교 스토어 상태 */
interface CompareState {
  items: Kindergarten[];
  pending: { before: Kindergarten[]; candidate: Kindergarten } | null;
  undo: { before: Kindergarten[]; after: Kindergarten[] } | null;
  /** Map for O(1) lookup by kindercode */
  itemsMap: Map<string, Kindergarten>;
}

/** 비교 스토어 액션 */
interface CompareActions {
  addItem: (item: Kindergarten) => boolean;
  requestAdd: (item: Kindergarten) => 'duplicate' | 'added' | 'choose';
  replaceItem: (id: string) => boolean;
  cancelReplacement: () => void;
  undoReplacement: () => boolean;
  removeItem: (id: string) => void;
  clearAll: () => void;
  setItems: (items: Kindergarten[], reversible?: boolean) => void;
  isInCompare: (id: string) => boolean;
  canAdd: () => boolean;
  getItemCount: () => number;
}

/** Helper to create Map from items array */
function createItemsMap(items: Kindergarten[]): Map<string, Kindergarten> {
  return new Map(items.map(item => [item.kindercode, item]));
}

function uniqueSelection(rows: Kindergarten[]) {
  const seen = new Set<string>();
  return rows.filter(row => {
    if (!row || typeof row.kindercode !== 'string' || !row.kindercode || seen.has(row.kindercode)) return false;
    seen.add(row.kindercode);
    return true;
  }).slice(0, MAX_COMPARE_ITEMS);
}

export const useCompareStore = create<CompareState & CompareActions>()(
  persist(
    (set, get) => ({
      items: [],
      pending: null,
      undo: null,
      itemsMap: new Map(),

      addItem: (item) => {
        const { itemsMap, canAdd } = get();

        // O(1) 조회: 이미 추가된 아이템인지 확인
        if (itemsMap.has(item.kindercode)) {
          return false;
        }

        // 최대 개수 확인
        if (!canAdd()) {
          return false;
        }

        const newItems = [...get().items, item];
        set({
          pending: null, undo: null,
          items: newItems,
          itemsMap: createItemsMap(newItems),
        });
        return true;
      },

      requestAdd: item => {
        if (get().isInCompare(item.kindercode)) return 'duplicate';
        if (get().addItem(item)) return 'added';
        set({ pending: { before: get().items, candidate: item } });
        return 'choose';
      },

      replaceItem: id => {
        const { pending, items } = get();
        if (!pending || pending.before !== items || items.length !== MAX_COMPARE_ITEMS ||
            !items.some(row => row.kindercode === id) || get().isInCompare(pending.candidate.kindercode)) return false;
        get().setItems(items.map(row => row.kindercode === id ? pending.candidate : row), true);
        return true;
      },

      cancelReplacement: () => set({ pending: null }),
      undoReplacement: () => {
        const { undo, items } = get();
        if (!undo || undo.after !== items) return false;
        get().setItems(undo.before);
        return true;
      },

      removeItem: (id) => {
        if (!get().isInCompare(id)) return;
        const newItems = get().items.filter((item) => item.kindercode !== id);
        set({
          pending: null, undo: null,
          items: newItems,
          itemsMap: createItemsMap(newItems),
        });
      },

      clearAll: () => {
        set({ items: [], itemsMap: new Map(), pending: null, undo: null });
      },

      setItems: (items, reversible = false) => {
        const limitedItems = uniqueSelection(items);
        const before = get().items;
        set({
          pending: null,
          undo: reversible && before.length ? { before, after: limitedItems } : null,
          items: limitedItems,
          itemsMap: createItemsMap(limitedItems),
        });
      },

      // O(1) lookup using Map
      isInCompare: (id) => {
        return get().itemsMap.has(id);
      },

      canAdd: () => {
        return get().items.length < MAX_COMPARE_ITEMS;
      },

      getItemCount: () => {
        return get().items.length;
      },
    }),
    {
      storage: collectionStorage(),
      name: 'kindergarten-compare',
      // partialize를 사용하여 필요한 데이터만 저장 (Map은 저장하지 않음)
      partialize: state => ({ items: state.items.map(row => ({ ...row, distance: -1 })) }),
      // onRehydrateStorage: 로컬 스토리지에서 복원 시 Map 재생성
      onRehydrateStorage: () => (state) => {
        if (state) {
          state.items = uniqueSelection(Array.isArray(state.items) ? state.items : []).map(row => ({ ...row, distance: -1 }));
          state.itemsMap = createItemsMap(state.items);
          state.pending = null;
          state.undo = null;
        }
      },
    }
  )
);
