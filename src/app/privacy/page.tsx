import { WebAnalyticsPreference } from '@/components/common/PrivateAnalytics';
import Link from 'next/link';
import type { Metadata } from 'next';
import ArrowLeft from 'lucide-react/dist/esm/icons/arrow-left';
import { BrandMark } from '@/components/common/BrandMark';
import { Footer } from '@/components/landing/Footer';

export const metadata: Metadata = {
  title: '개인정보처리방침',
  description:
    '우리동네 유치원 서비스의 개인정보처리방침입니다. 위치 정보 수집 목적, 보유 기간, 이용자 권리 등을 안내합니다.',
  alternates: {
    canonical: '/privacy',
  },
  openGraph: {
    title: '개인정보처리방침 - 우리동네 유치원',
    description: '우리동네 유치원 서비스의 개인정보처리방침입니다.',
    url: '/privacy',
    type: 'website',
    locale: 'ko_KR',
  },
  twitter: {
    title: '개인정보처리방침 - 우리동네 유치원',
    description: '우리동네 유치원 서비스의 개인정보처리방침입니다.',
  },
};

export default function PrivacyPage() {
  return (
    <div className="min-h-screen font-sans">
      <header className="fixed top-0 z-50 w-full px-4 pt-3 safe-area-top">
        <div className="brand-shell mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-4">
            <Link
              href="/"
              className="rounded-full bg-white/80 p-2 transition-colors hover:bg-white"
              aria-label="홈으로"
            >
              <ArrowLeft className="h-5 w-5 text-[var(--brand-ink)]" />
            </Link>
            <Link href="/">
              <BrandMark compact labelClassName="text-lg" />
            </Link>
          </div>
        </div>
      </header>

      <main className="pt-24 pb-[calc(4rem+var(--total-bottom-offset,0px))]">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          <h1 className="text-3xl font-bold text-[var(--brand-ink)] mb-8">
            개인정보처리방침
          </h1>

          <div className="prose prose-gray max-w-none">
            <p className="text-[var(--brand-ink-soft)] mb-8">
              우리동네 유치원(이하 &quot;서비스&quot;)은 이용자의 개인정보를
              중요시하며, 개인정보 보호법, 정보통신망 이용촉진 및 정보보호 등에
              관한 법률을 준수하고 있습니다.
            </p>

            <section className="mb-8">
              <h2 className="text-xl font-bold text-[var(--brand-ink)] mb-4">
                1. 수집하는 개인정보 항목 및 방법
              </h2>
              <p className="text-[var(--brand-ink-soft)] mb-4">
                서비스는 원활한 서비스 제공과 품질 개선을 위해 다음과 같은 정보를
                수집할 수 있습니다.
              </p>
              <h3 className="font-semibold text-[var(--brand-ink)] mb-2">
                가. 필수적 수집 항목 (앱 기능)
              </h3>
              <ul className="list-disc pl-6 text-[var(--brand-ink-soft)] space-y-2 mb-4">
                <li>
                  <strong>위치 정보 (GPS 좌표)</strong>: 사용자 주변의 유치원을
                  검색하고 거리를 계산하기 위해 사용됩니다.
                  <br />주변 거리 계산은 기기에서 이루어집니다. 주소 자동완성과 지도를
                  제공하기 위해 입력한 검색어와 검색 기준 위치가 카카오 또는 Apple 지도
                  서비스에 전달될 수 있습니다.
                </li>
              </ul>
              <p className="mb-4 text-[var(--brand-ink-soft)]">
                웹 내 접수 기능이 제공되는 경우, 여기서 제출한 기관 코드, 링크·제목·출처 또는
                대상 후기 코드와 사유, 선택적으로 입력한 이메일을 Supabase에 저장합니다.
                제출 횟수 제한에는 IP 주소로 만든 시간대별 임시 코드를 사용합니다.
                제안에 IP 주소나 임시 코드를 저장하지 않습니다. 별도 집계 표의 코드는 한 시간마다
                바뀌며 만료된 코드는 다음 정상 접수 시 정리합니다. 웹 또는 iOS에서 외부 제보
                양식을 열면 유치원 이름과 코드가 Google Forms에 전달됩니다. 정정 요청을
                메일로 보내는 경우 수신자는 보낸 주소와 직접 전송한 내용을 확인할 수 있습니다.
              </p>
              <h3 className="font-semibold text-[var(--brand-ink)] mb-2">
                나. 자동 수집 항목 (분석)
              </h3>
              <ul className="list-disc pl-6 text-[var(--brand-ink-soft)] space-y-2">
                <li>
                  앱 이용 분석과 오류 개선에 기기 식별자를 사용합니다.
                  iOS에서는 아래의 분석 설정을 변경할 수 있습니다.
                </li>
                <li>
                  <strong>앱 이용 기록</strong>: 검색, 비교, 공유 등 앱 내
                  상호작용 데이터가 수집될 수 있습니다.
                </li>
                <li>
                  <strong>쿠키(Cookie) 및 로컬 스토리지</strong>: 검색 설정 저장
                  등 편의 기능을 위해 사용됩니다.
                </li>
              </ul>
              <h3 className="font-semibold text-[var(--brand-ink)] mb-2 mt-6">
                다. 분석 서비스 (Mixpanel)
              </h3>
              <div className="bg-[var(--brand-mist)] p-4 rounded-2xl border border-[rgba(203,188,174,0.12)]">
                <ul className="list-disc pl-6 text-[var(--brand-ink-soft)] space-y-2 text-sm">
                  <li>
                    iOS에서는 화면 이동, 검색 방식과 글자 수 구간, 결과 수, 시군구 코드,
                    선택한 유치원 코드, 비교·공유 결과, 질문 개수와 확인 여부를 기록합니다.
                    사용자가 직접 표시한 동네 정정 여부도 기록할 수 있습니다.
                    화면 개선 시험을 하는 버전에서는 기기에 임의로 배정한 그룹과 해당 화면 표시 여부를 기록합니다.
                    분석을 끄면 기기에 저장된 시험 그룹은 삭제됩니다.
                    앱·기기 버전, 기기 모델, 세션 및 공급업체별 기기 식별자(IDFV)를 사용합니다.
                    분석 설정이 있는 버전에서는 검색어 원문, 정확한 좌표, 질문 내용과
                    전화번호를 분석 이벤트에 포함하지 않습니다.
                  </li>
                  <li>
                    같은 유치원을 비교한 후 찜하거나 질문을 저장했는지 기기 안에서 대조합니다.
                    이 기능이 있는 버전은 비교한 원의 코드와 임시 식별자 연결을 7일 이내에만
                    사용하며, 기한이 지나면 다음 앱 시작이나 대조 시 정리합니다.
                    앱 사용 분석을 끄면 이 대조 기록을 지웁니다. 비교 대상 전체 목록은 전송하지 않습니다.
                  </li>
                  <li>
                    이전 iOS 버전에는 일부 숫자를 가린 검색어가 포함될 수 있습니다.
                    기존 기록의 열람·삭제는 아래 문의처로 요청해 주세요.
                  </li>
                  <li>
                    <strong>수집 목적</strong>: 앱 사용성 개선 및 서비스 품질 향상
                  </li>
                  <li>
                    <strong>보존 기간</strong>: 5년
                  </li>
                  <li>
                    <strong>제3자 제공</strong>: Mixpanel Inc. (미국) —
                    <a
                      href="https://mixpanel.com/legal/privacy-policy/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[var(--brand-leaf)] underline ml-1"
                    >
                      Mixpanel 개인정보처리방침
                    </a>
                  </li>
                  <li>
                    기기 식별자를 실명이나 연락처와 연결하지 않습니다.
                    IDFV는 동일한 공급업체의 앱 설치 상태에 따라 달라질 수 있습니다.
                  </li>
                </ul>
              </div>
            </section>

            <section className="mb-8">
              <h2 className="text-xl font-bold text-[var(--brand-ink)] mb-4">
                2. 개인정보의 수집 및 이용 목적
              </h2>
              <ul className="list-disc pl-6 text-[var(--brand-ink-soft)] space-y-2">
                <li>
                  <strong>위치 기반 서비스 제공</strong>: 현재 위치 주변 유치원
                  탐색 및 거리순 정렬
                </li>
                <li>
                  <strong>서비스 개선</strong>: 앱 이용 통계 분석 및 버그 수정
                </li>
              </ul>
            </section>

            <section className="mb-8">
              <h2 className="text-xl font-bold text-[var(--brand-ink)] mb-4">
                3. 개인정보의 보유 및 이용 기간
              </h2>
              <p className="text-[var(--brand-ink-soft)]">
                원칙적으로 개인정보 수집 및 이용 목적이 달성된 후에는 해당
                정보를 지체 없이 파기합니다.
              </p>
              <ul className="list-disc pl-6 text-[var(--brand-ink-soft)] space-y-2 mt-2">
                <li>
                  iOS에서 기기 안정성 기록을 켠 경우에만 iOS가 제공한 앱 버전·빌드별 충돌과
                  멈춤 건수 및 집계 기간을 기기에 보관합니다. 최근 14일, 최대 100개 구간을
                  표시합니다. 지난 기록은 앱을 열거나 진단을 받을 때 정리하며 기능을 끄면
                  지웁니다. 이 기능으로 원본 진단을 저장하거나 분석 서비스에 보내지 않습니다.
                </li>
                <li>
                  웹의 찜·비교 목록과 선택한 상담 질문(질문에 포함된 시각과 완료 여부 포함)은
                  브라우저 안에 보관합니다. 각 목록에서 지우거나 브라우저 사이트 데이터를
                  삭제할 수 있으며, 가족 공유 링크에는 기관 코드만 포함됩니다.
                  웹의 최근 지역에는 직접 선택한 시군구 코드만 10개까지 저장합니다.
                  ‘다른 동네 찾기’에서 기록을 지울 수 있습니다.
                  iOS의 현재 GPS 좌표는 최근 검색에 저장하지 않습니다. 사용자가
                  직접 선택한 지역·장소와 해당 좌표는 기기에 최근 10개까지 저장되며
                  더보기에서 지울 수 있습니다. 찜·비교 목록과 상담 질문은 기기에서
                  삭제할 때까지 보관합니다. 상담 일정을 직접 추가할 때 캘린더 편집기에
                  기관 이름과 시각을 전달하며, 중복 방지를 위해 기관 코드와 저장 시각을
                  기기에 기록합니다. 지난 일정 기록은 다음 실행 시 정리합니다. 캘린더 자체에
                  저장한 일정은 캘린더에서 관리합니다.
                </li>
              </ul>
            </section>

            <section className="mb-8">
              <h2 className="text-xl font-bold text-[var(--brand-ink)] mb-4">
                4. 개인정보의 제3자 제공
              </h2>
              <p className="text-[var(--brand-ink-soft)]">
                검색·지도 및 사용 분석에 필요한 정보는 제1항에서 안내한 서비스에서
                처리됩니다. 비교 링크에는 선택한 원의 코드가 포함됩니다.
                받는 사람이 링크를 다른 사람과 공유할 수 있습니다.
              </p>
            </section>

            <section className="mb-8">
              <h2 className="text-xl font-bold text-[var(--brand-ink)] mb-4">
                5. 이용자의 권리 및 행사 방법
              </h2>
              <p className="text-[var(--brand-ink-soft)] mb-4">
                이용자는 언제든지 위치 권한을 철회할 수 있습니다.
              </p>
              <div className="space-y-4">
                <div>
                  <h3 className="font-semibold text-[var(--brand-ink)] mb-1">
                    iOS (iPhone/iPad)
                  </h3>
                  <p className="text-[var(--brand-ink-soft)] text-sm">
                    설정 &gt; 개인정보 보호 및 보안 &gt; 위치 서비스에서 본 앱의
                    위치 접근 권한 변경. 더보기에서 앱 사용 분석 허용을 끄면
                    이후의 사용 분석을 중단합니다. 이미 전송된 기록의 삭제는 별도로 요청할 수 있습니다.
                  </p>
                </div>
                <div>
                  <h3 className="font-semibold text-[var(--brand-ink)] mb-1">웹 브라우저</h3>
                  <p className="text-[var(--brand-ink-soft)] text-sm">
                    Vercel Web Analytics로 화면 종류별 방문과 기능 사용을 집계합니다.
                    브라우저와 설치형 웹앱, 운영체제 유형, 유입 경로 유형을 구분합니다.
                    탭에서 검색 화면이 준비된 뒤 10분 안에 상세 보기, 내 비교표 보기, 질문 저장을
                    했는지 단계별 한 번씩 집계합니다. 시작 날짜와 단계만 구분하고 이 집계를 위해
                    별도 사용자 번호를 만들거나 검색 기록을 저장하지 않습니다.
                    분석 주소에서 검색어, 좌표, 주소, 기관 코드와 공유 목록을 제외합니다.
                    아래 설정은 이 브라우저에 저장되며 추적 거부 설정을 우선합니다.
                  </p>
                  <WebAnalyticsPreference />
                </div>
                <div>
                  <h3 className="font-semibold text-[var(--brand-ink)] mb-1">Android</h3>
                  <p className="text-[var(--brand-ink-soft)] text-sm">
                    Android 브라우저의 사이트 설정에서 위치 권한을 변경할 수 있습니다.
                    설치형 웹앱은 앱 정보 또는 해당 브라우저의 사이트 설정에서 확인해 주세요.
                  </p>
                </div>
              </div>
            </section>

            <section className="mb-8">
              <h2 className="text-xl font-bold text-[var(--brand-ink)] mb-4">
                6. 문의처
              </h2>
              <p className="text-[var(--brand-ink-soft)]">
                개인정보 관련 문의사항은 아래로 연락해주시기 바랍니다.
              </p>
              <ul className="list-disc pl-6 text-[var(--brand-ink-soft)] space-y-2 mt-2">
                <li>이메일: privacy@kindergarden.kr</li>
              </ul>
            </section>

            <section className="mb-8">
              <h2 className="text-xl font-bold text-[var(--brand-ink)] mb-4">
                7. 개인정보처리방침 변경
              </h2>
              <p className="text-[var(--brand-ink-soft)]">
                최초 시행일은 2026년 1월 27일입니다. 이 안내는 이용 중인 앱과 웹의 버전 및 설정에 따라 달라질 수 있습니다.
              </p>
              <p className="text-[var(--brand-ink-soft)] text-sm mt-2">
                공고일자: 2026년 1월 27일<br />
                시행일자: 2026년 1월 27일
              </p>
            </section>

            <p className="text-[var(--brand-ink-soft)] text-sm mt-12">
              시행일: 2026년 1월 27일
            </p>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
