'use client';

import { useState } from 'react';
import Link from 'next/link';
import { DATA_VERSION } from '@/lib/constants';
import type { landingSchools } from '@/lib/landing-schools';
import { fitNote, intervalLabel, parseHours, timeLabel } from '@/lib/search/hours';
import { validComparison } from '@/lib/share/comparisonLink';

type Example = ReturnType<typeof landingSchools>['example'];

export function HoursExample({ schools }: { schools: Example }) {
  const [end, setEnd] = useState(18 * 60 + 30);
  const ids = schools.map(row => row.id);
  if (schools.length !== 2 || !validComparison(ids)) return null;
  return (
    <section className="rounded-[2rem] border border-emerald-900/10 bg-white p-[min(1.25rem,5vw)] sm:p-7" aria-label="공시 운영시간 비교 예시">
      <h3 className="text-xl font-bold tracking-tight">서울시청 근처 두 곳 비교 예시</h3>
      <p className="mt-1 text-sm leading-relaxed text-[var(--brand-ink-soft)]">서울시청에서 직선거리순 · {DATA_VERSION.label} 공시</p>
      <fieldset className="mt-5">
        <legend className="mb-2 text-sm font-semibold">08:30 등원 기준으로 하원 시각 바꾸기</legend>
        <div className="flex flex-wrap gap-2">
          {[1110, 1170, 1230].map(time => (
            <button key={time} type="button" aria-pressed={end === time} onClick={() => setEnd(time)}
              className="min-h-11 flex-1 rounded-xl border border-slate-400 bg-white px-3 text-sm font-semibold text-slate-800 aria-pressed:border-emerald-900 aria-pressed:bg-emerald-900 aria-pressed:text-white">
              {timeLabel(time)}
            </button>
          ))}
        </div>
      </fieldset>
      <ul aria-live="polite" aria-atomic="true" className="my-5 space-y-4">
        {schools.map(school => {
          const hours = parseHours(school.hours);
          return (
            <li key={school.id} className="border-b border-slate-200 pb-4">
              <Link prefetch={false} href={'/kindergarten/' + school.id + '/'}
                className="inline-flex min-h-11 items-center font-bold text-emerald-900 underline decoration-emerald-700/40 underline-offset-4">
                {school.name}
              </Link>
              <p className="text-sm font-medium text-slate-800">
                {school.distance.toFixed(1)}km · 공시 운영시간 {hours ? intervalLabel(hours) : '확인 필요'}
              </p>
              <p className="mt-1 text-sm leading-6 text-slate-700">{fitNote(hours, { start: 510, end })}</p>
            </li>
          );
        })}
      </ul>
      <p className="mb-4 text-xs leading-5 text-[var(--brand-ink-soft)]">실제 등·하원 가능 시각과 돌봄 자격은 원에 확인하세요. 이 예시는 내 검색 조건이나 비교 목록을 바꾸지 않아요.</p>
      <Link prefetch={false} href={'/compare/?example=1&ids=' + ids.join(',')}
        className="flex min-h-12 items-center justify-center rounded-2xl bg-emerald-50 px-3 py-2 text-center font-semibold text-emerald-900 hover:bg-emerald-100">
        예시 두 곳의 비교표 열기
      </Link>
    </section>
  );
}
