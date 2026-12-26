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
      className="m-auto whitespace-normal max-h-[86dvh] w-[min(94vw,33rem)] overflow-y-auto overscroll-contain rounded-3xl bg-white px-5 pb-5 text-slate-800 shadow-xl backdrop:bg-slate-950/45">
      <header className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-slate-100 bg-white py-3">
        <h2 className="text-lg font-bold" id={heading}>{title}</h2>
        <button onClick={onClose} className="min-h-11 min-w-11 shrink-0 text-sm font-semibold">닫기</button>
      </header>
      <div className="mt-4 space-y-4 text-sm leading-relaxed">{children}</div>
    </dialog>
  );
}
