'use client';

import { busLabel } from '@/lib/bus-disclosure';
import { useRef, useState } from 'react';
import type { Kindergarten } from '@/types';
import ArrowLeft from 'lucide-react/dist/esm/icons/arrow-left';
import Link2 from 'lucide-react/dist/esm/icons/link-2';
import MessageCircle from 'lucide-react/dist/esm/icons/message-circle';
import Share2 from 'lucide-react/dist/esm/icons/share-2';
import { useRouter } from 'next/navigation';
import { BrandMark } from '@/components/common/BrandMark';
import { copyShareUrl, generateCompareShareUrl, shareToKakao } from '@/lib/share/kakaoShare';
import { useCompareStore } from '@/stores';

interface CompareHeaderProps {
  items: Kindergarten[];
  readOnly: boolean;
  canShare: boolean;
}

export function CompareHeader({ items, readOnly, canShare }: CompareHeaderProps) {
  const router = useRouter();
  const { clearAll } = useCompareStore();
  const preview = useRef<HTMLDialogElement>(null);
  const [status, setStatus] = useState('');

  const handleClearAll = () => {
    if (!confirm('비교 목록을 모두 삭제할까요?')) return;
    clearAll();
    router.push('/search');
  };

  const kindercodes = items.map((item) => item.kindercode);

  const title = items.map(item => item.name).join(' · ') + ' 비교표';
  const handleKakaoShare = () => {
    const handedOff = shareToKakao({ title, description: '공시 운영시간과 통학차량 등 공개된 정보를 비교해 보세요.', compareIds: kindercodes });
    setStatus(handedOff ? '카카오톡으로 전달을 요청했어요. 전송 여부는 카카오톡에서 확인하세요.'
      : '카카오톡을 열 수 없어요. 다시 시도하거나 링크를 복사해 주세요.');
  };

  const handleSystemShare = async () => {
    if (!navigator.share) {
      setStatus('이 환경은 기기 공유를 지원하지 않아요. 아래 링크 복사를 이용해 주세요.');
      return;
    }
    try {
      await navigator.share({ title, url: generateCompareShareUrl(kindercodes) });
      setStatus('기기 공유 절차를 마쳤어요.');
    } catch (error) {
      setStatus(error instanceof Error && error.name === 'AbortError'
        ? '공유를 취소했어요.' : '공유를 열 수 없어요. 다시 시도하거나 링크를 복사해 주세요.');
    }
  };

  const handleCopyLink = async () => {
    const success = await copyShareUrl(kindercodes);
    setStatus(success ? '링크를 복사했어요.' : '자동 복사가 안 돼요. 아래 링크를 길게 눌러 복사해 주세요.');
  };

  return (
    <>
      <header className="safe-top-offset z-30 px-[8px] pt-[8px] sm:sticky sm:px-4 sm:pt-3">
        <div className="brand-shell mx-auto flex max-w-5xl items-center justify-between gap-[6px] rounded-[2rem] px-[8px] py-[6px] sm:gap-4 sm:px-4 sm:py-3">
          <div className="flex min-w-0 items-center gap-3">
            <button
              onClick={() => router.back()}
              className="rounded-full bg-white/80 min-w-[44px] min-h-[44px] flex items-center justify-center text-[var(--brand-ink)] transition-colors hover:bg-white"
              aria-label="뒤로 가기"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <div className="hidden min-w-0 sm:block">
              <BrandMark compact labelClassName="hidden sm:block text-base" />
              <p className="mt-1 whitespace-nowrap text-xs text-[var(--brand-ink-soft)]">최대 3곳 비교 및 공유</p>
            </div>
          </div>

          <div className="flex min-w-0 flex-wrap items-center justify-end gap-[6px] sm:gap-2">
            <span className="text-xs sm:text-sm text-[var(--brand-ink-soft)]">
              <span className="font-bold text-emerald-800">{items.length}</span> / 3곳<span className="max-sm:sr-only"> 비교 중</span>
            </span>
            {items.length >= 2 && canShare && (
              <button onClick={() => { setStatus(''); preview.current?.showModal(); }}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-emerald-800 text-white"
                aria-label="공유하기" aria-haspopup="dialog">
                <Share2 className="size-[20px]" />
              </button>
            )}
            {!readOnly && items.length > 0 && (
              <button onClick={handleClearAll}
                className="whitespace-nowrap rounded-full border border-gray-200 bg-white px-[10px] py-[6px] min-h-[44px] text-xs font-semibold">
                전체 삭제
              </button>
            )}
          </div>
        </div>
      </header>

      {items.length >= 2 && canShare && (
        <dialog ref={preview} aria-labelledby="share-preview-title"
          className="m-auto max-h-[90dvh] w-[min(92vw,28rem)] overflow-y-auto rounded-3xl bg-white p-[14px] sm:p-5 shadow-xl backdrop:bg-slate-900/40">
          <div className="flex items-center justify-between">
            <h2 id="share-preview-title" className="text-lg font-bold">공유할 비교표 미리보기</h2>
            <button onClick={() => preview.current?.close()} className="min-h-[44px] min-w-[44px] shrink-0 px-[4px] text-sm">닫기</button>
          </div>
          <ol className="my-3 space-y-3 rounded-2xl bg-slate-50 p-4">
            {items.map(school => (
              <li key={school.kindercode}>
                <p className="font-semibold">{school.name}</p>
                <p className="text-sm text-slate-600">{school.operationHours || '시간 확인 필요'} · 통학차량 {busLabel(school)}</p>
              </li>
            ))}
          </ol>
          <p className="text-sm leading-relaxed text-slate-700">링크에는 원 코드만 담겨요. 위치와 개인 메모는 포함되지 않아요. 받은 사람은 로그인 없이 최신 공개 자료를 볼 수 있어요.</p>
          <div className="my-4 grid gap-2">
            <button onClick={handleSystemShare} className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-emerald-800 text-white">
              <Share2 className="h-4 w-4" />기기 공유
            </button>
            <button onClick={handleKakaoShare} className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-yellow-300 text-slate-900">
              <MessageCircle className="h-4 w-4" />카카오톡 공유
            </button>
            <button onClick={handleCopyLink} className="flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-300">
              <Link2 className="h-4 w-4" />링크 복사
            </button>
          </div>
          <p role="status" className="mb-2 text-sm text-slate-700">{status}</p>
          <input readOnly value={generateCompareShareUrl(kindercodes)} onFocus={event => event.target.select()}
            aria-label="공유할 비교 링크" className="w-full rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs" />
        </dialog>
      )}
    </>
  );
}
