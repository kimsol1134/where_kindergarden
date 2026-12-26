import { APP_STORE_URL } from '@/lib/constants';
import Link from 'next/link';
import Image from 'next/image';
import MapPin from 'lucide-react/dist/esm/icons/map-pin';

export function CTA() {
  return (
    <section className="py-20">
      <div className="mx-auto max-w-4xl px-4 text-center">
        <div className="brand-shell rounded-[2.5rem] px-[min(2rem,5vw)] py-12">
          <h2 className="mb-6 text-3xl font-bold tracking-[-0.04em] text-[var(--brand-ink)]">
            지금 바로 시작해보세요
          </h2>
          <p className="mb-10 text-[var(--brand-ink-soft)]">
            가입도, 로그인도 필요 없어요. 지금 바로 우리 동네 유치원을 확인해보세요.
          </p>
          <div className="flex flex-col items-center gap-4 sm:flex-row sm:justify-center">
            <Link
              href="/search?mode=location"
              className="inline-flex items-center justify-center gap-2 rounded-full bg-[var(--brand-leaf)] px-[min(2rem,4vw)] py-4 text-lg font-bold text-white shadow-[0_14px_28px_rgba(78,169,109,0.24)] transition-all hover:-translate-y-0.5"
            >
              <MapPin className="h-5 w-5" />
              내 주변 유치원 찾기
            </Link>
            <Link
              href={APP_STORE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-block transition-opacity hover:opacity-80"
            >
              <Image
                src="/images/app-store-badge.svg"
                alt="Download on the App Store"
                width={160}
                height={53}
                className="h-[52px] w-auto"
              />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
