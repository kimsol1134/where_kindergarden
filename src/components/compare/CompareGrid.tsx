'use client';

import { busLabel } from '@/lib/bus-disclosure';
import XCircle from 'lucide-react/dist/esm/icons/x-circle';
import { measureWeb } from '@/lib/web-milestones';
import { useEffect, useState } from 'react';
import { ConsultationButton } from '@/components/search/Consultation';
import { UndoComparison } from './ReplacementDialog';
import { parseHours, timeLabel } from '@/lib/search/hours';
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
  private: { label: '사립', className: 'text-indigo-800 bg-indigo-50' },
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
  example?: boolean;
}

export function CompareGrid({ items, readOnly = false, example = false }: CompareGridProps) {
  const meaningful = items.length >= 2;
  useEffect(() => {
    if (!meaningful || example) return;
    const source = readOnly ? 'shared' : 'saved';
    const timer = window.setTimeout(() => measureWeb({ name: 'Compare Viewed', source }), 0);
    return () => clearTimeout(timer);
  }, [readOnly, meaningful, example]);
  const { removeItem } = useCompareStore();
  const { data: vacancy, loadData, isLoading, error } = useVacancyStore();
  useEffect(() => { void loadData(); }, [loadData]);

  const [differences, setDifferences] = useState(false);
  const [compact, setCompact] = useState(false);
  const hours = items.map(item => parseHours(item.operationHours));
  const starts = hours.flatMap(value => value ? [value.start] : []);
  const ends = hours.flatMap(value => value ? [value.end] : []);
  const showDifferences = differences && items.length > 1;

  const rows: { label: string; values: string[]; pinned?: boolean }[] = [
    { label: '공시 운영시간', pinned: true, values: hours.map(value =>
      value ? timeLabel(value.start) + ' ~ ' + timeLabel(value.end) : '확인 필요') },
    { label: '통학차량', pinned: true, values: items.map(busLabel) },
    { label: '공식 결원', pinned: true, values: items.map(row => isLoading ? '확인 중'
      : error ? '확인 필요' : publicationLabel(vacancy, row.kindercode)) },
    { label: '방과후 과정', values: items.map(row => row.hasAfterSchool ? '운영' : '운영 표기 없음') },
    { label: '주소', values: items.map(row => row.address || '확인 필요') },
    { label: '정원 / 현원', values: items.map(row => row.capacity > 0
      ? row.capacity + ' / ' + row.currentCount + '명 (' + Math.round(row.currentCount / row.capacity * 100) + '%)' : '확인 필요') },
    { label: '직위별 교사 수 합계', values: items.map(row => row.teacherCount > 0 ? row.teacherCount + '명' : '확인 필요') },
    { label: '이 원에서 4년 이상 근무한 교사', values: items.map(row => row.seniorTeacherCount > 0 ? row.seniorTeacherCount + '명' : '확인 필요') },
    { label: '정원 1인당 교실 면적', values: items.map(row => row.areaPerChild > 0 ? row.areaPerChild.toFixed(1) + '㎡' : '확인 필요') },
    { label: '실내체육장', values: items.map(row => row.indoorPlaygroundArea > 0 ? row.indoorPlaygroundArea + '㎡' : '확인 필요') },
    { label: '실외놀이터 면적', values: items.map(row => row.outdoorPlaygroundArea > 0 ? row.outdoorPlaygroundArea + '㎡' : '확인 필요') },
    { label: '급식 정보', values: items.map(row => MEAL_TYPE_LABELS[row.mealType] ?? '확인 필요') },
    { label: '전화번호', values: items.map(row => row.phone || '확인 필요') },
  ];
  const visible = rows.filter(row => row.pinned || !showDifferences || new Set(row.values).size > 1);
  const candidateInsights = getCompareCandidateInsights(items);
  const consultationQuestions = getConsultationQuestions(items);

  return (
    <div className="relative">
      <section className="m-[10px] space-y-3 rounded-2xl border border-slate-100 bg-white p-[14px] text-sm sm:m-4 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold">선택한 {items.length}곳 비교</h2>
          {!readOnly && <UndoComparison />}
          {items.length > 1 && (
            <label className="flex min-h-11 items-center gap-2 font-semibold">
              <input type="checkbox" checked={differences} className="size-5 accent-emerald-700"
                onChange={event => setDifferences(event.target.checked)} />
              차이만 보기
            </label>
          )}
        </div>
        {hours.length >= 2 && ends.length === hours.length ? (
          <p className="font-semibold text-emerald-800">
            공시 시작 시각은 최대 {Math.max(...starts) - Math.min(...starts)}분,
            종료 시각은 최대 {Math.max(...ends) - Math.min(...ends)}분 차이예요.
          </p>
        ) : ends.length !== hours.length ? <p>운영시간을 확인할 수 없는 원이 있어요.</p> : null}
        <p className="leading-relaxed text-slate-700">
          공시 시간과 실제 돌봄 자격, 차량 시간은 다를 수 있어요. 실제 모집 여부는 원에 확인하세요.
        </p>
        {showDifferences && <p role="status" className="text-emerald-900">거리·시간·통학차량·결원은 계속 표시해요. 같은 항목 {rows.length - visible.length}개를 숨겼어요.</p>}
        {error && <button type="button" onClick={() => void loadData(true)}
          className="min-h-11 font-bold text-emerald-800 underline">결원 정보 다시 확인</button>}
        <DataSourceNote />
        <button aria-pressed={compact} onClick={() => setCompact(value => !value)} className="min-h-11 font-bold text-emerald-800 underline">
          {compact ? '표로 보기' : '원별로 읽기'}
        </button>
      </section>

      {compact ? (
        <section className="mx-[10px] space-y-3 sm:mx-4" aria-label="원별 비교 정보">
          {items.map((item, index) => (
            <article key={item.kindercode} className="rounded-2xl bg-white p-[14px] sm:p-4">
              <h3 className="font-bold">{item.name}</h3>
              <p className="my-2 text-sm">{TYPE_STYLES[item.type].label} · {distanceLabel(item, readOnly)}</p>
              <dl className="divide-y divide-slate-100">
                {visible.map(row => <div key={row.label} className="flex flex-wrap justify-between gap-2 py-2 text-sm">
                  <dt className="font-semibold">{row.label}</dt><dd>{row.values[index]}</dd>
                </div>)}
              </dl>
              {!readOnly && <button onClick={() => removeItem(item.kindercode)} className="min-h-11 underline">{item.name} 제거</button>}
            </article>
          ))}
        </section>
      ) : (
        <div className="mx-[10px] sm:mx-4 max-h-[68dvh] overflow-auto rounded-2xl bg-white focus-visible:ring-2 focus-visible:ring-emerald-800"
          tabIndex={0} role="region" aria-label="기관별 비교표. 좌우로 스크롤할 수 있어요">
          <table className="w-full table-fixed border-separate border-spacing-0 text-center text-sm"
            style={{ minWidth: `calc(96px + ` + 9 * items.length + `rem)` }}>
            <caption className="sr-only">선택한 유치원의 공시 정보 비교</caption>
            <thead>
              <tr>
                <th scope="col" className="sticky left-0 top-0 z-30 w-[96px] border-b border-slate-200 bg-slate-50 p-[8px] text-left">비교 항목</th>
                {items.map(item => (
                  <th key={item.kindercode} scope="col" className="sticky top-0 z-20 border-b border-slate-200 bg-white p-3 align-top">
                    <div className="flex min-h-11 items-center justify-center gap-1">
                      <span className={'rounded-full px-2 py-1 text-xs ' + TYPE_STYLES[item.type].className}>{TYPE_STYLES[item.type].label}</span>
                      {!readOnly && (
                        <button onClick={() => removeItem(item.kindercode)} className="inline-flex min-h-11 min-w-11 items-center justify-center text-slate-600"
                          aria-label={item.name + ' 제거'}><XCircle className="size-5" /></button>
                      )}
                    </div>
                    <h3 className="break-words font-bold">{item.name}</h3>
                    <p className="mt-2 text-xs font-medium text-slate-700">{distanceLabel(item, readOnly)}</p>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visible.map(row => {
                const different = new Set(row.values).size > 1;
                return (
                  <tr key={row.label}>
                    <th scope="row" className="sticky left-0 z-10 border-b border-slate-100 bg-slate-50 p-[8px] text-left font-semibold">
                      {row.label}
                      {different && <span className="mt-1 block text-xs font-medium text-emerald-800">차이 있음</span>}
                    </th>
                    {row.values.map((value, column) => (
                      <td key={items[column].kindercode} className="break-words border-b border-slate-100 p-3">{value}</td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <div className="mx-[10px] mb-4 mt-4 grid gap-3 sm:mx-4 md:grid-cols-[1fr_0.8fr]">
        <section className="rounded-2xl border border-[rgba(203,188,174,0.2)] bg-white p-4 shadow-[0_12px_30px_rgba(129,136,97,0.06)]">
          <h2 className="text-sm font-bold text-[var(--brand-ink)]">먼저 볼 판단 포인트</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {candidateInsights.map((insight) => (
              <div key={insight.kindercode} className="rounded-xl bg-[var(--brand-mist)]/35 p-3">
                <h3 className="text-sm font-bold text-[var(--brand-ink)]" title={insight.name}>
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
                  <p className="mt-2 text-xs text-amber-700">
                    확인 필요 · {insight.cautions.join(', ')}
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
          <h2 className="text-sm font-bold text-amber-900">상담 때 확인할 질문</h2>
          {!readOnly && <div className="mt-3 flex flex-wrap gap-2">
            {items.map(row => <ConsultationButton source="compare" key={row.kindercode} school={row} />)}
          </div>}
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

    </div>
  );
}

function distanceLabel(row: Kindergarten, shared: boolean): string {
  if (shared) return '위치 비공유';
  return row.distance >= 0 ? '직선 ' + row.distance.toFixed(1) + 'km' : '거리 확인 필요';
}
