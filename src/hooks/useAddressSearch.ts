'use client';

import { useState, useCallback, useMemo, useEffect, useRef } from 'react';
import type { GeocodeResult } from '@/types';
import { useKindergartenStore } from '@/stores/kindergartenStore';
import { useSearchStore } from '@/stores/searchStore';
import { searchAddressWithKakaoSDK, isKakaoServicesLoaded } from '@/lib/kakaoServices';
import { isComposing, normalizeKeyword, suggestSchools, type KindergartenSearchResult } from '@/lib/search/schools';

export type { KindergartenSearchResult };

interface AddressSearchOptions {
  debounceMs?: number;
  minQueryLength?: number;
}

type AddressState = {
  query: string;
  suggestions: GeocodeResult[];
  selectedAddress: GeocodeResult | null;
  isLoading: boolean;
  error: string | null;
  isOpen: boolean;
  composing: boolean;
  revision: number;
};

const empty: AddressState = {
  query: '', suggestions: [], selectedAddress: null, isLoading: false, error: null, isOpen: false, composing: false, revision: 0,
};

/** Local results never wait for the SDK. Close, composition and selection invalidate all in-flight callbacks. */
export function useAddressSearch({ debounceMs = 300, minQueryLength = 2 }: AddressSearchOptions = {}) {
  const [state, setState] = useState(empty);
  const generation = useRef(0);
  const rows = useKindergartenStore(s => s.allData);
  const loadData = useKindergartenStore(s => s.loadData);
  const center = useSearchStore(s => s.location);
  const radius = useSearchStore(s => s.filters.radius);
  const query = state.query.trim();
  useEffect(() => { void loadData(); }, [loadData]);

  const kindergartenSuggestions = useMemo(() => {
    if (!state.isOpen || normalizeKeyword(query).length < minQueryLength) return [];
    return suggestSchools(rows, query, center, radius);
  }, [rows, center, radius, query, minQueryLength, state.isOpen]);

  useEffect(() => {
    if (!state.isOpen || state.composing || query.length < minQueryLength || isComposing(query)) return;
    const revision = ++generation.current;
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const suggestions = isKakaoServicesLoaded() ? await searchAddressWithKakaoSDK(query) : [];
        if (active && generation.current === revision) {
          setState(old => ({ ...old, suggestions, isLoading: false }));
        }
      } catch {
        if (active && generation.current === revision) {
          setState(old => ({ ...old, suggestions: [], isLoading: false, error: '주소를 찾지 못했어요. 유치원명으로 검색할 수 있어요.' }));
        }
      }
    }, debounceMs);
    return () => { active = false; clearTimeout(timer); };
  }, [query, debounceMs, minQueryLength, state.isOpen, state.composing, state.revision]);

  const setQuery = useCallback((value: string, composing = false) => {
    ++generation.current;
    const shouldSearch = value.trim().length >= minQueryLength;
    setState({ ...empty, revision: generation.current, query: value, isOpen: shouldSearch, composing,
      isLoading: shouldSearch && !composing && !isComposing(value) });
  }, [minQueryLength]);

  const selectAddress = useCallback((address: GeocodeResult) => {
    ++generation.current;
    setState({ ...empty, selectedAddress: address, query: address.placeName || address.address });
  }, []);
  const selectKindergarten = useCallback((school: KindergartenSearchResult) => {
    ++generation.current;
    setState({ ...empty, query: school.name });
  }, []);
  const clearSelection = useCallback(() => {
    ++generation.current;
    setState(empty);
  }, []);
  const setOpen = useCallback((isOpen: boolean) => {
    if (!isOpen) ++generation.current;
    setState(old => ({ ...old, isOpen, isLoading: isOpen && old.isLoading }));
  }, []);
  const clearError = useCallback(() => setState(old => ({ ...old, error: null })), []);

  return { ...state, kindergartenSuggestions, setQuery, selectAddress, selectKindergarten, clearSelection, setOpen, clearError };
}
