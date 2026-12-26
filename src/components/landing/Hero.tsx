import { APP_STORE_URL } from '@/lib/constants';
import Image from 'next/image';
import Link from 'next/link';
import MapPin from 'lucide-react/dist/esm/icons/map-pin';
import Sparkles from 'lucide-react/dist/esm/icons/sparkles';
import type { landingSchools } from '@/lib/landing-schools';
import { AreaStarter } from './AreaStarter';

export function Hero({ districts }: { districts: ReturnType<typeof landingSchools>['districts'] }) {
  return (
    <section className="relative safe-pt-hero overflow-hidden pb-10 lg:pb-20">
      {/* 수채화 워시 배경 */}
      <div aria-hidden="true" className="absolute inset-0 z-0 overflow-hidden">
        <div className="absolute right-[-3.5rem] top-[-2.5rem] h-[220px] w-[280px] rounded-[40%_60%_55%_45%/55%_40%_60%_45%] bg-[radial-gradient(ellipse_at_30%_40%,rgba(78,169,109,0.18),rgba(78,169,109,0.06)_60%,transparent_80%)] blur-[50px]" />
        <div className="absolute left-[-3rem] top-[180px] h-[200px] w-[240px] rounded-[55%_45%_50%_50%/45%_55%_45%_55%] bg-[radial-gradient(ellipse_at_60%_50%,rgba(244,216,106,0.22),rgba(244,216,106,0.08)_55%,transparent_80%)] blur-[50px]" />
      </div>

      <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-[1.05fr_0.95fr] lg:gap-12">
          <div className="min-w-0">
            <div className="animate-fade-up delay-100">
              <h1 className="text-[clamp(1.85rem,8.4vw,2.25rem)] font-bold leading-[1.16] tracking-[-0.04em] text-[var(--brand-ink)] sm:text-5xl md:text-6xl">
                내 주변 유치원 찾기,
                <br />
                <span className="text-[var(--brand-leaf)]">등·하원 시간까지</span>{' '}
                비교
              </h1>
            </div>

            <p className="mt-5 max-w-xl break-keep text-base leading-7 text-[var(--brand-ink-soft)] animate-fade-up delay-200 sm:text-lg sm:leading-8">
              가까운 원의 공시 운영시간과 통학차량을 살펴보세요. 가족에게 비교표를 보내고, 원에 물어볼 질문을 저장할 수 있어요.
            </p>

            <div className="mt-7 flex flex-col gap-3 animate-fade-up delay-300 sm:flex-row sm:gap-4">
              <Link
                href="/search?mode=location"
                className="inline-flex items-center justify-center gap-2 rounded-full bg-[var(--brand-leaf)] px-7 py-3.5 text-base font-semibold text-white shadow-[0_14px_28px_rgba(78,169,109,0.24)] transition-transform hover:-translate-y-0.5 sm:px-8 sm:py-4 sm:text-lg"
              >
                <MapPin className="h-5 w-5" />
                현재 위치로 찾기
              </Link>
              <Link
                href="#choose-area"
                className="inline-flex items-center justify-center gap-2 rounded-full border border-[rgba(203,188,174,0.36)] bg-white/78 px-7 py-3.5 text-base font-semibold text-[var(--brand-ink)] shadow-[0_12px_24px_rgba(133,138,103,0.08)] transition-transform hover:-translate-y-0.5 sm:px-8 sm:py-4 sm:text-lg"
              >
                위치 권한 없이 동네 선택
              </Link>
            </div>

            <Link href="/test" className="mt-3 inline-flex min-h-11 items-center gap-2 py-2 text-sm font-medium text-[var(--brand-ink-soft)] underline underline-offset-4">
              <Sparkles aria-hidden className="size-4 text-emerald-800" />우리 아이 성향 테스트
            </Link>
          </div>

          <div id="choose-area" className="relative min-w-0 scroll-mt-28 animate-fade-up delay-200">
            <AreaStarter districts={districts} />
            <div className="mt-6 flex justify-center">
              <Link
                href={APP_STORE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-block transition-opacity hover:opacity-80"
              >
                <Image
                  src="/images/app-store-badge.svg"
                  alt="App Store에서 우리동네 유치원 다운로드"
                  width={140}
                  height={47}
                  className="h-[44px] w-auto"
                />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
