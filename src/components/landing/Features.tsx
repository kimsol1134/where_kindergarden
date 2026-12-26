import Clock from 'lucide-react/dist/esm/icons/clock';
import Share2 from 'lucide-react/dist/esm/icons/share-2';
import { HoursExample } from './HoursExample';
import type { landingSchools } from '@/lib/landing-schools';

export function Features({ example }: { example: ReturnType<typeof landingSchools>['example'] }) {
  return (
    <section id="features" className="scroll-mt-24 py-14 sm:py-20">
      <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-2 lg:gap-14 lg:px-8">
        <div>
          <h2 className="text-3xl font-bold tracking-[-0.04em] text-[var(--brand-ink)] md:text-5xl md:leading-tight">
            퇴근하고 데리러 가면<br />몇 시쯤 도착할까요?
          </h2>
          <p className="mt-5 max-w-xl text-base leading-7 text-[var(--brand-ink-soft)] sm:text-lg sm:leading-8">
            ‘우리 집 시간으로 찾기’에서 등·하원 시각을 골라 보세요. 공시 운영시간과 겹치는 범위를 먼저 보고, 실제 돌봄 시간과 차량 노선은 원에 확인할 수 있어요.
          </p>
          <dl className="mt-8 grid gap-4 sm:grid-cols-2">
            <div className="brand-card rounded-3xl p-5">
              <Clock aria-hidden className="mb-3 size-6 text-emerald-800" />
              <dt className="font-bold text-[var(--brand-ink)]">원별 상담 질문</dt>
              <dd className="mt-2 text-sm leading-6 text-[var(--brand-ink-soft)]">
                방학 중 돌봄, 통학차량, 추가 비용처럼 물어볼 내용을 미리 저장하고 답을 들으면 체크하세요.
              </dd>
            </div>
            <div className="brand-card rounded-3xl p-5">
              <Share2 aria-hidden className="mb-3 size-6 text-emerald-800" />
              <dt className="font-bold text-[var(--brand-ink)]">가족과 비교표 보기</dt>
              <dd className="mt-2 text-sm leading-6 text-[var(--brand-ink-soft)]">
                최대 세 곳을 나란히 볼 수 있어요. 공유 링크에는 선택한 원의 코드만 담기고 내 위치와 상담 질문은 빠져요.
              </dd>
            </div>
          </dl>
        </div>
        <div id="preview" className="min-w-0 scroll-mt-24">
          <HoursExample schools={example} />
        </div>
      </div>
    </section>
  );
}
