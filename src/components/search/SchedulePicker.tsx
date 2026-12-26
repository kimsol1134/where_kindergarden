'use client';

import { useMemo, useState } from 'react';
import { useKindergartenStore, useSearchStore } from '@/stores';
import { calculateDistance } from '@/lib/geo';
import {
  covers, intervalLabel, parseHours, timeLabel, timeSuggestions, type SchoolHours,
} from '@/lib/search/hours';
import { filterSchools } from '@/lib/search/schools';
import { transformToKindergartenWithDistance } from '@/lib/transforms';
import { ActionDialog } from '@/components/common/ActionDialog';

export function SchedulePicker({ onApplied }: { onApplied?: () => void }) {
  const [open, setOpen] = useState(false);
  const hours = useSearchStore(s => s.filters.hours);
  return (
    <>
      <button className="min-h-11 shrink-0 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-900"
        aria-haspopup="dialog" onClick={() => setOpen(true)}>
        {hours ? '등·하원 ' + intervalLabel(hours) : '우리 집 시간으로 찾기'}
      </button>
      {open && <TimeOptions onClose={() => setOpen(false)} onApplied={onApplied} />}
    </>
  );
}

function TimeOptions({ onClose, onApplied }: { onClose: () => void; onApplied?: () => void }) {
  const { results, location, filters, address, keyword, setHours, setRadius, isLoading } = useSearchStore();
  const catalog = useKindergartenStore(s => s.allData);
  const [arrival, setArrival] = useState(timeLabel(filters.hours?.start ?? 510));
  const [departure, setDeparture] = useState(timeLabel(filters.hours?.end ?? 1110));
  const requested = parseHours(arrival + '~' + departure);
  const candidates = useMemo(() => filterSchools(results, { ...filters, hours: undefined }, keyword),
    [results, filters, keyword]);
  const count = requested ? candidates.filter(row => covers(parseHours(row.operationHours), requested)).length : 0;
  const missing = candidates.filter(row => !parseHours(row.operationHours)).length;
  const wider = [5, 10].find(km => km > filters.radius);
  const widerCount = useMemo(() => {
    if (!requested || !wider || !location || count > 0) return 0;
    const nearby = catalog.flatMap(row => {
      const distance = calculateDistance(location, row);
      return distance <= wider ? [transformToKindergartenWithDistance(row, distance)] : [];
    });
    return filterSchools(nearby, { ...filters, hours: requested }, keyword).length;
  }, [requested, wider, location, count, catalog, filters, keyword]);

  function apply(hours?: SchoolHours, radius?: number) {
    if (radius) setRadius(radius);
    setHours(hours);
    onClose();
    onApplied?.();
  }

  return (
    <ActionDialog title="우리 집 시간으로 찾기" onClose={onClose}>
      <p>{address || '현재 검색 지역'} · 반경 {filters.radius}km<br />입력한 시간은 검색과 질문 준비에만 쓰며, 기존 검색어와 다른 조건을 유지해요.</p>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,10em),1fr))] gap-3">
        <label className="font-bold">등원 시각
          <input type="time" value={arrival} onChange={e => setArrival(e.target.value)}
            className="mt-1 block min-h-12 w-full min-w-0 rounded-xl border border-slate-300 p-2 text-base" />
        </label>
        <label className="font-bold">하원 시각
          <input type="time" value={departure} onChange={e => setDeparture(e.target.value)}
            className="mt-1 block min-h-12 w-full min-w-0 rounded-xl border border-slate-300 p-2 text-base" />
        </label>
      </div>
      {!requested ? <p role="alert" className="text-rose-800">같은 날 등원보다 늦은 하원 시각을 입력해 주세요.</p> :
        isLoading ? <p role="status">기관 자료를 확인하고 있어요.</p> : (
          <>
            <p role="status" className="rounded-xl bg-emerald-50 p-3 text-emerald-950">
              공시 시간이 {intervalLabel(requested)} 전체를 포함하는 원 <strong>{count}곳</strong>
              {missing > 0 && <span className="block">시간 확인이 필요한 {missing}곳은 제외했어요.</span>}
            </p>
            <p>공시 시간만으로 실제 돌봄 이용과 차량 탑승을 보장할 수 없어요. 시작·종료 시각과 같으면 원에 꼭 확인하세요.</p>
            {count === 0 && (
              <section className="space-y-2">
                <h3 className="font-bold">조건을 바꾸면 몇 곳일까요?</h3>
                <p className="text-xs">아래 항목을 누르면 해당 조건으로 검색합니다.</p>
                {timeSuggestions(candidates, requested).map(option => (
                  <button key={option.label} disabled={!option.count} onClick={() => apply(option.hours)}
                    className="flex min-h-11 w-full flex-wrap justify-between gap-2 rounded-xl bg-emerald-50 p-3 text-left text-emerald-900 disabled:bg-slate-50 disabled:text-slate-600">
                    <span>{option.label} · {intervalLabel(option.hours)}</span>
                    <strong>{option.count}곳</strong>
                  </button>
                ))}
                {wider && <button className="min-h-11 underline disabled:text-slate-600" disabled={!widerCount}
                  onClick={() => apply(requested, wider)}>시간 유지 · 반경 {wider}km로 확대 시 {widerCount}곳</button>}
              </section>
            )}
            {count > 0 && <button onClick={() => apply(requested)} className="min-h-12 w-full rounded-xl bg-emerald-800 px-4 py-3 font-bold text-white">
              이 시간으로 {count}곳 보기
            </button>}
          </>
        )}
      {filters.hours && <button className="min-h-11 underline" onClick={() => apply()}>시간 조건 해제</button>}
    </ActionDialog>
  );
}
