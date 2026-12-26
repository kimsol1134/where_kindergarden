'use client';

import { useCallback, useEffect, useRef } from 'react';
import { useSearchParams, usePathname } from 'next/navigation';
import { useSearchStore } from '@/stores/searchStore';
import { RADIUS_DEFAULT, RADIUS_MAX, RADIUS_MIN } from '@/types';
import { validSchoolId } from '@/lib/share/comparisonLink';

/** Read legacy coordinates once. New URLs contain only non-location display preferences. */
export function useURLSync() {
  const params = useSearchParams();
  const pathname = usePathname();
  const initialized = useRef(false);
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
    if (lat && lng && Math.abs(Number(lat)) <= 90 && Math.abs(Number(lng)) <= 180) {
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
    if (selected && validSchoolId(selected)) store.setSelectedId(selected);
  }, [params]);

  useEffect(() => {
    updateURL();
  }, [filters.radius, filters.type, sortBy, viewMode, updateURL]);

  const getSearchMode = useCallback(() => {
    const mode = params.get('mode');
    return mode === 'location' || mode === 'address' ? mode : null;
  }, [params]);
  return { updateURL, getSearchMode };
}
