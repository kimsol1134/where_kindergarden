import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { KindergartenDetailPanel } from '../KindergartenDetailPanel';
import {
  useCompareStore,
  useFavoriteStore,
  useReviewStore,
  useVacancyStore,
} from '@/stores';
import type { Kindergarten, VacancySummary } from '@/types';

vi.mock('@/components/review/ReviewLinkList', () => ({
  ReviewLinkList: () => <div>review list</div>,
}));

vi.mock('@/components/review/ReviewPreview', () => ({
  ReviewPreview: () => <div>review preview</div>,
}));

const mockKindergarten: Kindergarten = {
  kindercode: 'K001',
  name: '강남유치원',
  type: 'private',
  address: '서울특별시 강남구 언주로 123',
  lat: 37.5,
  lng: 127.0,
  distance: 0.4,
  sidoCode: '11',
  sigunguCode: '11680',
  capacity: 120,
  currentCount: 100,
  classCountAge3: 1,
  classCountAge4: 1,
  classCountAge5: 1,
  capacityAge3: 20,
  capacityAge4: 20,
  capacityAge5: 20,
  currentAge3: 18,
  currentAge4: 17,
  currentAge5: 16,
  classCountMix: 0,
  capacityMix: 0,
  currentMix: 0,
  capacitySpecial: 0,
  currentSpecial: 0,
  hasBus: true,
  busCount: 2,
  mealType: 'direct',
  hasAfterSchool: true,
  establishDate: '20150301',
  areaPerChild: 5.2,
  hasPlayground: true,
  buildingYear: 2018,
  floorInfo: '지상 2층',
  classroomArea: 120,
  indoorPlaygroundArea: 20,
  outdoorPlaygroundArea: 40,
  teacherCount: 10,
  seniorTeacherCount: 1,
  cctvCount: 8,
  phone: '02-111-2222',
  homepage: null,
  operationHours: '09:00~17:00',
};

function seedVacancyStore(summary: VacancySummary | null): void {
  useVacancyStore.setState({
    ...useVacancyStore.getState(),
    data: null,
    isLoaded: true,
    isLoading: false,
    error: null,
    loadPromise: null,
    loadData: vi.fn().mockResolvedValue(undefined),
    getByKindergartenId: () => summary,
    getCountByKindergartenId: () => summary?.vacancyCount ?? 0,
    hasOfficialVacancy: () => (summary?.vacancyCount ?? 0) > 0,
  });
}

describe('KindergartenDetailPanel', () => {
  beforeEach(() => {
    useCompareStore.setState({ items: [], itemsMap: new Map() });
    useFavoriteStore.setState({ items: [], itemsMap: new Map() });
    useReviewStore.setState({
      ...useReviewStore.getState(),
      data: null,
      isLoaded: true,
      isLoading: false,
      error: null,
      loadPromise: null,
      getCountByKindergartenId: () => 0,
    });
  });

  it('separates tenure from rank and treats missing facilities and operating data as uncertain', () => {
    seedVacancyStore(null);
    render(
      <KindergartenDetailPanel
        kindergarten={{ ...mockKindergarten, teacherCount: 4, seniorTeacherCount: 6, hasBus: false, busCount: 0,
          mealType: 'none', indoorPlaygroundArea: 21, outdoorPlaygroundArea: 0, hasPlayground: false }}
        onClose={() => undefined}
        onCompareToggle={() => undefined}
        isInCompare={false}
        canAddToCompare
      />
    );
    expect(screen.getByText('직위별 교사 수 합계').parentElement).toHaveTextContent('4명');
    expect(screen.getByText('이 원에서 4년 이상 근무한 교사').parentElement).toHaveTextContent('6명');
    expect(screen.getByText('실내체육장').parentElement).toHaveTextContent('21.0 ㎡');
    expect(screen.getByText('실외놀이터 면적').parentElement).toHaveTextContent('확인 필요');
    expect(screen.getAllByText(/운영 표기 없음/).length).toBeGreaterThan(0);
    expect(screen.queryByText(/부장교사|정교사|교사 자격|미운영/)).not.toBeInTheDocument();
  });

  it('should render positive official vacancy details', () => {
    seedVacancyStore({
      kindercode: 'K001',
      aidYear: '2026',
      vacancyCount: 4,
      updatedAt: '2026-03-17',
      preschCd: 'P001',
      upperEduOfficeCd: 'U001',
      eduOfficeCd: 'E001',
      foundType: '사립',
      name: '강남유치원',
      address: '서울특별시 강남구 언주로 123',
      phone: '02-111-2222',
      detail: [{ rowNo: 1, age: '3세', course: '교육과정+방과후과정', vacancyCount: 4 }],
    });

    render(
      <KindergartenDetailPanel
        kindergarten={mockKindergarten}
        onClose={() => undefined}
        onCompareToggle={() => undefined}
        isInCompare={false}
        canAddToCompare
      />
    );

    expect(screen.getByText('공식 결원정보')).toBeInTheDocument();
    expect(screen.getByText('총 결원 4명')).toBeInTheDocument();
    expect(screen.getByText('3세')).toBeInTheDocument();
    expect(screen.getByText('교육과정+방과후과정')).toBeInTheDocument();
  });

  it('does not describe enrollment as availability when enrollment exceeds the disclosed capacity', () => {
    seedVacancyStore(null);
    render(<KindergartenDetailPanel
      kindergarten={{ ...mockKindergarten, currentCount: 124 }}
      onClose={() => undefined}
      onCompareToggle={() => undefined}
      isInCompare={false}
      canAddToCompare
    />);
    expect(screen.getByText('공시 현원이 정원보다 4명 많아요.')).toBeInTheDocument();
    expect(screen.getByText('현재 모집 여부는 원에 확인하세요.')).toBeInTheDocument();
    expect(screen.queryByText('모집 현황')).not.toBeInTheDocument();
  });

  it('renders mixed and special groups as text with explicit class and staffing denominators', () => {
    seedVacancyStore(null);
    render(<KindergartenDetailPanel
      kindergarten={{ ...mockKindergarten, currentCount: 60, currentMix: 6, currentSpecial: 3,
        classCountMix: 1, capacityMix: 10, capacitySpecial: 5, authorizedCapacity: 120 }}
      onClose={() => undefined} onCompareToggle={() => undefined} isInCompare={false} canAddToCompare
    />);
    expect(screen.getByText('인가 총정원 120명 · 학급별 정원 합계 75명')).toBeVisible();
    expect(screen.getByText('학급 합계').parentElement).toHaveTextContent('4학급');
    expect(screen.getByText('총 원아').parentElement).toHaveTextContent('60명');
    expect(screen.getByText('연령별·혼합 학급당 원아 수').parentElement).toHaveTextContent('14.3명');
    expect(screen.getByText('직위별 교사 1인당 원아 수').parentElement).toHaveTextContent('6명');
    expect(screen.getByText(/학급 수와 학급당 원아 수에는 특수학급/)).toBeVisible();
    expect(screen.getByText('5.0%')).toBeVisible();
  });

  it('withholds inconsistent percentages and handles missing capacity without making up a denominator', () => {
    seedVacancyStore(null);
    render(<KindergartenDetailPanel
      kindergarten={{ ...mockKindergarten, capacity: 0, teacherCount: 0 }}
      onClose={() => undefined} onCompareToggle={() => undefined} isInCompare={false} canAddToCompare
    />);
    expect(screen.getByText('세부 수치와 합계를 확인해야 해요.')).toBeVisible();
    expect(screen.queryByText('기준 정원 대비 현원')).not.toBeInTheDocument();
    expect(screen.getByText('교사 수와 교사당 원아 수 확인 필요')).toBeVisible();
  });

  it('should render registered zero state', () => {
    seedVacancyStore({
      kindercode: 'K001',
      aidYear: '2026',
      vacancyCount: 0,
      updatedAt: '2026-03-17',
      preschCd: null,
      upperEduOfficeCd: null,
      eduOfficeCd: null,
      foundType: '사립',
      name: '강남유치원',
      address: '서울특별시 강남구 언주로 123',
      phone: '02-111-2222',
      detail: [],
    });

    render(
      <KindergartenDetailPanel
        kindergarten={mockKindergarten}
        onClose={() => undefined}
        onCompareToggle={() => undefined}
        isInCompare={false}
        canAddToCompare
      />
    );

    expect(screen.getByText('공시 결원 0명')).toBeInTheDocument();
    expect(screen.getByText('최종 변경일 2026.03.17')).toBeInTheDocument();
  });

  it('shows the official reopening date during a scheduled closure', () => {
    seedVacancyStore(null);
    useVacancyStore.setState({ data: {
      version: '2026-10-08T02:43:54Z',
      source: 'https://www.go-firstschool.go.kr/PAMS_SS',
      aidYear: '2026', totalCount: 0, positiveCount: 0, items: {},
      availability: {
        status: 'outside_publication_period', closedAfter: '2026-10-08', nextOpensOn: '2027-03-02',
        scheduleSource: 'https://www.gbe.kr/', archivePath: '/data/archive/vacancy-2026.json', archiveSha256: 'test',
      },
    } });
    render(<KindergartenDetailPanel kindergarten={mockKindergarten} onClose={() => undefined}
      onCompareToggle={() => undefined} isInCompare={false} canAddToCompare />);
    expect(screen.getByText(/2027-03-02/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /유보통합포털/ })).toHaveAttribute('href', 'https://enter.childinfo.go.kr/');
    expect(screen.queryByText('공시 결원 0명')).not.toBeInTheDocument();
  });

  it('should render unregistered state', () => {
    seedVacancyStore(null);

    render(
      <KindergartenDetailPanel
        kindergarten={mockKindergarten}
        onClose={() => undefined}
        onCompareToggle={() => undefined}
        isInCompare={false}
        canAddToCompare
      />
    );

    expect(screen.getByText('공식 결원 등록 정보가 없습니다.')).toBeInTheDocument();
  });

  it('renders at the document body, focuses the close action, and closes on Escape', async () => {
    seedVacancyStore(null);
    const onClose = vi.fn();

    render(
      <div className="transform">
        <KindergartenDetailPanel
          kindergarten={mockKindergarten}
          onClose={onClose}
          onCompareToggle={() => undefined}
          isInCompare={false}
          canAddToCompare
        />
      </div>
    );

    const dialog = await screen.findByRole('dialog', { name: '강남유치원 상세 정보' });
    const closeButton = screen.getByRole('button', { name: '상세 정보 닫기' });

    expect(dialog.parentElement).toBe(document.body);
    await waitFor(() => expect(closeButton).toHaveFocus());

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledOnce();
  });
});
