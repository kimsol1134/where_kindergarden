'use client';

import { capacityBreakdown, capacityRule } from '@/lib/capacity-disclosure';
import { schoolDial, schoolHomepage } from '@/lib/school-contact';
import { busLabel } from '@/lib/bus-disclosure';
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
import { useFavoriteStore, useReviewStore, useVacancyStore } from '@/stores';
import { ReviewLinkList } from '@/components/review/ReviewLinkList';
import { ReviewPreview } from '@/components/review/ReviewPreview';
import { BodyPortal } from '@/components/common/BodyPortal';
import { useOverlayFocus } from '@/hooks/useOverlayFocus';

function ChartSkeleton() {
  return (
    <div className="flex flex-col items-center justify-center h-[200px]">
      <Loader2 className="w-6 h-6 animate-spin text-[var(--brand-ink-soft)]" />
      <span className="text-xs text-[var(--brand-ink-soft)] mt-2">정보를 불러오는 중...</span>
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
  private: { label: '사립', className: 'text-indigo-800 bg-indigo-50' },
  home: { label: '가정', className: 'text-[var(--brand-ink-soft)] bg-[var(--brand-mist-strong)]' },
} as const;

const MEAL_LABELS = {
  direct: '직영',
  outsourced: '위탁',
  none: '방식 확인 필요',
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
  const dial = schoolDial(kindergarten.phone);
  const homepage = schoolHomepage(kindergarten.homepage);
  const official = getKindergartenInfoUrl(kindergarten);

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
  
  // The feed supplies only the age-specific and mixed class counts.
  const regularChildren = kindergarten.currentAge3 + kindergarten.currentAge4 + kindergarten.currentAge5 + kindergarten.currentMix;
  const classChildRatio = totalClassCount > 0
    ? parseFloat((regularChildren / totalClassCount).toFixed(1))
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
      description: '연령별·혼합 학급 기준 평균 원아 수'
    },
  ].filter(row => row.value > 0);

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
        className="school-drawer fixed top-0 right-0 w-full overflow-y-auto overscroll-contain safe-area-top md:w-[550px] md:max-w-none bg-white shadow-2xl z-50 flex flex-col animate-slide-in-right fixed-bottom-with-ad"
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between bg-white px-[12px] py-[6px] md:px-5 md:py-4">
          <h2
            id="kindergarten-detail-title"
            className="min-w-0 truncate text-base font-bold text-[var(--brand-ink)] md:text-lg"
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
        <div className="flex shrink-0 border-b border-[rgba(203,188,174,0.18)] bg-white" role="tablist">
          <button
            onClick={() => setActiveTab('info')}
            role="tab"
            aria-selected={activeTab === 'info'}
            className={`min-h-[44px] min-w-0 flex-1 py-[6px] md:py-4 text-sm font-medium text-center transition-colors relative ${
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
            className={`min-h-[44px] min-w-0 flex-1 py-[6px] md:py-4 text-sm font-medium text-center transition-colors relative flex items-center justify-center gap-1.5 ${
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
                  : 'bg-amber-800 text-white'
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
        <div className="min-h-[min(40dvh,180px)] flex-1 overflow-y-auto bg-[var(--brand-mist)]" role="tabpanel">
          {activeTab === 'reviews' ? (
            <>
              <div className="px-5 pt-4"><ConsultationButton school={kindergarten} /></div>
              <ReviewLinkList kindergartenId={kindergarten.kindercode} schoolName={kindergarten.name} />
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
                <MapPin className="w-4 h-4 mt-0.5 flex-shrink-0 text-[var(--brand-ink-soft)]" />
                <span>{kindergarten.address}</span>
              </div>

              <div className="flex items-center gap-3 text-sm">
                <Phone className="h-4 w-4 shrink-0 text-[var(--brand-ink-soft)]" />
                {dial ? (
                  <a href={'tel:' + dial} className="inline-flex min-h-11 items-center font-medium text-emerald-800 underline">
                    {kindergarten.phone}
                  </a>
                ) : (
                  <a href={official} target="_blank" rel="noopener noreferrer"
                    className="inline-flex min-h-11 items-center font-semibold text-emerald-800 underline">
                    유치원알리미에서 전화번호 확인
                  </a>
                )}
              </div>

              {homepage && (
                <div className="flex items-center gap-3 text-sm">
                  <Globe className="h-4 w-4 text-[var(--brand-ink-soft)]" />
                  <a href={homepage} target="_blank" rel="noopener noreferrer"
                    className="inline-flex min-h-11 items-center font-medium text-emerald-800 underline">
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
                    title="연령별·혼합 학급 수"
                    totalLabel="학급 합계"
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
                  {ratioData.length > 0 && <RatioBarChart data={ratioData} title="교사당/학급당 원아수" />}
                  {kindergarten.teacherCount <= 0 && <p className="p-3 text-sm">교사 수와 교사당 원아 수 확인 필요</p>}
                  {kindergarten.currentSpecial > 0 && <p className="p-3 text-sm text-[var(--brand-ink-soft)]">학급 수와 학급당 원아 수에는 특수학급을 포함하지 않았어요.</p>}
                  {totalClassCount <= 0 && <p className="p-3 text-sm">학급 수와 학급당 원아 수 확인 필요</p>}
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
                   <div className="text-sm text-[var(--brand-ink-soft)] mb-1">비교 기준 정원</div>
                   <div className="text-xl font-bold text-[var(--brand-ink)]">{kindergarten.capacity}명</div>
                 </div>
                 <div className="w-px h-8 bg-[rgba(203,188,174,0.24)]"></div>
                 <div className="text-center">
                   <div className="text-sm text-[var(--brand-ink-soft)] mb-1">공시 현원</div>
                   <div className="text-xl font-bold text-[var(--brand-leaf)]">{kindergarten.currentCount}명</div>
                 </div>
               </div>

               <div className="flex-1 w-full md:w-auto max-w-xs">
                  <div className="flex justify-between text-xs mb-1.5">
                    <span className="text-[var(--brand-ink-soft)]">기준 정원 대비 현원</span>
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
                  <div className="text-right text-xs text-[var(--brand-ink-soft)] mt-1">
                    {kindergarten.currentCount === kindergarten.capacity ? '공시 정원과 현원이 같아요.'
                      : kindergarten.currentCount > kindergarten.capacity
                        ? '공시 현원이 정원보다 ' + (kindergarten.currentCount - kindergarten.capacity) + '명 많아요.'
                        : '공시 현원이 정원보다 ' + (kindergarten.capacity - kindergarten.currentCount) + '명 적어요.'}
                    <p className="mt-1">현재 모집 여부는 원에 확인하세요.</p>
                  </div>
               </div>
            </div>
              );
            })()}

            <div className="mt-3 space-y-1 text-sm leading-relaxed text-[var(--brand-ink-soft)]">
              <p>{capacityBreakdown(kindergarten)}</p>
              <p>{capacityRule} 실제 입학 가능한 인원은 원에 확인하세요.</p>
            </div>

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
                        <span className="text-xs text-violet-800 mb-1.5">/ 정원 {kindergarten.capacityMix}명</span>
                      </div>
                    </div>
                    <div className="relative z-10 text-xs text-violet-800 font-medium bg-white/60 w-fit px-2 py-1 rounded">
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
                        <span className="text-xs text-pink-800 mb-1.5">/ 정원 {kindergarten.capacitySpecial}명</span>
                      </div>
                    </div>
                    <div className="relative z-10 text-xs text-pink-800 font-medium bg-white/60 w-fit px-2 py-1 rounded">
                      특수교육 대상자
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="p-5 border-b border-[rgba(203,188,174,0.12)]">
            <h4 className="text-sm font-bold text-[var(--brand-ink)] mb-3">교사 현황</h4>
            <InfoRow label="직위별 교사 수 합계" value={kindergarten.teacherCount > 0 ? kindergarten.teacherCount + '명' : '확인 필요'} />
            <InfoRow label="이 원에서 4년 이상 근무한 교사" value={kindergarten.seniorTeacherCount > 0 ? kindergarten.seniorTeacherCount + '명' : '확인 필요'} />
            <p className="mt-2 text-xs leading-relaxed text-[var(--brand-ink-soft)]">
              직위와 근속연수는 공시 기준이 달라 두 수치를 합산하거나 비율로 계산할 수 없어요.
            </p>
          </div>

          {/* 시설 정보 */}
          <div className="p-5 border-b border-[rgba(203,188,174,0.12)]">
            <h4 className="text-sm font-bold text-[var(--brand-ink)] mb-3 flex items-center gap-2">
              <Building className="w-4 h-4 text-[var(--brand-leaf)]" />
              시설 정보
            </h4>

            <div>
              <InfoRow
                label="연령별·혼합 학급 수"
                value={totalClassCount > 0 ? totalClassCount + '학급' : '확인 필요'}
                icon={<SquareStack className="w-4 h-4 text-[var(--brand-ink-soft)]" />}
              />
              <InfoRow
                label="정원 1인당 교실 면적"
                value={kindergarten.areaPerChild > 0 ? kindergarten.areaPerChild.toFixed(1) + ' ㎡' : '확인 필요'}
                icon={<Home className="w-4 h-4 text-[var(--brand-ink-soft)]" />}
              />
              <InfoRow
                label="교실 면적"
                value={kindergarten.classroomArea > 0 ? kindergarten.classroomArea.toFixed(1) + ' ㎡' : '확인 필요'}
              />
              <InfoRow
                label="실내체육장"
                value={kindergarten.indoorPlaygroundArea > 0 ? `${kindergarten.indoorPlaygroundArea.toFixed(1)} ㎡` : '확인 필요'}
                valueClassName={kindergarten.indoorPlaygroundArea > 0 ? 'text-[var(--brand-leaf)]' : 'text-[var(--brand-ink-soft)]'}
              />
              <InfoRow
                label="실외놀이터 면적"
                value={
                  kindergarten.outdoorPlaygroundArea > 0
                    ? `${kindergarten.outdoorPlaygroundArea.toFixed(1)} ㎡`
                    : '확인 필요'
                }
                icon={<Leaf className="w-4 h-4 text-green-800" />}
                valueClassName={
                  kindergarten.outdoorPlaygroundArea > 0
                    ? 'text-[var(--brand-leaf)]'
                    : 'text-[var(--brand-ink-soft)]'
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
                value={busLabel(kindergarten)}
                icon={<Bus className="w-4 h-4 text-blue-800" />}
                valueClassName={kindergarten.hasBus ? 'text-[var(--brand-leaf)]' : 'text-[var(--brand-ink-soft)]'}
              />
              <InfoRow
                label="방과후 과정"
                value={kindergarten.hasAfterSchool ? '운영' : '운영 표기 없음'}
                valueClassName={kindergarten.hasAfterSchool ? 'text-[var(--brand-leaf)]' : 'text-[var(--brand-ink-soft)]'}
              />
              <InfoRow
                label="급식 운영"
                value={MEAL_LABELS[kindergarten.mealType]}
                icon={<Utensils className="w-4 h-4 text-orange-800" />}
                valueClassName={kindergarten.mealType !== 'none' ? 'text-[var(--brand-leaf)]' : 'text-[var(--brand-ink-soft)]'}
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
              <div className="rounded-xl border border-red-100 bg-red-50 px-4 py-5 text-sm text-red-800">
                <p role="status">공식 결원 자료를 확인하지 못했어요. 원에 문의하거나 다시 시도해 주세요.</p>
                <button type="button" onClick={() => void loadVacancyData(true)}
                  className="min-h-11 font-semibold underline">결원 정보 다시 확인</button>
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
              <p className="text-sm text-amber-800">결원 자료를 갱신해야 해요. 마지막 수집일 {koreanDay(new Date(vacancyData.version))}</p>
            ) : vacancySummary && vacancySummary.vacancyCount > 0 ? (
              <div className="space-y-4">
                <div className="rounded-xl border border-rose-100 bg-rose-50 px-4 py-4">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <div className="text-xs font-medium text-rose-800">공식 결원 등록</div>
                      <div className="mt-1 text-2xl font-bold text-rose-700">
                        총 결원 {vacancySummary.vacancyCount}명
                      </div>
                    </div>
                    {formattedVacancyUpdatedAt && (
                      <div className="text-right text-xs text-rose-800">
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
                          <div className="text-sm font-bold text-rose-800">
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
              {dial && (
                <a className="ml-2 inline-block underline" href={'tel:' + dial}>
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
              <div className="text-2xl font-bold text-[var(--brand-leaf)]">{kindergarten.cctvCount > 0 ? kindergarten.cctvCount + '대' : '확인 필요'}</div>
            </div>
          </div>

          {/* 교육비용 정보 (외부 링크) - 디자인 개선 */}
          <div className="p-5 border-b border-[rgba(203,188,174,0.12)]">
            <h4 className="text-sm font-bold text-[var(--brand-ink)] mb-3 flex items-center gap-2">
              <Coins className="w-4 h-4 text-[var(--brand-leaf)]" />
              교육비용 정보
            </h4>
            <a
              href={official}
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
                      <ExternalLink className="w-3.5 h-3.5 text-[var(--brand-ink-soft)] group-hover:text-emerald-800" />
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
            schoolName={kindergarten.name}
            kindergartenId={kindergarten.kindercode}
            onViewAll={() => setActiveTab('reviews')}
          />
          </>
          )}
        </div>

        {/* The panel covers the comparison bar. Its safe area is already applied. */}
        <div className="shrink-0 border-t border-[rgba(203,188,174,0.18)] bg-white p-[10px] md:p-5">
          <div className="flex flex-wrap items-center gap-[8px]">
            {/* 찜하기 버튼 */}
            <button
              onClick={handleFavoriteToggle}
              className={`shrink-0 w-[48px] h-[48px] rounded-xl flex items-center justify-center transition-all border ${
                isFav
                  ? 'bg-red-50 border-red-200 text-red-800 hover:bg-red-100'
                  : 'bg-[var(--brand-mist)] border-[rgba(203,188,174,0.18)] text-[var(--brand-ink-soft)] hover:bg-[var(--brand-mist-strong)] hover:text-red-800'
              }`}
              title={isFav ? '찜 해제' : '찜하기'}
            >
              <Heart className={`w-5 h-5 ${isFav ? 'fill-red-500' : ''}`} />
            </button>

            <UndoComparison />
            {/* 비교함 담기 버튼 */}
            <button
              onClick={onCompareToggle}
              className={`min-h-[48px] flex-[1_1_7em] py-[6px] rounded-xl font-bold text-sm transition-all active:scale-[0.98] ${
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
