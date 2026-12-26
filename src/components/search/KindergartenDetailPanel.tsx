'use client';

import { ConsultationButton } from './Consultation';
import { SchedulePicker } from './SchedulePicker';
import { UndoComparison } from '@/components/compare/ReplacementDialog';
import { DataSourceNote } from '@/components/DataSourceNote';
import { isExpired, koreanDay } from '@/lib/vacancy/presentation';
import Link from 'next/link';
import { measureWeb } from '@/lib/web-milestones';
import { useSearchStore } from '@/stores/searchStore';
import { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import X from 'lucide-react/dist/esm/icons/x';
import Phone from 'lucide-react/dist/esm/icons/phone';
import MapPin from 'lucide-react/dist/esm/icons/map-pin';
import Bus from 'lucide-react/dist/esm/icons/bus';
import Clock from 'lucide-react/dist/esm/icons/clock';
import Utensils from 'lucide-react/dist/esm/icons/utensils';
import Building from 'lucide-react/dist/esm/icons/building';
import Leaf from 'lucide-react/dist/esm/icons/leaf';
import Calendar from 'lucide-react/dist/esm/icons/calendar';
import Globe from 'lucide-react/dist/esm/icons/globe';
import Shield from 'lucide-react/dist/esm/icons/shield';
import Home from 'lucide-react/dist/esm/icons/home';
import SquareStack from 'lucide-react/dist/esm/icons/square-stack';
import ExternalLink from 'lucide-react/dist/esm/icons/external-link';
import Coins from 'lucide-react/dist/esm/icons/coins';
import Loader2 from 'lucide-react/dist/esm/icons/loader-2';
import Heart from 'lucide-react/dist/esm/icons/heart';
import Newspaper from 'lucide-react/dist/esm/icons/newspaper';
import UserCheck from 'lucide-react/dist/esm/icons/user-check';
import type { Kindergarten } from '@/types';
import { getKindergartenInfoUrl } from '@/lib/utils/kindergarten-url';
import { ChartErrorBoundary } from './ChartErrorBoundary';
import { useCompareStore, useFavoriteStore, useReviewStore, useVacancyStore } from '@/stores';
import { ReviewLinkList } from '@/components/review/ReviewLinkList';
import { ReviewPreview } from '@/components/review/ReviewPreview';
import { BodyPortal } from '@/components/common/BodyPortal';
import { useOverlayFocus } from '@/hooks/useOverlayFocus';

function ChartSkeleton() {
  return (
    <div className="flex flex-col items-center justify-center h-[200px]">
      <Loader2 className="w-6 h-6 animate-spin text-[var(--brand-ink-soft)]/60" />
      <span className="text-xs text-[var(--brand-ink-soft)]/60 mt-2">정보를 불러오는 중...</span>
    </div>
  );
}

const DonutChart = dynamic(
  () => import('./charts/DonutChart').then((mod) => ({ default: mod.DonutChart })),
  { ssr: false, loading: () => <ChartSkeleton /> }
);

const RatioBarChart = dynamic(
  () => import('./charts/RatioBarChart').then((mod) => ({ default: mod.RatioBarChart })),
  { ssr: false, loading: () => <ChartSkeleton /> }
);

const TYPE_STYLES = {
  public: { label: '국공립', className: 'text-[var(--brand-leaf)] bg-[rgba(78,169,109,0.06)]' },
  private: { label: '사립', className: 'text-indigo-600 bg-indigo-50' },
  home: { label: '가정', className: 'text-[var(--brand-ink-soft)] bg-[var(--brand-mist-strong)]' },
} as const;

const MEAL_LABELS = {
  direct: '직영',
  outsourced: '위탁',
  none: '미운영',
} as const;

interface KindergartenDetailPanelProps {
  kindergarten: Kindergarten;
  onClose: () => void;
  onCompareToggle: () => void;
  isInCompare: boolean;
  canAddToCompare: boolean;
}

function formatEstablishDate(dateStr: string): string {
  if (!dateStr || dateStr.length !== 8) return dateStr;
  const year = dateStr.substring(0, 4);
  const month = dateStr.substring(4, 6);
  const day = dateStr.substring(6, 8);
  return `${year}년 ${parseInt(month)}월 ${parseInt(day)}일`;
}

function formatVacancyUpdatedAt(dateStr: string | null): string | null {
  if (!dateStr) return null;
  return dateStr.replace(/-/g, '.');
}

function InfoRow({
  label,
  value,
  icon,
  valueClassName,
}: {
  label: string;
  value: string | number;
  icon?: React.ReactNode;
  valueClassName?: string;
}) {
  return (
    <div className="flex items-center justify-between py-2.5 border-b border-[rgba(203,188,174,0.12)] last:border-b-0">
      <span className="text-sm text-[var(--brand-ink-soft)] flex items-center gap-2">
        {icon}
        {label}
      </span>
      <span className={`text-sm font-medium ${valueClassName ?? 'text-[var(--brand-ink)]'}`}>
        {value}
      </span>
    </div>
  );
}

type DetailTab = 'info' | 'reviews';

export function KindergartenDetailPanel({
  kindergarten,
  onClose,
  onCompareToggle,
  isInCompare,
  canAddToCompare,
}: KindergartenDetailPanelProps) {
  const [activeTab, setActiveTab] = useState<DetailTab>('info');
  const [isMobilePresentation, setIsMobilePresentation] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const typeStyle = TYPE_STYLES[kindergarten.type];

  useEffect(() => {
    const source = useSearchStore.getState().detailSource;
    const timer = window.setTimeout(() => measureWeb({ name: 'Detail Opened', source }), 0);
    return () => clearTimeout(timer);
  }, [kindergarten.kindercode]);

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const mediaQuery = window.matchMedia('(max-width: 767px)');
    const updatePresentation = () => setIsMobilePresentation(mediaQuery.matches);
    updatePresentation();
    mediaQuery.addEventListener('change', updatePresentation);
    return () => mediaQuery.removeEventListener('change', updatePresentation);
  }, []);

  useOverlayFocus({
    active: true,
    containerRef: panelRef,
    initialFocusRef: closeButtonRef,
    onClose,
    trapFocus: isMobilePresentation,
  });

  // CompareFloatingBar가 표시되는지 확인 (비교함에 아이템이 있을 때)
  const compareItems = useCompareStore((state) => state.items);
  const hasCompareBar = compareItems.length > 0;

  // 후기 수
  const reviewCount = useReviewStore((state) => state.getCountByKindergartenId(kindergarten.kindercode));
  const {
    data: vacancyData,
    isLoaded: isVacancyLoaded,
    isLoading: isVacancyLoading,
    error: vacancyError,
    loadData: loadVacancyData,
    getByKindergartenId,
  } = useVacancyStore();
  const vacancySummary = getByKindergartenId(kindergarten.kindercode);
  const formattedVacancyUpdatedAt = formatVacancyUpdatedAt(vacancySummary?.updatedAt ?? null);

  // 찜하기 상태
  const { isFavorite, toggleItem: toggleFavorite } = useFavoriteStore();
  const isFav = isFavorite(kindergarten.kindercode);
  const handleFavoriteToggle = () => {
    toggleFavorite(kindergarten);
  };

  useEffect(() => {
    loadVacancyData();
  }, [loadVacancyData]);

  // 학급 수 데이터
  const totalClassCount =
    kindergarten.classCountAge3 + kindergarten.classCountAge4 + kindergarten.classCountAge5 + kindergarten.classCountMix;

  const classData = [
    { name: '만 3세반', value: kindergarten.classCountAge3, color: '#86efac' }, // green-300
    { name: '만 4세반', value: kindergarten.classCountAge4, color: '#fcd34d' }, // amber-300
    { name: '만 5세반', value: kindergarten.classCountAge5, color: '#93c5fd' }, // blue-300
  ];
  if (kindergarten.classCountMix > 0) {
    classData.push({ name: '혼합반', value: kindergarten.classCountMix, color: '#c4b5fd' }); // violet-300
  }

  // 원아 수 데이터 (특수학급 포함)
  const totalChildren = kindergarten.currentCount;
  const childData = [
    { name: '만 3세반', value: kindergarten.currentAge3, color: '#86efac' },
    { name: '만 4세반', value: kindergarten.currentAge4, color: '#fcd34d' },
    { name: '만 5세반', value: kindergarten.currentAge5, color: '#93c5fd' },
  ];
  if (kindergarten.currentMix > 0) {
    childData.push({ name: '혼합반', value: kindergarten.currentMix, color: '#c4b5fd' });
  }
  if (kindergarten.currentSpecial > 0) {
    childData.push({ name: '특수학급', value: kindergarten.currentSpecial, color: '#f9a8d4' }); // pink-300
  }

  // 비율 데이터
  const teacherChildRatio = kindergarten.teacherCount > 0 
    ? parseFloat((kindergarten.currentCount / kindergarten.teacherCount).toFixed(1)) 
    : 0;
  
  const classChildRatio = totalClassCount > 0 
    ? parseFloat((kindergarten.currentCount / totalClassCount).toFixed(1)) 
    : 0;

  const ratioData = [
    { 
      name: '교사당 원아수', 
      value: teacherChildRatio, 
      unit: '명', 
      color: '#10b981', // emerald-500
      description: '교사 1인당 원아 수'
    },
    { 
      name: '학급당 원아수', 
      value: classChildRatio, 
      unit: '명', 
      color: '#6366f1', // indigo-500
      description: '학급 1개당 평균 원아 수'
    },
  ];

  // 교사 자격 데이터
  const teacherData = [
    { 
      name: '1/2급 정교사', 
      value: Math.max(0, kindergarten.teacherCount - kindergarten.seniorTeacherCount), 
      color: '#fbbf24' // amber-400
    },
  ];
  if (kindergarten.seniorTeacherCount > 0) {
    teacherData.unshift({ 
      name: '수석/부장교사', 
      value: kindergarten.seniorTeacherCount, 
      color: '#9ca3af' // gray-400
    });
  }

  return (
    <BodyPortal>
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/30 z-40 md:hidden"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Panel */}
      <div
        ref={panelRef}
        role="dialog"
        aria-modal={isMobilePresentation ? 'true' : undefined}
        aria-labelledby="kindergarten-detail-title"
        tabIndex={-1}
        className="fixed top-0 right-0 w-full md:w-[550px] md:max-w-none bg-white shadow-2xl z-50 flex flex-col animate-slide-in-right fixed-bottom-with-ad"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b-0 bg-white/80 backdrop-blur-md sticky top-0 z-10">
          <h2
            id="kindergarten-detail-title"
            className="text-lg font-bold text-[var(--brand-ink)]"
          >
            {kindergarten.name} 상세 정보
          </h2>
          <button
            ref={closeButtonRef}
            onClick={onClose}
            aria-label="상세 정보 닫기"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full hover:bg-[var(--brand-mist-strong)] text-[var(--brand-ink-soft)] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Bar */}
        <div className="flex border-b border-[rgba(203,188,174,0.18)] bg-white sticky top-[60px] z-10" role="tablist">
          <button
            onClick={() => setActiveTab('info')}
            role="tab"
            aria-selected={activeTab === 'info'}
            className={`flex-1 py-4 text-sm font-medium text-center transition-colors relative ${
              activeTab === 'info'
                ? 'text-[var(--brand-leaf)]'
                : 'text-[var(--brand-ink-soft)] hover:text-[var(--brand-ink)]'
            }`}
          >
            기본정보
            {activeTab === 'info' && (
              <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-[var(--brand-leaf)]" />
            )}
          </button>
          <button
            onClick={() => setActiveTab('reviews')}
            role="tab"
            aria-selected={activeTab === 'reviews'}
            className={`flex-1 py-4 text-sm font-medium text-center transition-colors relative flex items-center justify-center gap-1.5 ${
              activeTab === 'reviews'
                ? 'text-[var(--brand-leaf)]'
                : 'text-[var(--brand-ink-soft)] hover:text-[var(--brand-ink)]'
            }`}
          >
            <Newspaper className="w-4 h-4" />
            후기
            {reviewCount > 0 && (
              <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${
                activeTab === 'reviews'
                  ? 'bg-[rgba(78,169,109,0.12)] text-[var(--brand-leaf-deep)]'
                  : 'bg-amber-500 text-white'
              }`}>
                {reviewCount}
              </span>
            )}
            {activeTab === 'reviews' && (
              <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-[var(--brand-leaf)]" />
            )}
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto bg-[var(--brand-mist)]" role="tabpanel">
          {activeTab === 'reviews' ? (
            <>
              <div className="px-5 pt-4"><ConsultationButton school={kindergarten} /></div>
              <ReviewLinkList kindergartenId={kindergarten.kindercode} />
            </>
          ) : (
          <>
          <div className="px-5 pt-3"><DataSourceNote /></div>
          {/* 기관 기본 정보 */}
          <div className="p-6 bg-white border-b border-[rgba(203,188,174,0.12)] mb-2">
            <div className="flex items-center gap-2 mb-2">
              <span className={`text-xs font-bold px-2 py-1 rounded ${typeStyle.className}`}>
                {typeStyle.label}
              </span>
              <span className="text-xs text-[var(--brand-ink-soft)]">{kindergarten.distance >= 0 ? '직선 ' + kindergarten.distance.toFixed(1) + 'km' : '거리 확인 필요'}</span>
            </div>
            <h3 className="text-2xl font-bold text-[var(--brand-ink)] mb-4">{kindergarten.name}</h3>
            <Link prefetch={false} className="inline-block pb-4 pt-1 font-medium text-emerald-900 underline"
              href={'/kindergarten/' + kindergarten.kindercode + '/'}>
              이 유치원 공시 요약과 앱 링크
            </Link>

            <div className="space-y-2.5">
              <div className="flex items-start gap-3 text-sm text-[var(--brand-ink-soft)]">
                <MapPin className="w-4 h-4 mt-0.5 flex-shrink-0 text-[var(--brand-ink-soft)]/60" />
                <span>{kindergarten.address}</span>
              </div>

              {kindergarten.phone && (
                <div className="flex items-center gap-3 text-sm">
                  <Phone className="w-4 h-4 text-[var(--brand-ink-soft)]/60" />
                  <a
                    href={`tel:${kindergarten.phone}`}
                    className="text-[var(--brand-ink)] hover:text-[var(--brand-leaf)] font-medium transition-colors"
                  >
                    {kindergarten.phone}
                  </a>
                </div>
              )}

              {kindergarten.homepage && (
                <div className="flex items-center gap-3 text-sm">
                  <Globe className="w-4 h-4 text-[var(--brand-ink-soft)]/60" />
                  <a
                    href={kindergarten.homepage.startsWith('http') ? kindergarten.homepage : `http://${kindergarten.homepage}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[var(--brand-leaf)] hover:underline font-medium"
                  >
                    유치원 홈페이지
                  </a>
                </div>
              )}
              
              <div className="flex flex-wrap gap-2 pt-1">
                <div className="flex items-center gap-2 text-xs text-[var(--brand-ink-soft)] bg-[var(--brand-mist)] px-2 py-1 rounded">
                  <Calendar className="w-3.5 h-3.5" />
                  설립일: {formatEstablishDate(kindergarten.establishDate)}
                </div>
                <div className="flex items-center gap-2 rounded bg-emerald-50 px-2 py-1 text-sm text-emerald-900">
                  <Clock className="h-3.5 w-3.5" />
                  공시 운영시간 {kindergarten.operationHours || '확인 필요'}
                </div>
                <SchedulePicker onApplied={onClose} />
                <ConsultationButton school={kindergarten} />
              </div>
            </div>
          </div>

          {/* 학급/아동 시각화 */}
          <div className="p-6 bg-white border-b border-[rgba(203,188,174,0.12)] mb-2">
            <h4 className="text-lg font-bold text-[var(--brand-ink)] mb-6 flex items-center gap-2">
              <span className="w-1 h-6 bg-[var(--brand-leaf)] rounded-full"></span>
              학급/아동
            </h4>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              {/* 학급수 차트 */}
              <div className="bg-white rounded-xl">
                <ChartErrorBoundary>
                  <DonutChart
                    data={classData}
                    title="학급수"
                    totalLabel="총 학급"
                    totalValue={totalClassCount}
                  />
                </ChartErrorBoundary>
              </div>

              {/* 원아수 차트 */}
              <div className="bg-white rounded-xl">
                <ChartErrorBoundary>
                  <DonutChart
                    data={childData}
                    title="원아수"
                    totalLabel="총 원아"
                    totalValue={totalChildren}
                    totalUnit="명"
                    valueUnit="명"
                  />
                </ChartErrorBoundary>
              </div>

              {/* 비율 차트 */}
              <div className="bg-white rounded-xl md:col-span-2">
                <ChartErrorBoundary>
                  <RatioBarChart
                    data={ratioData}
                    title="교사당/학급당 원아수"
                  />
                </ChartErrorBoundary>
              </div>
            </div>
            
            {/* 정원 현황 요약 */}
            {(() => {
              const enrollmentPercent = (kindergarten.currentCount / Math.max(1, kindergarten.capacity)) * 100;
              return (
            <div className="mt-6 p-4 bg-[var(--brand-mist)] rounded-xl flex flex-col md:flex-row items-center justify-between gap-4">
               <div className="flex items-center gap-8">
                 <div className="text-center">
                   <div className="text-sm text-[var(--brand-ink-soft)] mb-1">전체 정원</div>
                   <div className="text-xl font-bold text-[var(--brand-ink)]">{kindergarten.capacity}명</div>
                 </div>
                 <div className="w-px h-8 bg-[rgba(203,188,174,0.24)]"></div>
                 <div className="text-center">
                   <div className="text-sm text-[var(--brand-ink-soft)] mb-1">현재 원아수</div>
                   <div className="text-xl font-bold text-[var(--brand-leaf)]">{kindergarten.currentCount}명</div>
                 </div>
               </div>

               <div className="flex-1 w-full md:w-auto max-w-xs">
                  <div className="flex justify-between text-xs mb-1.5">
                    <span className="text-[var(--brand-ink-soft)]">모집 현황</span>
                    <span className="font-bold text-[var(--brand-leaf-deep)]">
                      {Math.round(enrollmentPercent)}%
                    </span>
                  </div>
                  <div className="h-2.5 bg-[rgba(203,188,174,0.18)] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[var(--brand-leaf)] rounded-full transition-all"
                      style={{
                        width: `${Math.min(100, enrollmentPercent)}%`,
                      }}
                    />
                  </div>
                  <div className="text-right text-xs text-[var(--brand-ink-soft)]/60 mt-1">
                    공시 정원과 현원의 차이 {Math.abs(kindergarten.capacity - kindergarten.currentCount)}명
                  </div>
               </div>
            </div>
              );
            })()}

            {/* 특수/혼합 학급 세부 정보 */}
            {(kindergarten.classCountMix > 0 || kindergarten.currentSpecial > 0) && (
              <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-4">
                {kindergarten.classCountMix > 0 && (
                  <div className="bg-violet-50 rounded-xl p-5 border border-violet-100 flex flex-col justify-between h-28 relative overflow-hidden">
                    <div className="relative z-10">
                      <div className="text-sm font-bold text-violet-900 mb-1 flex items-center gap-2">
                        <span className="w-1.5 h-1.5 rounded-full bg-violet-500"></span>
                        혼합반
                      </div>
                      <div className="flex items-end gap-1.5">
                        <span className="text-2xl font-bold text-violet-700">{kindergarten.currentMix}명</span>
                        <span className="text-xs text-violet-500 mb-1.5">/ 정원 {kindergarten.capacityMix}명</span>
                      </div>
                    </div>
                    <div className="relative z-10 text-xs text-violet-600 font-medium bg-white/60 w-fit px-2 py-1 rounded">
                      총 {kindergarten.classCountMix}학급
                    </div>
                  </div>
                )}
                
                {kindergarten.currentSpecial > 0 && (
                  <div className="bg-pink-50 rounded-xl p-5 border border-pink-100 flex flex-col justify-between h-28 relative overflow-hidden">
                    <div className="relative z-10">
                      <div className="text-sm font-bold text-pink-900 mb-1 flex items-center gap-2">
                        <span className="w-1.5 h-1.5 rounded-full bg-pink-500"></span>
                        특수학급
                      </div>
                      <div className="flex items-end gap-1.5">
                        <span className="text-2xl font-bold text-pink-700">{kindergarten.currentSpecial}명</span>
                        <span className="text-xs text-pink-500 mb-1.5">/ 정원 {kindergarten.capacitySpecial}명</span>
                      </div>
                    </div>
                    <div className="relative z-10 text-xs text-pink-600 font-medium bg-white/60 w-fit px-2 py-1 rounded">
                      특수교육 대상자
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 교사 현황 시각화 */}
          <div className="p-6 bg-white border-b border-[rgba(203,188,174,0.12)] mb-2">
            <h4 className="text-lg font-bold text-[var(--brand-ink)] mb-6 flex items-center gap-2">
              <span className="w-1 h-6 bg-[var(--brand-leaf)] rounded-full"></span>
              교사현황
            </h4>
            
            <div className="max-w-xs mx-auto">
              {/* 교사 자격 차트 */}
              <div className="bg-white rounded-xl">
                <ChartErrorBoundary>
                  <DonutChart
                    data={teacherData}
                    title="교사 자격"
                    totalLabel="총 교사"
                    totalValue={kindergarten.teacherCount}
                    totalUnit="명"
                    valueUnit="명"
                  />
                </ChartErrorBoundary>
              </div>
            </div>
          </div>

          {/* 시설 정보 */}
          <div className="p-5 border-b border-[rgba(203,188,174,0.12)]">
            <h4 className="text-sm font-bold text-[var(--brand-ink)] mb-3 flex items-center gap-2">
              <Building className="w-4 h-4 text-[var(--brand-leaf)]" />
              시설 정보
            </h4>

            <div>
              <InfoRow
                label="총 학급 수"
                value={`${totalClassCount}학급`}
                icon={<SquareStack className="w-4 h-4 text-[var(--brand-ink-soft)]/60" />}
              />
              <InfoRow
                label="1인당 면적"
                value={`${kindergarten.areaPerChild.toFixed(1)} ㎡`}
                icon={<Home className="w-4 h-4 text-[var(--brand-ink-soft)]/60" />}
              />
              <InfoRow
                label="교실 면적"
                value={`${kindergarten.classroomArea.toFixed(1)} ㎡`}
              />
              <InfoRow
                label="실내놀이터"
                value={kindergarten.indoorPlaygroundArea > 0 ? `${kindergarten.indoorPlaygroundArea.toFixed(1)} ㎡` : '없음'}
                valueClassName={kindergarten.indoorPlaygroundArea > 0 ? 'text-[var(--brand-leaf)]' : 'text-[var(--brand-ink-soft)]/60'}
              />
              <InfoRow
                label="실외놀이터"
                value={
                  kindergarten.hasPlayground && kindergarten.outdoorPlaygroundArea > 0
                    ? `${kindergarten.outdoorPlaygroundArea.toFixed(1)} ㎡`
                    : '없음'
                }
                icon={<Leaf className="w-4 h-4 text-green-500" />}
                valueClassName={
                  kindergarten.hasPlayground && kindergarten.outdoorPlaygroundArea > 0
                    ? 'text-[var(--brand-leaf)]'
                    : 'text-[var(--brand-ink-soft)]/60'
                }
              />
              {kindergarten.buildingYear && (
                <InfoRow
                  label="건축년도"
                  value={`${kindergarten.buildingYear}년`}
                />
              )}
              {kindergarten.floorInfo && (
                <InfoRow
                  label="층 정보"
                  value={kindergarten.floorInfo}
                />
              )}
            </div>
          </div>

          {/* 운영 정보 */}
          <div className="p-5 border-b border-[rgba(203,188,174,0.12)]">
            <h4 className="text-sm font-bold text-[var(--brand-ink)] mb-3 flex items-center gap-2">
              <Clock className="w-4 h-4 text-[var(--brand-leaf)]" />
              운영 정보
            </h4>
            <div>
              <InfoRow
                label="셔틀버스"
                value={kindergarten.hasBus ? `운행 (${kindergarten.busCount}대)` : '미운행'}
                icon={<Bus className="w-4 h-4 text-blue-500" />}
                valueClassName={kindergarten.hasBus ? 'text-[var(--brand-leaf)]' : 'text-[var(--brand-ink-soft)]/60'}
              />
              <InfoRow
                label="방과후 과정"
                value={kindergarten.hasAfterSchool ? '운영' : '미운영'}
                valueClassName={kindergarten.hasAfterSchool ? 'text-[var(--brand-leaf)]' : 'text-[var(--brand-ink-soft)]/60'}
              />
              <InfoRow
                label="급식 운영"
                value={MEAL_LABELS[kindergarten.mealType]}
                icon={<Utensils className="w-4 h-4 text-orange-500" />}
                valueClassName={kindergarten.mealType !== 'none' ? 'text-[var(--brand-leaf)]' : 'text-[var(--brand-ink-soft)]/60'}
              />
            </div>
          </div>

          <div className="p-5 border-b border-[rgba(203,188,174,0.12)]">
            <h4 className="text-sm font-bold text-[var(--brand-ink)] mb-3 flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-[var(--brand-leaf)]" />
              공식 결원정보
            </h4>

            {isVacancyLoading && !isVacancyLoaded ? (
              <div className="rounded-xl border border-[rgba(203,188,174,0.18)] bg-[var(--brand-mist)] px-4 py-5 text-sm text-[var(--brand-ink-soft)]">
                빈 자리 확인 중...
              </div>
            ) : vacancyError ? (
              <div className="rounded-xl border border-red-100 bg-red-50 px-4 py-5 text-sm text-red-600">
                {vacancyError}
              </div>
            ) : vacancyData?.availability?.status === 'outside_publication_period' ? (
              <div className="rounded-xl border border-[rgba(203,188,174,0.18)] bg-[var(--brand-mist)] px-4 py-5">
                <div className="text-sm font-semibold text-gray-700">
                  {vacancyData.availability.nextOpensOn && vacancyData.availability.nextOpensOn <= koreanDay(new Date())
                    ? '공개 재개 여부를 확인하고 있습니다.' : '지금은 공식 결원정보 공개 기간이 아닙니다.'}
                </div>
                <p className="mt-1 text-xs text-[var(--brand-ink-soft)]">
                  {vacancyData.availability.nextOpensOn && vacancyData.availability.nextOpensOn > koreanDay(new Date()) &&
                    `다음 공개 예정일은 ${vacancyData.availability.nextOpensOn}입니다. `}
                  현재 입학 가능 여부는 유치원에 문의해 주세요.
                </p>
                <a className="mt-2 inline-block text-sm underline" href="https://enter.childinfo.go.kr/"
                  target="_blank" rel="noopener noreferrer">유보통합포털에서 모집 일정 확인</a>
              </div>
            ) : vacancyData && isExpired(vacancyData) ? (
              <p className="text-sm text-amber-800">결원 자료를 갱신해야 해요. 마지막 수집일 {vacancyData.version.slice(0, 10)}</p>
            ) : vacancySummary && vacancySummary.vacancyCount > 0 ? (
              <div className="space-y-4">
                <div className="rounded-xl border border-rose-100 bg-rose-50 px-4 py-4">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <div className="text-xs font-medium text-rose-500">공식 결원 등록</div>
                      <div className="mt-1 text-2xl font-bold text-rose-700">
                        총 결원 {vacancySummary.vacancyCount}명
                      </div>
                    </div>
                    {formattedVacancyUpdatedAt && (
                      <div className="text-right text-xs text-rose-500">
                        최종 변경
                        <div className="mt-1 font-semibold text-rose-700">
                          {formattedVacancyUpdatedAt}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {vacancySummary.detail.length > 0 && (
                  <div className="space-y-2">
                    {vacancySummary.detail.map((detail) => (
                      <div
                        key={`${detail.rowNo}-${detail.age}-${detail.course}`}
                        className="rounded-xl border border-[rgba(203,188,174,0.12)] bg-white px-4 py-3"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div>
                            <div className="text-sm font-semibold text-[var(--brand-ink)]">{detail.age}</div>
                            <div className="text-xs text-[var(--brand-ink-soft)] mt-1">{detail.course}</div>
                          </div>
                          <div className="text-sm font-bold text-rose-600">
                            결원 {detail.vacancyCount}명
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : vacancySummary ? (
              <div className="rounded-xl border border-[rgba(78,169,109,0.12)] bg-[rgba(78,169,109,0.06)] px-4 py-5">
                <div className="text-sm font-semibold text-[var(--brand-leaf-deep)]">
                  공시 결원 0명
                </div>
                <div className="text-xs text-[var(--brand-leaf)] mt-1">
                  {formattedVacancyUpdatedAt
                    ? `최종 변경일 ${formattedVacancyUpdatedAt}`
                    : '등록 기준일 미상'}
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-[rgba(203,188,174,0.18)] bg-[var(--brand-mist)] px-4 py-5">
                <div className="text-sm font-semibold text-gray-700">
                  공식 결원 등록 정보가 없습니다.
                </div>
                <div className="text-xs text-[var(--brand-ink-soft)] mt-1">
                  미등록 상태로는 현재 인원을 확인할 수 없어요.
                </div>
              </div>
            )}
            <div className="mt-3 text-sm text-[var(--brand-ink-soft)]">
              공시 인원과 실제 모집 여부는 다를 수 있어요.
              {kindergarten.phone && kindergarten.phone.replace(/\D/g, '') && (
                <a className="ml-2 inline-block underline" href={'tel:' + kindergarten.phone.replace(/\D/g, '')}>
                  모집 여부 전화 확인
                </a>
              )}
            </div>
          </div>

          {/* 안전 정보 */}
          <div className="p-5 border-b border-[rgba(203,188,174,0.12)]">
            <h4 className="text-sm font-bold text-[var(--brand-ink)] mb-3 flex items-center gap-2">
              <Shield className="w-4 h-4 text-[var(--brand-leaf)]" />
              안전 정보
            </h4>
            <div className="bg-[var(--brand-mist)] rounded-lg p-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-[rgba(78,169,109,0.12)] rounded-full flex items-center justify-center">
                  <Shield className="w-5 h-5 text-[var(--brand-leaf)]" />
                </div>
                <div>
                  <div className="text-sm font-medium text-[var(--brand-ink)]">CCTV 설치</div>
                  <div className="text-xs text-[var(--brand-ink-soft)]">원내 안전 관리</div>
                </div>
              </div>
              <div className="text-2xl font-bold text-[var(--brand-leaf)]">{kindergarten.cctvCount}대</div>
            </div>
          </div>

          {/* 교육비용 정보 (외부 링크) - 디자인 개선 */}
          <div className="p-5 border-b border-[rgba(203,188,174,0.12)]">
            <h4 className="text-sm font-bold text-[var(--brand-ink)] mb-3 flex items-center gap-2">
              <Coins className="w-4 h-4 text-[var(--brand-leaf)]" />
              교육비용 정보
            </h4>
            <a
              href={getKindergartenInfoUrl({
                name: kindergarten.name,
                sidoCode: kindergarten.sidoCode,
                sigunguCode: kindergarten.sigunguCode,
              })}
              target="_blank"
              rel="noopener noreferrer"
              className="block bg-white border border-[rgba(203,188,174,0.18)] hover:border-emerald-200 hover:shadow-md rounded-xl p-4 transition-all group"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 bg-[var(--brand-mist)] group-hover:bg-[rgba(78,169,109,0.06)] rounded-full flex items-center justify-center transition-colors">
                    <Coins className="w-5 h-5 text-[var(--brand-ink-soft)] group-hover:text-[var(--brand-leaf)]" />
                  </div>
                  <div>
                    <div className="text-base font-semibold text-[var(--brand-ink)] flex items-center gap-1 group-hover:text-[var(--brand-leaf-deep)] transition-colors">
                      교육비용 확인하기
                      <ExternalLink className="w-3.5 h-3.5 text-[var(--brand-ink-soft)]/60 group-hover:text-emerald-500" />
                    </div>
                    <div className="text-xs text-[var(--brand-ink-soft)] mt-0.5">
                      유치원 알리미에서 상세 확인 가능
                    </div>
                  </div>
                </div>
              </div>
            </a>
          </div>

          {/* 후기 미리보기 */}
          <ReviewPreview
            kindergartenId={kindergarten.kindercode}
            onViewAll={() => setActiveTab('reviews')}
          />
          </>
          )}
        </div>

        {/* Footer - CompareFloatingBar가 있을 때 하단 여백 추가 */}
        <div className="p-5 border-t border-[rgba(203,188,174,0.18)] bg-white" style={{ paddingBottom: hasCompareBar ? 'calc(var(--compare-bar-height, 0px) + 8px)' : 'calc(env(safe-area-inset-bottom, 0px) + 20px)' }}>
          <div className="flex gap-3">
            {/* 찜하기 버튼 */}
            <button
              onClick={handleFavoriteToggle}
              className={`flex-shrink-0 w-14 h-12 rounded-xl flex items-center justify-center transition-all border ${
                isFav
                  ? 'bg-red-50 border-red-200 text-red-500 hover:bg-red-100'
                  : 'bg-[var(--brand-mist)] border-[rgba(203,188,174,0.18)] text-[var(--brand-ink-soft)]/60 hover:bg-[var(--brand-mist-strong)] hover:text-red-500'
              }`}
              title={isFav ? '찜 해제' : '찜하기'}
            >
              <Heart className={`w-5 h-5 ${isFav ? 'fill-red-500' : ''}`} />
            </button>

            <UndoComparison />
            {/* 비교함 담기 버튼 */}
            <button
              onClick={onCompareToggle}
              className={`flex-1 py-3 rounded-xl font-bold text-sm transition-all active:scale-[0.98] ${
                isInCompare
                  ? 'bg-[rgba(78,169,109,0.12)] text-[var(--brand-leaf-deep)] hover:bg-[rgba(78,169,109,0.18)]'
                  : canAddToCompare
                  ? 'bg-[var(--brand-leaf)] text-white hover:bg-[var(--brand-leaf-deep)]'
                  : 'bg-emerald-800 text-white'
              }`}
            >
              {isInCompare ? '✓ 비교 목록에서 빼기' : canAddToCompare ? '이 원 비교에 담기' : '비교할 원 교체하기'}
            </button>
          </div>
        </div>
      </div>
    </BodyPortal>
  );
}
