import { capacityBreakdown, capacityRule } from '@/lib/capacity-disclosure';
import { busLabel } from '@/lib/bus-disclosure';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { OG_IMAGE, SITE_URL } from '@/lib/constants';
import { getKindergartenInfoUrl } from '@/lib/utils/kindergarten-url';
import { schoolInfo, schoolPages, source } from '@/lib/school-pages';
import { SchoolEntry } from '@/components/search/SchoolEntry';

type Props = { params: Promise<{ id: string }> };
export const dynamicParams = false;

export function generateStaticParams() {
  return Array.from(schoolPages().keys(), id => ({ id }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const row = schoolPages().get((await params).id);
  if (!row) notFound();
  const { title, canonical, description } = schoolInfo(row);
  const images = [{ url: SITE_URL + OG_IMAGE.path, width: OG_IMAGE.width, height: OG_IMAGE.height, alt: '우리동네 유치원' }];
  return {
    title, description, alternates: { canonical },
    openGraph: { type: 'website', locale: 'ko_KR', siteName: '우리동네 유치원', title, description, url: canonical, images },
    twitter: { card: 'summary_large_image', title, description, images },
  };
}

export default async function SchoolPage({ params }: Props) {
  const { id } = await params;
  const row = schoolPages().get(id);
  if (!row) notFound();
  const { type, time, checked, telephone, dial, structuredData } = schoolInfo(row);
  const official = getKindergartenInfoUrl({ name: row.name, sidoCode: row.sido_code, sigunguCode: row.sigungu_code });
  return (
    <main className="mx-auto max-w-2xl break-keep px-5 pb-14 [overflow-wrap:anywhere]">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: structuredData }} />
      <nav aria-label="주요 메뉴" className="flex flex-wrap items-center justify-between gap-2 py-5">
        <Link href="/" prefetch={false} className="py-3 font-bold text-emerald-900">우리동네 유치원</Link>
        <Link href="/search/" prefetch={false} className="py-3 text-sm font-semibold">다른 유치원 찾기 →</Link>
      </nav>
      <article className="space-y-6">
        <header className="space-y-2">
          <p className="text-sm font-semibold text-emerald-800">{type} 유치원 · {source.sourceLabel} 공시</p>
          <h1 className="text-3xl font-extrabold leading-tight tracking-tight">{row.name}</h1>
          <p className="text-[var(--brand-ink-soft)]">{row.address}</p>
          {dial ? <a href={'tel:' + dial} className="inline-block py-3 font-semibold text-emerald-900 underline">
            전화 문의 {telephone}
          </a> : <a href={official} target="_blank" rel="noopener noreferrer" className="inline-block py-3 font-semibold text-emerald-900 underline">
            유치원알리미에서 전화번호 확인
          </a>}
        </header>
        <section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm">
          <h2 className="text-lg font-bold">등·하원과 학급 정보</h2>
          <dl className="mt-3 divide-y divide-stone-100">
            {[
              ['운영시간', time],
              ['통학차량', busLabel({ hasBus: row.has_bus, busStatus: row.bus_status, busCount: row.bus_count })],
              ['방과후 과정', row.has_after_school ? '운영' : '운영 표기 없음'],
              ['비교 기준 정원', row.capacity > 0 ? row.capacity + '명' : '확인 필요'],
              ['공시 현원', row.current_count >= 0 ? row.current_count + '명' : '확인 필요'],
            ].map(([label, value]) => (
              <div key={label} className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-3">
                <dt className="text-[var(--brand-ink-soft)]">{label}</dt>
                <dd className="font-semibold tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-2 text-sm leading-relaxed text-stone-600">{capacityBreakdown(row)}</p>
          <p className="mt-2 text-sm leading-relaxed text-stone-600">
            {capacityRule} 등원 가능한 시각과 마지막 하원 시각, 통학 노선은 유치원에 문의해 주세요.
            공시 정원과 현원의 차이만으로 현재 입학 가능 여부를 알 수 없어요.
          </p>
        </section>
        <SchoolEntry id={id} />
        <footer className="border-t border-stone-200 pt-5 text-sm leading-relaxed text-stone-600">
          <p>교육부 유치원알리미 {source.sourceLabel} 공시 · 자료 확인일 <time dateTime={checked}>{checked}</time></p>
          <p>우리동네 유치원은 공공데이터를 활용하는 민간 서비스입니다. 변경 사항은 공식 공시에서 확인해 주세요.</p>
          <a className="inline-block py-3 font-semibold text-emerald-900 underline" target="_blank" rel="noopener noreferrer" href={official}>
            유치원알리미에서 이 이름과 지역으로 검색하기 (새 창)
          </a>
          <p><Link className="inline-block py-3 underline" prefetch={false} href="/privacy/">개인정보 처리방침과 분석 설정</Link></p>
        </footer>
      </article>
    </main>
  );
}
