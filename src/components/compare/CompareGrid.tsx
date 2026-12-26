'use client';

import XCircle from 'lucide-react/dist/esm/icons/x-circle';
import { useEffect } from 'react';
import { DataSourceNote } from '@/components/DataSourceNote';
import { publicationLabel } from '@/lib/vacancy/presentation';
import { useVacancyStore } from '@/stores/vacancyStore';
import { useCompareStore } from '@/stores';
import {
  getCompareCandidateInsights,
  getConsultationQuestions,
} from '@/lib/utils/compare-insights';
import type { Kindergarten, InstitutionType, MealType } from '@/types';

const TYPE_STYLES: Record<InstitutionType, { label: string; className: string }> = {
  public: { label: '국공립', className: 'text-[var(--brand-leaf)] bg-[rgba(78,169,109,0.06)]' },
  private: { label: '사립', className: 'text-indigo-600 bg-indigo-50' },
  home: { label: '가정', className: 'text-[var(--brand-ink-soft)] bg-[var(--brand-mist-strong)]' },
};

const MEAL_TYPE_LABELS: Record<MealType, string> = {
  direct: '직영급식',
  outsourced: '위탁급식',
  none: '확인 필요',
};

interface CompareGridProps {
  items: Kindergarten[];
  readOnly?: boolean;
}

export function CompareGrid({ items, readOnly = false }: CompareGridProps) {
  const { removeItem } = useCompareStore();
  const { data: vacancy, loadData, isLoading, error } = useVacancyStore();
  useEffect(() => { void loadData(); }, [loadData]);

  // 동적 그리드 컬럼 클래스 (2개 vs 3개) - minmax로 최소 너비 보장
  const gridCols =
    items.length === 1 ? 'grid-cols-[100px_1fr]' : items.length === 3
      ? 'grid-cols-[100px_repeat(3,minmax(100px,1fr))] sm:grid-cols-[140px_repeat(3,minmax(130px,1fr))]'
      : 'grid-cols-[100px_repeat(2,minmax(110px,1fr))] sm:grid-cols-[140px_repeat(2,minmax(150px,1fr))]';

  // 베스트 조건 계산
  const maxArea = Math.max(...items.map((i) => i.areaPerChild));
  const maxBusCount = Math.max(...items.map((i) => (i.hasBus ? i.busCount : 0)));
  const candidateInsights = getCompareCandidateInsights(items);
  const consultationQuestions = getConsultationQuestions(items);

  const highlightClass = 'bg-[rgba(78,169,109,0.12)] text-[var(--brand-leaf-deep)] font-bold';

  return (
    <div className="relative">
      <div className="mx-4 mb-4 mt-4 grid gap-3 md:grid-cols-[1fr_0.8fr]">
        <section className="rounded-2xl border border-[rgba(203,188,174,0.2)] bg-white p-4 shadow-[0_12px_30px_rgba(129,136,97,0.06)]">
          <h2 className="text-sm font-bold text-[var(--brand-ink)]">먼저 볼 판단 포인트</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {candidateInsights.map((insight) => (
              <div key={insight.kindercode} className="rounded-xl bg-[var(--brand-mist)]/35 p-3">
                <h3 className="line-clamp-1 text-sm font-bold text-[var(--brand-ink)]" title={insight.name}>
                  {insight.name}
                </h3>
                <ul className="mt-2 space-y-1">
                  {(insight.reasons.length > 0 ? insight.reasons : ['기관 상세 정보 확인 필요']).map((reason) => (
                    <li key={reason} className="text-xs font-medium text-[var(--brand-leaf-deep)]">
                      {reason}
                    </li>
                  ))}
                </ul>
                {insight.cautions.length > 0 && (
                  <p className="mt-2 line-clamp-2 text-[11px] text-amber-700">
                    확인 필요 · {insight.cautions.join(', ')}
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
          <h2 className="text-sm font-bold text-amber-900">상담 때 확인할 질문</h2>
          <ol className="mt-3 space-y-2">
            {consultationQuestions.map((question, index) => (
              <li key={question} className="flex gap-2 text-xs leading-relaxed text-amber-900">
                <span className="flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full bg-white text-[11px] font-bold text-amber-700">
                  {index + 1}
                </span>
                <span>{question}</span>
              </li>
            ))}
          </ol>
        </section>
      </div>

      <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="기관별 비교표. 좌우로 스크롤할 수 있어요">
      <div className={items.length === 3 ? "min-w-[420px]" : "min-w-[310px]"}>
        {/* 헤더: 기관 카드들 */}
        <div className="sticky-header bg-white border-b border-[rgba(203,188,174,0.12)] shadow-[0_8px_20px_rgba(129,136,97,0.06)]">
          <div className={`grid ${gridCols}`}>
          {/* 항목 비교 라벨 */}
          <div className="bg-white flex flex-col items-center justify-center px-3 py-4 border-r border-[rgba(203,188,174,0.12)]">
            <span className="text-sm text-[var(--brand-ink-soft)]/60 font-medium">항목 비교</span>
          </div>

          {/* 기관 카드들 */}
          {items.map((item) => {
            const typeStyle = TYPE_STYLES[item.type];
            return (
              <div
                key={item.kindercode}
                className="p-4 border-r border-[rgba(203,188,174,0.12)] last:border-r-0 relative group text-center flex flex-col items-center justify-between min-h-[140px]"
              >
                <div className="flex flex-col items-center w-full pt-4">
                  <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full mb-2 ${typeStyle.className}`}>
                    {typeStyle.label}
                  </span>
                  <h3
                    className="text-xs sm:text-sm font-bold leading-snug break-keep w-full px-0.5 line-clamp-3"
                    title={item.name}
                  >
                    {item.name}
                  </h3>
                  <div className="mt-2 text-[11px] text-[var(--brand-ink-soft)]">
                    {readOnly ? '위치 비공유' : item.distance >= 0 ? '직선 ' + item.distance.toFixed(1) + 'km' : '거리 확인 필요'}
                  </div>
                </div>

                {!readOnly && <button
                  onClick={() => removeItem(item.kindercode)}
                  className="absolute top-2 right-2 min-w-[44px] min-h-[44px] flex items-center justify-center text-[var(--brand-ink-soft)]/60 hover:text-[var(--brand-ink-soft)] hover:bg-[var(--brand-mist)] rounded-full transition-colors"
                  aria-label={`${item.name} 제거`}
                >
                  <XCircle className="w-5 h-5" />
                </button>}
              </div>
            );
          })}
        </div>
      </div>

      {/* 비교 내용 */}
      <div className="bg-white">
        <div className="p-3"><DataSourceNote /></div>
        <p className="px-4 pb-3 text-xs">공시 결원과 현원은 등록 기준이며, 실제 모집 여부는 각 원에 확인하세요.</p>
        {/* Section: 기본 정보 */}
        <CompareSection title="기본 정보">
          <CompareRow label="주소" gridCols={gridCols}>
            {items.map((item) => (
              <div
                key={item.kindercode}
                className="p-3 sm:p-4 text-xs sm:text-sm text-center text-[var(--brand-ink-soft)] line-clamp-2 break-keep"
                title={item.address}
              >
                {item.address}
              </div>
            ))}
          </CompareRow>

          <CompareRow label="공시 운영시간" gridCols={gridCols}>
            {items.map(item => <div key={item.kindercode} className="p-3 text-sm text-center">{item.operationHours || '확인 필요'}</div>)}
          </CompareRow>
          <CompareRow label="공식 결원" gridCols={gridCols}>
            {items.map(item => (
              <div key={item.kindercode} className="p-3 text-sm text-center">
                {isLoading ? '확인 중' : error ? '확인 필요' : publicationLabel(vacancy, item.kindercode)}
              </div>
            ))}
          </CompareRow>
          <CompareRow label="정원 / 현원" gridCols={gridCols}>
            {items.map((item) => {
              const fillRate = item.capacity > 0 ? Math.round((item.currentCount / item.capacity) * 100) : 0;
              return (
                <div key={item.kindercode} className="p-3 sm:p-4 text-sm text-center">
                  <div className="font-bold text-[var(--brand-leaf)] text-xs sm:text-sm whitespace-nowrap">
                    {item.capacity} / {item.currentCount}명
                  </div>
                  <div className="text-[10px] text-[var(--brand-ink-soft)]/60 mt-1">정원 대비 {fillRate}%</div>
                </div>
              );
            })}
          </CompareRow>

          <CompareRow label="1인당 면적" gridCols={gridCols}>
            {items.map((item) => (
              <div
                key={item.kindercode}
                className={`p-4 text-sm text-center flex items-center justify-center ${
                  item.areaPerChild === maxArea && item.areaPerChild > 0 ? highlightClass : ''
                }`}
              >
                {item.areaPerChild > 0 ? `${item.areaPerChild.toFixed(1)}㎡` : '-'}
              </div>
            ))}
          </CompareRow>
        </CompareSection>

        {/* Section: 교육 및 활동 */}
        <CompareSection title="교육 및 활동">
          <CompareRow label="방과후 과정" gridCols={gridCols}>
            {items.map((item) => (
              <div
                key={item.kindercode}
                className={`p-4 text-sm text-center flex items-center justify-center ${
                  item.hasAfterSchool ? highlightClass : ''
                }`}
              >
                {item.hasAfterSchool ? (
                  <span>운영</span>
                ) : (
                  <span className="text-[var(--brand-ink-soft)]/60 font-normal">미운영</span>
                )}
              </div>
            ))}
          </CompareRow>
        </CompareSection>

        {/* Section: 시설 및 안전 */}
        <CompareSection title="시설 및 안전">
          <CompareRow label="통학차량" gridCols={gridCols}>
            {items.map((item) => {
              const isBestBus = item.hasBus && (maxBusCount > 0 ? item.busCount === maxBusCount : true);
              return (
                <div
                  key={item.kindercode}
                  className={`p-4 text-sm text-center flex items-center justify-center ${
                    isBestBus ? highlightClass : ''
                  }`}
                >
                  {item.hasBus ? (
                    <span>{item.busCount}대 운영</span>
                  ) : (
                    <span className="text-[var(--brand-ink-soft)]/60 font-normal">미운영</span>
                  )}
                </div>
              );
            })}
          </CompareRow>

          <CompareRow label="실외놀이터" gridCols={gridCols}>
            {items.map((item) => (
              <div
                key={item.kindercode}
                className={`p-4 text-sm text-center flex items-center justify-center ${
                  item.hasPlayground ? highlightClass : ''
                }`}
              >
                {item.hasPlayground ? (
                  <span>있음</span>
                ) : (
                  <span className="text-[var(--brand-ink-soft)]/60 font-normal">없음</span>
                )}
              </div>
            ))}
          </CompareRow>

          <CompareRow label="급식 정보" gridCols={gridCols}>
            {items.map((item) => (
              <div
                key={item.kindercode}
                className={`p-4 text-sm text-center flex items-center justify-center ${
                  item.mealType === 'direct' ? highlightClass : ''
                }`}
              >
                {MEAL_TYPE_LABELS[item.mealType]}
              </div>
            ))}
          </CompareRow>
        </CompareSection>
      </div>

        <div className="mt-4 px-4 text-center">
          <p className="mt-4 text-center text-xs text-[var(--brand-ink-soft)]">강조된 항목은 수치가 크거나 운영하는 항목이에요. 실제 이용 조건은 원에 확인하세요.</p>
        </div>
        <div className="mt-4 px-4 text-center">
          <p className="text-xs text-[var(--brand-ink-soft)]/60">
            * 위 정보는 유치원 알리미 공개 데이터 기준이며, 실제 현황과 다를 수 있습니다.
          </p>
        </div>
      </div>
    </div>
      <div className="pointer-events-none absolute right-0 top-0 bottom-0 w-8 bg-gradient-to-l from-white/80 to-transparent sm:hidden" />
    </div>
  );
}

function CompareSection({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="border-b border-[rgba(203,188,174,0.12)]">
      <div className="px-4 py-6 bg-white text-lg font-bold text-[var(--brand-ink)] border-b border-[rgba(203,188,174,0.08)]">
        {title}
      </div>
      {children}
    </div>
  );
}

function CompareRow({
  label,
  gridCols,
  children,
}: {
  label: string;
  gridCols: string;
  children: React.ReactNode;
}) {
  return (
    <div className={`grid ${gridCols} border-b border-[rgba(203,188,174,0.06)]`}>
      <div className="px-3 py-4 bg-[var(--brand-mist)]/30 text-xs text-[var(--brand-ink-soft)] font-medium whitespace-nowrap">{label}</div>
      {children}
    </div>
  );
}
