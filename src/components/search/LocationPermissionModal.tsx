'use client';

import { useEffect, useRef } from 'react';
import MapPin from 'lucide-react/dist/esm/icons/map-pin';
import { BodyPortal } from '@/components/common/BodyPortal';
import { useOverlayFocus } from '@/hooks/useOverlayFocus';

interface Props {
  isOpen: boolean;
  onAllow: () => void;
  onDismiss: () => void;
  onSelectDistrict?: () => void;
}

export function LocationPermissionModal({ isOpen, onAllow, onDismiss, onSelectDistrict }: Props) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const allowButtonRef = useRef<HTMLButtonElement>(null);

  useOverlayFocus({
    active: isOpen,
    containerRef: dialogRef,
    initialFocusRef: allowButtonRef,
    onClose: onDismiss,
  });

  useEffect(() => {
    if (!isOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <BodyPortal>
      <div
        className="fixed inset-0 bg-black/40 z-[60]"
        onClick={onDismiss}
        aria-hidden="true"
      />

      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="location-permission-title"
        aria-describedby="location-permission-description"
        tabIndex={-1}
        className="fixed inset-x-[12px] top-1/2 -translate-y-1/2 mx-auto max-h-[90dvh] max-w-sm overflow-y-auto overscroll-contain bg-white rounded-2xl shadow-xl z-[61] p-[16px] text-center sm:p-6"
      >
        <div className="mx-auto mb-[10px] flex size-[52px] items-center justify-center rounded-full bg-[rgba(78,169,109,0.12)]">
          <MapPin className="size-[26px] text-[var(--brand-leaf)]" />
        </div>

        <h3
          id="location-permission-title"
          className="text-lg font-bold text-[var(--brand-ink)] mb-2"
        >
          주변 유치원을 찾기 위해
        </h3>
        <p
          id="location-permission-description"
          className="text-sm text-[var(--brand-ink-soft)] mb-6 leading-relaxed"
        >
          주변 검색과 거리 계산에 현재 위치를 쓸 수 있어요. GPS 좌표는 이 기기에 저장하지 않아요.
          지도와 주소 검색에는 카카오가 위치를 처리할 수 있어요. 권한 없이도 동네를 직접 고를 수 있어요.
        </p>

        <div className="flex flex-col gap-2">
          <button
            ref={allowButtonRef}
            onClick={onAllow}
            className="w-full rounded-xl bg-[var(--brand-leaf)] py-3 text-sm font-bold text-white shadow-[0_18px_36px_rgba(78,169,109,0.24)] transition-colors hover:bg-[var(--brand-leaf-deep)] active:scale-[0.98]"
          >
            위치 허용하기
          </button>
          {onSelectDistrict && <button onClick={onSelectDistrict}
            className="min-h-[44px] w-full rounded-xl border border-emerald-800 px-3 py-2 text-sm font-bold text-emerald-900">
            위치 없이 동네 선택
          </button>}
          <button
            onClick={onDismiss}
            className="w-full rounded-xl py-3 text-sm font-medium text-[var(--brand-ink-soft)] hover:bg-gray-50 transition-colors"
          >
            나중에
          </button>
        </div>
      </div>
    </BodyPortal>
  );
}
