import { createJSONStorage, type StateStorage } from 'zustand/middleware';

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

function valid(value: string): boolean {
  try {
    const payload = JSON.parse(value);
    return Array.isArray(payload?.state?.items) && payload.state.items.every((entry: unknown) =>
      entry && typeof entry === 'object' && 'kindercode' in entry && typeof entry.kindercode === 'string' && !!entry.kindercode);
  } catch { return false; }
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
        return null;
      }
      if (valid(primary)) {
        if (localStorage.getItem(mirror) !== primary) {
          try { localStorage.setItem(mirror, primary); } catch { flag(name, true); }
        }
        return primary;
      }
      const last = localStorage.getItem(mirror);
      if (last && valid(last)) {
        try { localStorage.setItem(name, last); } catch { flag(name, true); }
        return last;
      }
      flag(name, true);
    } catch { flag(name, true); }
    return null;
  },
  setItem(name, value) {
    if (typeof window === 'undefined') return;
    const mirror = name + '.mirror';
    try {
      localStorage.setItem(name, value);
      try { localStorage.setItem(mirror, value); }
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
