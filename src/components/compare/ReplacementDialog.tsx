'use client';

import { useEffect, useRef, useState } from 'react';
import { useCompareStore } from '@/stores/compareStore';

export function ReplacementDialog() {
  const pending = useCompareStore(s => s.pending);
  return pending ? <ChooseSlot key={pending.candidate.kindercode} /> : null;
}

function ChooseSlot() {
  const ref = useRef<HTMLDialogElement>(null);
  const { pending, replaceItem, cancelReplacement } = useCompareStore();
  const [choice, setChoice] = useState('');
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  if (!pending) return null;
  const selected = pending.before.find(row => row.kindercode === choice);
  return (
    <dialog ref={ref} onCancel={cancelReplacement} aria-labelledby="swap-title"
      className="m-auto max-h-[85dvh] w-[min(92vw,29rem)] overflow-y-auto rounded-3xl bg-white p-5 text-slate-800 shadow-xl backdrop:bg-black/40">
      <h2 id="swap-title" className="text-lg font-bold">교체할 원을 선택해 주세요</h2>
      <p className="mt-2 text-sm">비교에는 세 곳까지 담을 수 있어요. 찜 목록은 그대로 유지됩니다.</p>
      <fieldset className="my-4 space-y-2">
        <legend className="mb-2 text-sm font-bold">새로 담을 원 · {pending.candidate.name}</legend>
        {pending.before.map((item, index) => (
          <label key={item.kindercode} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl bg-slate-50 p-3">
            <input type="radio" name="outgoing" value={item.kindercode} checked={choice === item.kindercode}
              onChange={event => setChoice(event.target.value)} className="size-5 shrink-0 accent-emerald-700" />
            <span>{index + 1}. {item.name} <span className="block text-xs text-slate-600">{item.address}</span></span>
          </label>
        ))}
      </fieldset>
      {selected && <p role="status" className="mb-4 text-sm text-emerald-900">{selected.name} → {pending.candidate.name}</p>}
      <div className="flex gap-3">
        <button onClick={cancelReplacement} className="min-h-11 flex-1 rounded-xl bg-slate-100">취소</button>
        <button disabled={!selected} onClick={() => replaceItem(choice)}
          className="min-h-11 flex-1 rounded-xl bg-emerald-800 font-bold text-white disabled:bg-slate-300 disabled:text-slate-700">교체하기</button>
      </div>
    </dialog>
  );
}

export function UndoComparison() {
  const { undo, items, undoReplacement } = useCompareStore();
  if (undo?.after !== items) return null;
  return <button onClick={undoReplacement} className="min-h-11 px-2 text-sm font-bold text-emerald-800 underline">교체 취소</button>;
}
