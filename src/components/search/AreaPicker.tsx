'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { SIGUNGU_CODES } from '../../../scripts/data/sigungu-codes';
import { useKindergartenStore, useSearchStore, useUIStore } from '@/stores';
import { measureWeb } from '@/lib/web-milestones';
import { filterSchools } from '@/lib/search/schools';
import {
  districtAnchor, nearbyDistrict, districtHistoryKey as historyKey, groupByDistrict, readRecentDistricts as readRecent, rememberDistrict,
} from '@/lib/search/districts';

const provinces = [...new Set(SIGUNGU_CODES.map(row => row.sidoName))];

export function AreaPicker({ onPick }: { onPick: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const open = useUIStore(s => s.isAreaPickerOpen);
  const setOpen = useUIStore(s => s.setAreaPickerOpen);
  const [province, setProvince] = useState(provinces[0]);
  const [recent, setRecent] = useState<string[]>(readRecent);
  useEffect(() => {
    const refresh = (event: StorageEvent) => {
      if (!event.key || event.key === historyKey) setRecent(readRecent());
    };
    window.addEventListener('storage', refresh);
    return () => window.removeEventListener('storage', refresh);
  }, []);
  const [storageUnavailable, setStorageUnavailable] = useState(false);
  const { address, location, filters, keyword, results, setLocation, setKeyword, beginLocationIntent } = useSearchStore();
  const catalog = useKindergartenStore(s => s.allData);
  const areaLabel = useMemo(() => {
    if (!location || (address !== '현재 위치' && address !== '지도에서 선택한 곳')) return address;
    const hint = nearbyDistrict(location, catalog);
    return hint ? (address === '현재 위치' ? '현재 위치' : '지도') + ' · ' + hint : address;
  }, [location, address, catalog]);
  const groups = useMemo(() => groupByDistrict(catalog).expanded, [catalog]);
  const count = useMemo(() => filterSchools(results, filters, keyword).length,
    [results, filters, keyword]);

  useEffect(() => {
    const picker = dialog.current;
    if (!open || !picker) return;
    picker.showModal();
    return () => { picker.close(); };
  }, [open]);

  function remember(code?: string) {
    try {
      if (code) setRecent(rememberDistrict(code));
      else {
        localStorage.removeItem(historyKey);
        setRecent([]);
      }
      setStorageUnavailable(false);
    } catch { setStorageUnavailable(true); }
  }

  function choose(code: string) {
    const rows = groups.get(code);
    const district = SIGUNGU_CODES.find(d => d.sggCode === code);
    if (!rows?.length || !district) return;
    const pin = districtAnchor(rows);
    if (!pin) return;
    setLocation({ lat: pin.lat, lng: pin.lng }, district.sidoName + ' ' + district.sggName + ' · ' + pin.name + ' 부근');
    if (keyword) setKeyword(keyword);
    remember(code);
    measureWeb({ name: 'District Selected', source: 'search' });
    onPick();
    setOpen(false);
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-[8px] border-t border-slate-100 bg-white px-[12px] text-xs md:px-6">
      <div className="flex min-w-0 flex-[1_1_7em] flex-wrap items-center gap-x-[8px] py-[4px]">
        <span className="max-w-full truncate font-medium" title={areaLabel}>{areaLabel || '검색 지역 선택'}</span>
        <span className="shrink-0 font-bold text-emerald-800" role="status">{filters.radius}km · {count}곳</span>
      </div>
      <button aria-label="다른 동네 찾기" className="min-h-[44px] shrink-0 font-bold text-emerald-800"
        onClick={() => { beginLocationIntent(); setOpen(true); }}><span className="max-md:hidden">다른 동네 찾기</span><span className="md:hidden">동네 변경</span></button>
      <dialog ref={dialog} onCancel={event => { event.preventDefault(); setOpen(false); }} aria-labelledby="area-heading"
        className="m-auto max-h-[82dvh] w-[min(92vw,30rem)] overflow-y-auto rounded-3xl bg-white p-[14px] sm:p-5 text-sm text-slate-800 backdrop:bg-black/40">
        <div className="flex items-center justify-between">
          <h2 id="area-heading" className="text-lg font-bold">다른 동네 찾기</h2>
          <button className="min-h-11 min-w-11" onClick={() => setOpen(false)}>닫기</button>
        </div>
        <p className="my-3 text-slate-600">위치 권한 없이 고를 수 있어요. 지역 내 유치원이 모인 중심에 가까운 원을 거리 기준으로 사용해요.</p>
        {open && recent.length > 0 && (
          <div className="mb-2 border-b border-slate-200 pb-2">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold">최근 선택한 지역</h3>
              <button className="min-h-11 text-sm underline" onClick={() => remember()}>기록 지우기</button>
            </div>
            {recent.map(code => {
              const row = SIGUNGU_CODES.find(d => d.sggCode === code);
              return row && groups.has(code) && <button key={code} className="mr-2 min-h-11 text-emerald-800"
                onClick={() => choose(code)}>{row.sidoName} {row.sggName}</button>;
            })}
          </div>
        )}
        {storageUnavailable && <p role="alert">이 브라우저에서는 지역 기록을 변경할 수 없어요.</p>}
        <label className="block font-semibold">시·도
          <select value={province} onChange={event => setProvince(event.target.value)} className="my-2 block min-h-11 w-full rounded-xl border border-slate-300 p-2">
            {provinces.map(name => <option key={name}>{name}</option>)}
          </select>
        </label>
        <div className="grid grid-cols-2 gap-2">
          {SIGUNGU_CODES.filter(row => row.sidoName === province).map(d => (
            <button key={d.sggCode} className="min-h-11 rounded-xl bg-emerald-50 px-2 py-2 text-emerald-900 disabled:bg-slate-50 disabled:text-slate-500"
              disabled={!groups.has(d.sggCode)} onClick={() => choose(d.sggCode)}>
              {d.sggName} <span className="text-xs">{groups.get(d.sggCode)?.length ?? 0}곳</span>
            </button>
          ))}
        </div>
      </dialog>
    </div>
  );
}
