import { createJSONStorage, type StateStorage } from 'zustand/middleware';
import { validSchoolId } from '@/lib/share/comparisonLink';

export const collectionKeys = {
  favorites: 'kindergarten-favorites:v1',
  compare: 'kindergarten-compare',
  questions: 'kindergarten-questions:v1',
} as const;

const failures = new Set<string>();
const observers = new Set<() => void>();

export function storageWarning() { return failures.size > 0; }
export function subscribeToStorage(listener: () => void) {
  observers.add(listener);
  return () => { observers.delete(listener); };
}

function flag(key: string, failed: boolean) {
  if (failed === failures.has(key)) return;
  if (failed) failures.add(key); else failures.delete(key);
  observers.forEach(notify => notify());
}

function text(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

// Validate the entire collection before allowing it to replace the working copy.
// Whitelist data fields so restored objects cannot overwrite store actions or
// bring back old distances, location coordinates, or pending replacements.
function decode(name: string, raw: string): string | null {
  try {
    const payload = JSON.parse(raw);
    const state = payload?.state;
    if (!Array.isArray(state?.items) || (payload.version ?? 0) !== 0) return null;
    if (name === collectionKeys.compare && state.items.length > 3) return null;
    const seen = new Set<string>();
    const items = [];
    for (const entry of state.items) {
      if (!entry || !text(entry.kindercode) || !validSchoolId(entry.kindercode)) return null;
      const { kindercode, name: schoolName, address } = entry;
      const key = name === collectionKeys.questions ? entry.id : kindercode;
      if (seen.has(key)) return null;
      seen.add(key);
      if (name === collectionKeys.questions) {
        const { id, school, text: question, done } = entry;
        if (!text(id) || !id.startsWith(kindercode + '/') || id.length <= kindercode.length + 1 ||
            !text(school) || !text(question) || typeof done !== 'boolean') return null;
        items.push({ id, kindercode, school, text: question, done });
      } else if (name === collectionKeys.favorites) {
        const { type, addedAt } = entry;
        if (!text(schoolName) || typeof address !== 'string' ||
            !['public', 'private', 'home'].includes(type) || !Number.isFinite(addedAt)) return null;
        items.push({ kindercode, name: schoolName, type, address, addedAt });
      } else if (name === collectionKeys.compare) {
        if (!text(schoolName) || (address !== undefined && typeof address !== 'string')) return null;
        items.push({ kindercode, name: schoolName, address: address ?? '' });
      } else return null;
    }
    if (name === collectionKeys.questions) {
      if (state.hideResume !== undefined && typeof state.hideResume !== 'boolean') return null;
      return JSON.stringify({ state: { items, hideResume: state.hideResume === true }, version: 0 });
    }
    return JSON.stringify({ state: { items }, version: 0 });
  } catch { return null; }
}

// Keep the current value only. A missing primary record represents deletion.
export const localCollections: StateStorage = {
  getItem(name) {
    if (typeof window === 'undefined') return null;
    const mirror = name + '.mirror';
    try {
      const primary = localStorage.getItem(name);
      if (primary === null) {
        localStorage.removeItem(mirror);
        flag(name, false);
        return null;
      }
      const last = localStorage.getItem(mirror);
      const clean = decode(name, primary) ?? (last && decode(name, last));
      if (clean) {
        try {
          if (primary !== clean) localStorage.setItem(name, clean);
          if (last !== clean) localStorage.setItem(mirror, clean);
          flag(name, false);
        } catch { flag(name, true); }
        return clean;
      }
      flag(name, true);
    } catch { flag(name, true); }
    return null;
  },
  setItem(name, value) {
    if (typeof window === 'undefined') return;
    const clean = decode(name, value);
    if (!clean) { flag(name, true); return; }
    const mirror = name + '.mirror';
    try {
      localStorage.setItem(name, clean);
      try { localStorage.setItem(mirror, clean); }
      catch { localStorage.removeItem(mirror); flag(name, true); return; }
      flag(name, false);
    } catch { flag(name, true); }
  },
  removeItem(name) {
    if (typeof window === 'undefined') return;
    try {
      localStorage.removeItem(name);
      localStorage.removeItem(name + '.mirror');
      flag(name, false);
    } catch { flag(name, true); }
  },
};

export function collectionStorage<T>() {
  return createJSONStorage<T>(() => localCollections);
}
