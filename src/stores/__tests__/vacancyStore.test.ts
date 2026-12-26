import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { connectVacancyUpdates, useVacancyStore, vacancyRecheckAt } from '../vacancyStore';
import type { VacancyDataset } from '@/types';

const mockVacancyData: VacancyDataset = {
  version: '2026-03-17T00:00:00.000Z',
  source: 'https://www.go-firstschool.go.kr/PAMS_SS',
  aidYear: '2026',
  publicationPeriod: { opensOn: '2026-03-03', closesOn: '2026-10-08',
    source: 'https://www.go-firstschool.go.kr/PAMS_SS/selectHm10mGridList.do' },
  quality: {
    status: 'complete', regionsFailed: 0, regionsRequested: 261, regionsSucceeded: 261, listCompleteness: 1,
    detailCoverage: 1, detailRequested: 1, detailSucceeded: 1, detailFailed: 0, failures: [],
    startedAt: '2026-03-16T23:50:00Z', completedAt: '2026-03-17T00:00:00.000Z',
  },
  totalCount: 2,
  positiveCount: 1,
  items: {
    K001: {
      kindercode: 'K001',
      aidYear: '2026',
      vacancyCount: 3,
      updatedAt: '2026-03-17',
      preschCd: 'P001',
      upperEduOfficeCd: 'U001',
      eduOfficeCd: 'E001',
      foundType: '사립',
      name: '강남유치원',
      address: '서울특별시 강남구',
      phone: '02-111-1111',
      detail: [{ rowNo: 1, age: '5세', course: '교육과정', vacancyCount: 3 }],
    },
    K002: {
      kindercode: 'K002',
      aidYear: '2026',
      vacancyCount: 0,
      updatedAt: null,
      preschCd: null,
      upperEduOfficeCd: null,
      eduOfficeCd: null,
      foundType: '국공립',
      name: '도곡유치원',
      address: '서울특별시 강남구',
      phone: null,
      detail: [],
    },
  },
};

describe('useVacancyStore', () => {
  afterEach(() => { vi.useRealTimers(); });
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-03-17T08:00:00Z'));
    useVacancyStore.setState({
      data: null,
      checkedAt: null,
      isLoaded: false,
      isLoading: false,
      error: null,
      loadPromise: null,
    });
    vi.restoreAllMocks();
  });

  describe('loadData', () => {
    it('should load remote vacancy data first', async () => {
      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
        ok: true,
        json: async () => mockVacancyData,
      } as Response);

      await useVacancyStore.getState().loadData();

      const state = useVacancyStore.getState();
      expect(fetchSpy).toHaveBeenCalledTimes(1);
      expect(state.isLoaded).toBe(true);
      expect(state.data?.totalCount).toBe(2);
    });

    it('should fall back to bundled data when remote fetch fails', async () => {
      vi.spyOn(globalThis, 'fetch')
        .mockResolvedValueOnce({ ok: false, status: 500 } as Response)
        .mockResolvedValueOnce({
          ok: true,
          json: async () => mockVacancyData,
        } as Response);

      await useVacancyStore.getState().loadData();

      const state = useVacancyStore.getState();
      expect(state.isLoaded).toBe(true);
      expect(state.error).toBeNull();
      expect(state.data?.positiveCount).toBe(1);
    });

    it('should handle local fallback failure', async () => {
      vi.spyOn(globalThis, 'fetch')
        .mockResolvedValueOnce({ ok: false, status: 500 } as Response)
        .mockResolvedValueOnce({ ok: false, status: 404 } as Response);

      await useVacancyStore.getState().loadData();

      const state = useVacancyStore.getState();
      expect(state.isLoaded).toBe(false);
      expect(state.error).toBe('공식 결원 데이터 로드 실패: 404');
    });

    it('should deduplicate concurrent loads', async () => {
      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
        ok: true,
        json: async () => mockVacancyData,
      } as Response);

      const load1 = useVacancyStore.getState().loadData();
      const load2 = useVacancyStore.getState().loadData();

      await Promise.all([load1, load2]);

      expect(fetchSpy).toHaveBeenCalledTimes(1);
    });
  });

  it('rechecks an open page at KST midnight, hides expired results and removes listeners', async () => {
    vi.useRealTimers();
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-03-17T14:59:59.900Z'));
    const lastDay = { ...mockVacancyData, publicationPeriod: {
      ...mockVacancyData.publicationPeriod!, closesOn: '2026-03-17',
    } };
    const network = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true, json: async () => lastDay,
    } as Response);
    const stop = connectVacancyUpdates();
    try {
      expect(network).not.toHaveBeenCalled();
      await useVacancyStore.getState().loadData();
      expect(useVacancyStore.getState().hasOfficialVacancy('K001')).toBe(true);
      document.dispatchEvent(new Event('visibilitychange'));
      await vi.advanceTimersByTimeAsync(99);
      expect(network).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(1);
      expect(network).toHaveBeenCalledTimes(2);
      expect(useVacancyStore.getState().getByKindergartenId('K001')).toBeNull();
      expect(vacancyRecheckAt(lastDay, Date.now(), false)).toBe(Date.now() + 6 * 3_600_000);
    } finally { stop(); }
    await vi.advanceTimersByTimeAsync(7 * 3_600_000);
    window.dispatchEvent(new Event('pageshow'));
    expect(network).toHaveBeenCalledTimes(2);
  });

  it('does not let a remote or local active file replace an equally dated closure', async () => {
    const closed: VacancyDataset = {
      ...mockVacancyData, availability: {
        status: 'outside_publication_period', nextOpensOn: '2027-03-02', closedAfter: '2026-03-17',
        scheduleSource: 'source', archivePath: 'archive', archiveSha256: 'test',
      },
      publicationPeriod: undefined, quality: undefined, totalCount: 0, positiveCount: 0, items: {},
    };
    useVacancyStore.setState({ data: closed, isLoaded: true, checkedAt: Date.now() });
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: true, json: async () => mockVacancyData } as Response);
    await useVacancyStore.getState().loadData(true);
    expect(useVacancyStore.getState().data).toBe(closed);
    expect(useVacancyStore.getState().getByKindergartenId('K001')).toBeNull();
    expect(useVacancyStore.getState().error).toContain('이전 결원 자료');
  });

  it('schedules an expiry just over 72 hours and attempts recovery when connectivity returns', async () => {
    const edge = Date.parse(mockVacancyData.version) + 72 * 3_600_000;
    expect(vacancyRecheckAt(mockVacancyData, edge - 60_000, false)).toBe(edge + 1);
    const network = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({ ok: false, status: 500 } as Response)
      .mockResolvedValueOnce({ ok: false, status: 503 } as Response)
      .mockResolvedValueOnce({ ok: true, json: async () => mockVacancyData } as Response);
    const stop = connectVacancyUpdates();
    try {
      await useVacancyStore.getState().loadData();
      expect(useVacancyStore.getState().error).toContain('503');
      window.dispatchEvent(new Event('online'));
      await useVacancyStore.getState().loadPromise;
      expect(network).toHaveBeenCalledTimes(3);
      expect(useVacancyStore.getState().error).toBeNull();
      expect(useVacancyStore.getState().hasOfficialVacancy('K001')).toBe(true);
    } finally { stop(); }
  });

  describe('getters', () => {
    beforeEach(() => {
      useVacancyStore.setState({
        data: mockVacancyData,
        isLoaded: true,
        isLoading: false,
        error: null,
        loadPromise: null,
      });
    });

    it('should return summary by kindergarten id', () => {
      expect(useVacancyStore.getState().getByKindergartenId('K001')?.vacancyCount).toBe(3);
      expect(useVacancyStore.getState().getByKindergartenId('missing')).toBeNull();
    });

    it('should return count by kindergarten id', () => {
      expect(useVacancyStore.getState().getCountByKindergartenId('K001')).toBe(3);
      expect(useVacancyStore.getState().getCountByKindergartenId('K002')).toBe(0);
      expect(useVacancyStore.getState().getCountByKindergartenId('missing')).toBe(0);
    });

    it('should distinguish official vacancy from registered zero', () => {
      expect(useVacancyStore.getState().hasOfficialVacancy('K001')).toBe(true);
      expect(useVacancyStore.getState().hasOfficialVacancy('K002')).toBe(false);
    });
  });
});
