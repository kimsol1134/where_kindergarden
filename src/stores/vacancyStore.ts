import { isExpired, validateVacancySnapshot } from '@/lib/vacancy/presentation';
import { create } from 'zustand';
import type { VacancyDataset, VacancySummary } from '@/types';

const REMOTE_VACANCY_URL = 'https://where-kindergarden.vercel.app/data/vacancy.json';
const LOCAL_VACANCY_URL = '/data/vacancy.json';
const REQUEST_TIMEOUT_MS = 5000;
const HOUR = 3_600_000;

export function vacancyRecheckAt(data: VacancyDataset | null, checked: number, failed: boolean): number {
  let next = checked + (failed ? 0.25 : 6) * HOUR;
  const earlier = (at: number) => { if (at > checked) next = Math.min(next, at); };
  if (data?.availability?.nextOpensOn) earlier(Date.parse(data.availability.nextOpensOn + 'T00:00:00+09:00'));
  if (data?.publicationPeriod) {
    earlier(Date.parse(data.publicationPeriod.closesOn + 'T00:00:00+09:00') + 24 * HOUR);
    earlier(Date.parse(data.version) + 72 * HOUR + 1);
  }
  return next;
}

function newerOrSame(previous: VacancyDataset | null, next: VacancyDataset) {
  if (!previous) return true;
  const delta = Date.parse(next.version) - Date.parse(previous.version);
  // A closure and the immediately preceding live file can share an observation timestamp.
  return delta > 0 || (delta === 0 && (!previous.availability || !!next.availability));
}

interface VacancyState {
  data: VacancyDataset | null;
  checkedAt: number | null;
  isLoaded: boolean;
  isLoading: boolean;
  error: string | null;
  loadPromise: Promise<void> | null;
}

interface VacancyActions {
  loadData: (refresh?: boolean) => Promise<void>;
  getByKindergartenId: (kindergartenId: string) => VacancySummary | null;
  getCountByKindergartenId: (kindergartenId: string) => number;
  hasOfficialVacancy: (kindergartenId: string) => boolean;
}

const initialState: VacancyState = {
  data: null,
  checkedAt: null,
  isLoaded: false,
  isLoading: false,
  error: null,
  loadPromise: null,
};

async function fetchVacancyDataset(url: string, useNoStore: boolean): Promise<VacancyDataset> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      signal: controller.signal,
      cache: useNoStore ? 'no-store' : 'default',
    });

    if (!response.ok) {
      throw new Error(`공식 결원 데이터 로드 실패: ${response.status}`);
    }

    return validateVacancySnapshot(await response.json() as VacancyDataset);
  } finally {
    clearTimeout(timeoutId);
  }
}

export const useVacancyStore = create<VacancyState & VacancyActions>((set, get) => ({
  ...initialState,

  loadData: async (refresh = false) => {
    const { isLoaded, isLoading, loadPromise, data, checkedAt, error } = get();
    if (isLoading && loadPromise) return loadPromise;
    const instant = Date.now();
    if (!refresh && isLoaded && checkedAt !== null && instant >= checkedAt &&
        instant < vacancyRecheckAt(data, checkedAt, !!error)) return;

    const promise = (async () => {
      try {
        let next = await fetchVacancyDataset(REMOTE_VACANCY_URL, true).catch(() => null);
        if (!next || !newerOrSame(data, next)) next = await fetchVacancyDataset(LOCAL_VACANCY_URL, false);
        if (!newerOrSame(data, next)) throw new Error('이전 결원 자료는 사용하지 않습니다. 원에 문의해 주세요.');
        set({ data: next, isLoaded: true, isLoading: false, checkedAt: Date.now(), error: null, loadPromise: null });
      } catch (reason) {
        const message = reason instanceof Error ? reason.message : '공식 결원 데이터 로드 중 오류가 발생했습니다.';
        set({ error: message, checkedAt: Date.now(), isLoading: false, loadPromise: null });
      }
    })();

    set({ isLoading: true, error: null, loadPromise: promise });
    return promise;
  },

  getByKindergartenId: (kindergartenId) => {
    const { data } = get();
    if (!data || data.availability || isExpired(data)) {
      return null;
    }

    return data.items[kindergartenId] ?? null;
  },

  getCountByKindergartenId: (kindergartenId) => {
    const item = get().getByKindergartenId(kindergartenId);
    return item?.vacancyCount ?? 0;
  },

  hasOfficialVacancy: (kindergartenId) => {
    return get().getCountByKindergartenId(kindergartenId) > 0;
  },
}));

/** Only watch a dataset a real feature requested. No requests on unrelated pages. */
export function connectVacancyUpdates() {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const schedule = () => {
    clearTimeout(timer);
    const { data, isLoading, checkedAt, error, loadData } = useVacancyStore.getState();
    if (isLoading || checkedAt === null || document.visibilityState === 'hidden') return;
    const now = Date.now();
    const delay = now < checkedAt ? 0 : Math.max(0, vacancyRecheckAt(data, checkedAt, !!error) - now);
    if (!delay) { void loadData(true); return; }
    timer = setTimeout(schedule, delay);
  };
  const retry = () => {
    const { error, loadData } = useVacancyStore.getState();
    if (error && document.visibilityState !== 'hidden') void loadData(true);
    else schedule();
  };
  const unsubscribe = useVacancyStore.subscribe(schedule);
  document.addEventListener('visibilitychange', schedule);
  window.addEventListener('pageshow', schedule);
  window.addEventListener('online', retry);
  schedule();
  return () => {
    clearTimeout(timer);
    unsubscribe();
    document.removeEventListener('visibilitychange', schedule);
    window.removeEventListener('pageshow', schedule);
    window.removeEventListener('online', retry);
  };
}
