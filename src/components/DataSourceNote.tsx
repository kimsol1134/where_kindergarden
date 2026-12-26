"use client";

import { useEffect, useState } from 'react';
import manifest from '../../public/data/freshness.json';
import { koreanDay } from '@/lib/vacancy/presentation';

function displayDate(raw?: string) {
  return raw && Number.isFinite(Date.parse(raw)) ? koreanDay(new Date(raw)) : '확인일 미상';
}

export function DataSourceNote() {
  const [now, setNow] = useState<number>();
  useEffect(() => {
    const update = () => setNow(Date.now());
    update();
    window.addEventListener('focus', update);
    return () => window.removeEventListener('focus', update);
  }, []);
  const { kindergartens, regionCodes, reviews, vacancy } = manifest.sources;
  const age = (time: string, limit: number) => now && (now - Date.parse(time)) > limit * 3_600_000;
  const stale = age(kindergartens.checkedAt, kindergartens.maxAgeHours) ||
    age(regionCodes.checkedAt, regionCodes.maxAgeHours) || age(reviews.catalogReconciledAt, reviews.catalogMaxAgeHours);
  const incompleteRound = (kindergartens as { latestMissingCodes?: string[] }).latestMissingCodes?.length;
  const snapshot = vacancy as { lastCollectedAt?: string; sourceVersion?: string; status: string };
  return (
    <details className="rounded-xl border border-black/10 px-4 py-3 text-xs leading-5 text-[var(--brand-ink-soft)]">
      <summary className="cursor-pointer font-semibold">
        유치원알리미 {kindergartens.sourceLabel} · 자료 기준일
        {stale ? <span className="ml-2 text-amber-800">14일 넘은 자료 포함</span> : null}
      </summary>
      <ul className="mt-2 space-y-1">
        <li>유치원알리미 기관 정보 · {displayDate(kindergartens.checkedAt)} 확인</li>
        {incompleteRound ? <li>최근 공시에 빠진 항목이 있어 이전 회차 전체 자료를 사용합니다.</li> : null}
        <li>교육부 지역 코드 · {displayDate(regionCodes.checkedAt)} 확인</li>
        <li>외부 후기 링크 · {displayDate(reviews.catalogReconciledAt)} 목록 대조 · {displayDate(reviews.contentLatestCollectedAt)} 최근 수집</li>
        <li>유보통합포털 결원 · {displayDate(snapshot.lastCollectedAt ?? snapshot.sourceVersion)} 마지막 수집</li>
      </ul>
      <p className="mt-2">이 페이지의 자료 기준입니다. 공시 현원과 정원의 차이로 현재 모집 여부를 알 수 없습니다. 최신 조건은 원에 확인하세요.</p>
    </details>
  );
}
