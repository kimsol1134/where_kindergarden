'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import ArrowRight from 'lucide-react/dist/esm/icons/arrow-right';
import MapPin from 'lucide-react/dist/esm/icons/map-pin';
import { DATA_VERSION } from '@/lib/constants';
import { rememberDistrict } from '@/lib/search/districts';
import type { landingSchools } from '@/lib/landing-schools';
import { useSearchStore } from '@/stores/searchStore';
import { measureWeb } from '@/lib/web-milestones';

type Areas = ReturnType<typeof landingSchools>['districts'];

export function AreaStarter({ districts }: { districts: Areas }) {
  const router = useRouter();
  const [province, setProvince] = useState('');
  const [district, setDistrict] = useState('');
  const provinces = Array.from(new Set(districts.map(row => row.sidoName)));
  const areas = districts.filter(row => row.sidoName === province);
  const selected = areas.find(row => row.sggCode === district);
  const count = selected?.count ?? (province ? areas : districts).reduce((sum, row) => sum + row.directCount, 0);

  function choose() {
    if (!selected?.anchor) return;
    const { lat, lng, name } = selected.anchor;
    useSearchStore.getState().setLocation({ lat, lng }, province + ' ' + selected.sggName + ' · ' + name + ' 부근');
    try { rememberDistrict(selected.sggCode); } catch { /* Search still works with storage disabled. */ }
    measureWeb({ name: 'District Selected', source: 'landing' });
    router.push('/search/');
  }

  return (
    <section aria-label="동네 직접 선택" className="relative mx-auto w-full max-w-[29rem] overflow-hidden rounded-[2rem] border border-emerald-900/10 bg-white p-[min(1.25rem,5vw)] shadow-[0_16px_54px_rgba(41,82,65,0.10)] sm:p-8">
      <div className="flex items-center gap-2 text-xs font-semibold text-emerald-900">
        <MapPin aria-hidden className="size-4" /> 위치 권한 없이 찾기
      </div>
      <h2 className="mt-3 text-2xl font-bold tracking-tight text-[var(--brand-ink)]">어느 동네를 살펴볼까요?</h2>
      <form className="mt-6" onSubmit={event => { event.preventDefault(); choose(); }}>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="min-w-0 text-sm font-semibold">시·도
            <select className="mt-2 block min-h-12 w-full rounded-xl border border-slate-400 bg-white px-2 text-base font-normal" required
              value={province} onChange={event => { setProvince(event.target.value); setDistrict(''); }}>
              <option value="">시·도 선택</option>
              {provinces.map(name => <option key={name}>{name}</option>)}
            </select>
          </label>
          <label className="min-w-0 text-sm font-semibold">시·군·구
            <select className="mt-2 block min-h-12 w-full rounded-xl border border-slate-400 bg-white px-2 text-base font-normal disabled:bg-slate-50"
              disabled={!province} required value={district} onChange={event => setDistrict(event.target.value)}>
              <option value="">시·군·구 선택</option>
              {areas.map(row => <option key={row.sggCode} value={row.sggCode}>{row.sggName}</option>)}
            </select>
          </label>
        </div>
        <div role="status" className="my-5 rounded-2xl bg-emerald-50 px-[min(1rem,4vw)] py-3 text-emerald-950">
          <p className="text-sm font-medium">{province || '전국'} {selected?.sggName} 공시 유치원</p>
          <p className="mt-1 text-[clamp(1.25rem,8vw,1.875rem)] font-bold tabular-nums [overflow-wrap:anywhere]">{count.toLocaleString('ko-KR')}곳</p>
          <p className="mt-2 text-sm leading-relaxed">{selected?.anchor
            ? selected.anchor.name + ' 부근을 기준으로 반경 안의 원을 찾아요.'
            : selected ? '공시 목록에 원이 없어요. 인근 지역을 선택해 주세요.'
              : '지역을 고르면 그 안에 있는 원의 수를 볼 수 있어요.'}</p>
        </div>
        <button type="submit" disabled={!selected?.anchor}
          className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-emerald-800 px-3 py-3 font-semibold text-white hover:bg-emerald-900 disabled:cursor-default disabled:bg-slate-100 disabled:text-slate-600">
          {selected?.anchor ? selected.sggName + ' 주변 검색' : '동네를 선택해 주세요'} <ArrowRight aria-hidden className="size-5" />
        </button>
        <p className="mt-3 text-center text-xs leading-relaxed text-[var(--brand-ink-soft)]">유치원알리미 {DATA_VERSION.label} · {DATA_VERSION.updatedAt} 수집</p>
      </form>
    </section>
  );
}
