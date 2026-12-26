'use client';

import { useId, useLayoutEffect, useRef, type ReactNode } from 'react';

export function ActionDialog({ children, title, onClose }: {
  children: ReactNode; title: string; onClose: () => void;
}) {
  const heading = useId();
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => { dialog?.close(); };
  }, []);
  return (
    <dialog ref={ref} aria-labelledby={heading} onCancel={event => { event.preventDefault(); onClose(); }}
      className="m-auto whitespace-normal max-h-[86dvh] w-[min(94vw,33rem)] overflow-y-auto overscroll-contain rounded-3xl bg-white px-[14px] pb-[16px] sm:px-5 sm:pb-5 text-slate-800 shadow-xl backdrop:bg-slate-950/45">
      <header className="sticky top-0 z-10 flex items-center justify-between gap-[6px] border-b border-slate-100 bg-white py-[6px]">
        <h2 className="text-base font-bold leading-snug sm:text-lg" id={heading}>{title}</h2>
        <button onClick={onClose} className="min-h-[44px] min-w-[44px] shrink-0 text-sm font-semibold">닫기</button>
      </header>
      <div className="mt-4 space-y-4 text-sm leading-relaxed">{children}</div>
    </dialog>
  );
}
