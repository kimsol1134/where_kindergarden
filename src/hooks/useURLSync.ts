'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useKindergartenStore } from '@/stores/kindergartenStore';
import { useUIStore } from '@/stores/uiStore';
import { measureWeb } from '@/lib/web-milestones';
import { useSearchParams, usePathname } from 'next/navigation';
import { useSearchStore } from '@/stores/searchStore';
import { RADIUS_DEFAULT, RADIUS_MAX, RADIUS_MIN } from '@/types';
import { validSchoolId } from '@/lib/share/comparisonLink';

/** Read legacy coordinates once. New URLs contain only non-location display preferences. */
export function useURLSync() {
  const params = useSearchParams();
  const pathname = usePathname();
  const initialized = useRef(false);
  const [entry] = useState(() => {
    const schools = params.getAll('school');
    const id = schools.length === 1 && !params.has('q') && validSchoolId(schools[0]) ? schools[0] : null;
    return { requested: schools.length > 0, id, installed: params.get('source') === 'installed' };
  });
  const pendingIntent = useRef<number | null>(null);
  const loaded = useKindergartenStore(state => state.isLoaded);
  const { filters, sortBy, viewMode } = useSearchStore();
  const updateURL = useCallback(() => {
    const current = useSearchStore.getState();
    const safe = new URLSearchParams();
    if (current.filters.radius !== RADIUS_DEFAULT) safe.set('radius', String(current.filters.radius));
    if (current.filters.type !== 'all') safe.set('type', current.filters.type);
    if (current.sortBy !== 'distance') safe.set('sort', current.sortBy);
    if (current.viewMode !== 'split') safe.set('view', current.viewMode);
    const target = safe.size ? pathname + '?' + safe.toString() : pathname;
    if (window.location.pathname + window.location.search + window.location.hash !== target) {
      window.history.replaceState(null, '', target);
    }
  }, [pathname]);

  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;
    const store = useSearchStore.getState();
    const lat = params.get('lat')?.trim();
    const lng = params.get('lng')?.trim();
    if (!entry.requested && lat && lng && Math.abs(Number(lat)) <= 90 && Math.abs(Number(lng)) <= 180) {
      store.setLocation({ lat: Number(lat), lng: Number(lng) }, params.get('address')?.slice(0, 120) || '링크에서 선택한 곳');
    } else if (!store.location) {
      store.setLocation({ lat: 37.5665, lng: 126.978 }, '기본 지역 · 서울시청');
    }
    const radius = Number(params.get('radius'));
    if (Number.isInteger(radius) && radius >= RADIUS_MIN && radius <= RADIUS_MAX) store.setRadius(radius);
    const type = params.get('type');
    if (type === 'public' || type === 'private' || type === 'all') store.setType(type);
    const sort = params.get('sort');
    if (sort === 'distance' || sort === 'areaPerChild' || sort === 'capacity') store.setSortBy(sort);
    const view = params.get('view');
    if (view === 'map' || view === 'list' || view === 'split') store.setViewMode(view);
    const selected = params.get('selected');
    if (!entry.requested && selected && validSchoolId(selected)) store.setSelectedId(selected);
    if (entry.requested) pendingIntent.current = store.beginLocationIntent();
  }, [params, entry]);

  useEffect(() => {
    if (!loaded || pendingIntent.current === null) return;
    const store = useSearchStore.getState();
    const intent = pendingIntent.current;
    pendingIntent.current = null;
    if (store.locationIntent !== intent) return;
    const row = entry.id && useKindergartenStore.getState().getByKindercode(entry.id);
    if (!row) {
      useUIStore.getState().showToast('이 링크의 유치원을 찾을 수 없어요. 이름으로 검색해 주세요.', 'error');
      return;
    }
    store.setLocation({ lat: row.lat, lng: row.lng }, row.name);
    store.setDetailId(row.kindercode, 'school_page');
  }, [entry, loaded]);

  useEffect(() => {
    if (!loaded) return;
    const source = entry.requested ? 'school_page' : entry.installed ? 'installed' : 'search';
    const timer = window.setTimeout(() => measureWeb({ name: 'Search Ready', source }), 0);
    return () => clearTimeout(timer);
  }, [entry, loaded]);

  useEffect(() => {
    updateURL();
  }, [filters.radius, filters.type, sortBy, viewMode, updateURL]);

  const getSearchMode = useCallback(() => {
    if (entry.requested) return null;
    const mode = params.get('mode');
    return mode === 'location' || mode === 'address' ? mode : null;
  }, [params, entry]);
  return { updateURL, getSearchMode };
}
