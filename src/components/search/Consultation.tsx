'use client';

import { useState } from 'react';
import { schoolDial } from '@/lib/school-contact';
import { getKindergartenInfoUrl } from '@/lib/utils/kindergarten-url';
import { measureWeb } from '@/lib/web-milestones';
import { ActionDialog } from '@/components/common/ActionDialog';
import { questionsFor, useConsultationStore, bySchool } from '@/stores/consultationStore';
import { useKindergartenStore, useSearchStore } from '@/stores';
import { storageWarning } from '@/lib/local-collections';
import { fitNote, parseHours } from '@/lib/search/hours';
import type { Kindergarten } from '@/types';

export function ConsultationButton({ school, source = 'detail' }: { school: Kindergarten; source?: 'detail' | 'compare' }) {
  const [action, setAction] = useState<'choose' | 'view' | null>(null);
  const [notice, setNotice] = useState('');
  const close = () => { setAction(null); setNotice(''); };
  return (
    <>
      <button aria-haspopup="dialog" onClick={() => setAction('choose')}
        className="min-h-11 rounded-xl bg-emerald-50 px-3 text-left text-sm font-semibold text-emerald-900">
        {school.name} 상담 질문 고르기
      </button>
      {action === 'choose' && <QuestionChoices source={source} school={school} onClose={close}
        onList={message => { setNotice(message); setAction('view'); }} />}
      {action === 'view' && <Checklist onClose={close} notice={notice} />}
    </>
  );
}

function QuestionChoices({ school, onClose, onList, source }: {
  source: 'detail' | 'compare';
  school: Kindergarten; onClose: () => void; onList: (message: string) => void;
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const { items, save } = useConsultationStore();
  const hours = useSearchStore(s => s.filters.hours);
  const saved = new Set(items.map(row => row.id));
  const options = questionsFor(school, hours);
  const add = () => {
    const added = save(options.filter(item => selected.includes(item.id)));
    if (added > 0 && !storageWarning()) measureWeb({ name: 'Question Saved', source });
    onList(storageWarning() ? '저장 공간이 부족해 브라우저를 닫으면 질문이 사라질 수 있어요.'
      : added > 0 ? '새 질문 ' + added + '개를 이 기기에 저장했어요.' : '이미 저장한 질문이에요.');
  };
  return (
    <ActionDialog title="상담 질문 고르기" onClose={onClose}>
      <h3 className="text-base font-bold">{school.name}</h3>
      {hours && <p className="rounded-xl bg-emerald-50 p-3">{fitNote(parseHours(school.operationHours), hours)}</p>}
      <p>선택한 질문과 질문에 포함된 시각만 이 기기에 저장해요. 가족에게 보내는 비교 링크에는 담지 않아요.</p>
      <fieldset className="divide-y divide-slate-100">
        <legend className="sr-only">저장할 질문</legend>
        {options.map(option => {
          const exists = saved.has(option.id);
          return (
            <label key={option.id} className="flex min-h-12 items-center gap-3 py-3">
              <input type="checkbox" disabled={exists} checked={exists || selected.includes(option.id)}
                onChange={() => setSelected(prev => prev.includes(option.id)
                  ? prev.filter(id => id !== option.id) : [...prev, option.id])}
                className="size-5 shrink-0 accent-emerald-700" />
              <span>{option.text} {exists && <strong>저장됨</strong>}</span>
            </label>
          );
        })}
      </fieldset>
      <div className="flex flex-wrap items-center gap-3">
        {items.length > 0 && <button onClick={() => onList('')} className="min-h-11 px-2 underline">내 질문 보기</button>}
        <button onClick={add} disabled={!selected.length}
          className="min-h-12 flex-1 rounded-xl bg-emerald-800 px-3 font-bold text-white disabled:bg-slate-200 disabled:text-slate-600">
          질문 {selected.length}개 저장
        </button>
      </div>
    </ActionDialog>
  );
}

export function Checklist({ onClose, notice }: { onClose: () => void; notice?: string }) {
  const { items, remove, toggle, clear, hideResume, setHideResume } = useConsultationStore();
  const { getByKindercode } = useKindergartenStore();
  const groups = bySchool(items);
  const pending = items.filter(item => !item.done).length;
  return (
    <ActionDialog title="내 상담 질문" onClose={onClose}>
      {notice && <p role="status" className="rounded-xl bg-emerald-50 p-3">{notice}</p>}
      <p className="font-bold">미확인 {pending}개 · 완료 {items.length - pending}개</p>
      {!items.length && <p>원 상세 또는 비교표에서 상담할 질문을 먼저 골라 주세요.</p>}
      {groups.map(group => {
        const school = getByKindercode(group.id);
        const name = school?.name ?? group.rows[0].school;
        const number = schoolDial(school?.phone);
        return (
          <section key={group.id} className="rounded-2xl border border-slate-200 p-4">
            <h3 className="font-bold">{name} · 미확인 {group.pending}개</h3>
            {number
              ? <a className="inline-flex min-h-11 items-center font-semibold text-emerald-800 underline" href={'tel:' + number}>
                  {school?.phone} 전화 앱 열기
                </a> : school ? (
                  <a className="inline-flex min-h-11 items-center font-semibold text-emerald-800 underline"
                    href={getKindergartenInfoUrl({ name: school.name, sidoCode: school.sido_code, sigunguCode: school.sigungu_code })} target="_blank" rel="noopener noreferrer">
                    유치원알리미에서 전화번호 확인
                  </a>
                ) : <p className="my-3 text-slate-600">전화번호 확인 필요</p>}
            <ul className="divide-y divide-slate-100">
              {group.rows.map(row => (
                <li key={row.id} className="py-3">
                  <p>{row.text}</p>
                  <div className="flex justify-between gap-3">
                    <button className="min-h-11 text-left font-semibold text-emerald-800" aria-pressed={row.done}
                      onClick={() => toggle(row.id)}>{row.done ? '완료됨 · 완료 취소' : '확인 완료'}</button>
                    <button className="min-h-11 min-w-11 text-slate-700 underline"
                      onClick={() => { if (confirm('이 질문을 지울까요?')) remove(row.id); }}>삭제</button>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      <label className="flex min-h-11 items-center gap-3">
        <input type="checkbox" checked={!hideResume} onChange={() => setHideResume(!hideResume)} className="size-5 accent-emerald-800" />
        탐색에서 이어보기 표시
      </label>
      {items.length > 0 && <button className="min-h-11 text-rose-800 underline" onClick={() => {
        if (confirm('모든 원의 상담 질문과 완료 표시를 지울까요?')) clear();
      }}>모든 질문 삭제</button>}
    </ActionDialog>
  );
}

export function ChecklistButton({ label = '내 상담 질문' }: { label?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)} className="min-h-11 shrink-0 rounded-full border border-emerald-100 bg-white px-3 text-xs font-bold text-emerald-900"
        aria-haspopup="dialog">{label}</button>
      {open && <Checklist onClose={() => setOpen(false)} />}
    </>
  );
}
