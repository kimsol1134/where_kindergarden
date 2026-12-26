import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { collectionKeys, localCollections, storageWarning } from '@/lib/local-collections';
import { connectCollectionTabs } from '../collectionSync';
import { useCompareStore } from '../compareStore';
import { useFavoriteStore } from '../favoriteStore';
import { useConsultationStore, questionsFor } from '../consultationStore';
import type { Kindergarten } from '@/types';

const school = { kindercode: 'A', name: '첫 원', address: '서울', type: 'public', distance: 3.24, lat: 37.5, lng: 127 } as Kindergarten;
const question = questionsFor(school)[0];
const { compare, favorites, questions } = collectionKeys;
const encode = (items: unknown[], extra: Record<string, unknown> = {}) =>
  JSON.stringify({ state: { items, ...extra }, version: 0 });

describe('local collections across tabs', () => {
  let disconnect: () => void;
  beforeEach(() => {
    localStorage.clear();
    useCompareStore.getState().clearAll();
    useFavoriteStore.getState().clearAll();
    useConsultationStore.getState().clear();
    useConsultationStore.getState().setHideResume(false);
    disconnect = connectCollectionTabs();
  });
  afterEach(() => {
    disconnect();
    vi.restoreAllMocks();
    for (const key of Object.values(collectionKeys)) localCollections.removeItem(key);
  });

  it.each([{ done: 1 }, { school: null }, { text: '' }, { id: 'B/arrival' }])(
    'recovers structurally damaged questions without replacing the intact copy (%o)', async damage => {
      useConsultationStore.getState().save([question]);
      useConsultationStore.getState().setHideResume(true);
      const intact = localStorage.getItem(questions + '.mirror');
      localStorage.setItem(questions, encode([{ ...question, ...damage }]));
      await useConsultationStore.persist.rehydrate();
      expect(useConsultationStore.getState()).toMatchObject({ items: [question], hideResume: true });
      expect(localStorage.getItem(questions)).toBe(intact);
      expect(storageWarning()).toBe(false);
    });

  it('repairs malformed favorites and rebuilds the lookup without replacing actions', async () => {
    useFavoriteStore.getState().addItem(school);
    localStorage.setItem(favorites, encode([{ kindercode: 'A', addedAt: 12 }]));
    await useFavoriteStore.persist.rehydrate();
    expect(useFavoriteStore.getState().isFavorite('A')).toBe(true);
    const items = useFavoriteStore.getState().items;
    localStorage.setItem(favorites, encode(items, { itemsMap: 123, clearAll: 'ignored' }));
    await useFavoriteStore.persist.rehydrate();
    expect(useFavoriteStore.getState().itemsMap.has('A')).toBe(true);
    useFavoriteStore.getState().clearAll();
    expect(useFavoriteStore.getState().getItemCount()).toBe(0);
  });

  it('migrates old comparisons to identity fields only and ignores injected actions', async () => {
    localStorage.setItem(compare, encode([school, { kindercode: 'B', name: '두 원' }], { pending: 'x', clearAll: null }));
    await useCompareStore.persist.rehydrate();
    expect(useCompareStore.getState().items).toEqual([
      { kindercode: 'A', name: '첫 원', address: '서울' }, { kindercode: 'B', name: '두 원', address: '' },
    ]);
    expect(useCompareStore.getState().pending).toBeNull();
    expect(useCompareStore.getState().isInCompare('B')).toBe(true);
    for (const key of [compare, compare + '.mirror'])
      expect(localStorage.getItem(key)).not.toMatch(/lat|lng|distance|pending|clearAll/);
    useCompareStore.getState().clearAll();
    expect(useCompareStore.getState().itemsMap.size).toBe(0);
  });

  it('fails closed on invalid writes without losing the mirror and clears the warning on recovery', () => {
    useConsultationStore.getState().save([question]);
    const intact = localStorage.getItem(questions);
    localCollections.setItem(questions, encode([question, question]));
    expect(storageWarning()).toBe(true);
    expect(localStorage.getItem(questions + '.mirror')).toBe(intact);
    expect(localCollections.getItem(questions)).toBe(intact);
    expect(storageWarning()).toBe(false);
  });

  it('reads the latest deletion, not stale storage events, and resets pending slots', () => {
    const compareStore = useCompareStore.getState;
    compareStore().setItems(['A', 'B', 'C'].map(kindercode => ({ ...school, kindercode })));
    compareStore().requestAdd({ ...school, kindercode: 'D' });
    useConsultationStore.getState().save([question]);
    useFavoriteStore.getState().addItem(school);
    localStorage.removeItem(compare);
    window.dispatchEvent(new StorageEvent('storage', { key: compare, newValue: encode([school]) }));
    expect(compareStore().items).toHaveLength(0);
    expect(compareStore().pending).toBeNull();
    expect(localStorage.getItem(compare + '.mirror')).toBeNull();
    expect(useFavoriteStore.getState().isFavorite('A')).toBe(true);
    localStorage.clear();
    window.dispatchEvent(new StorageEvent('storage', { key: null }));
    expect(useFavoriteStore.getState().itemsMap.size).toBe(0);
    expect(useConsultationStore.getState().items).toHaveLength(0);
  });

  it('survives a full mirror without leaving deleted questions in a stale backup', () => {
    useConsultationStore.getState().save([question]);
    const set = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key: string, value: string) {
      if (key === questions + '.mirror') throw new DOMException('Full', 'QuotaExceededError');
      set.call(this, key, value);
    });
    useConsultationStore.getState().clear();
    expect(storageWarning()).toBe(true);
    expect(localStorage.getItem(questions + '.mirror')).toBeNull();
    expect(localStorage.getItem(questions)).not.toContain('첫 원');
  });
});
