import { busAvailability } from '@/lib/bus-disclosure';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { collectionKeys, collectionStorage } from '@/lib/local-collections';
import { parseHours, timeLabel, type SchoolHours } from '@/lib/search/hours';
import type { Kindergarten } from '@/types';

export interface Question {
  id: string;
  kindercode: string;
  school: string;
  text: string;
  done: boolean;
}

export function questionsFor(school: Kindergarten, hours?: SchoolHours): Question[] {
  const make = (kind: string, text: string, ...times: number[]): Question => ({
    id: [school.kindercode, kind, ...times].join('/'),
    kindercode: school.kindercode, school: school.name, text, done: false,
  });
  const result = hours ? [
    make('arrival', timeLabel(hours.start) + '에 등원할 수 있나요? 아침 돌봄 자격은 어떻게 되나요?', hours.start),
    make('departure', timeLabel(hours.end) + ' 하원은 별도 신청이 필요한가요?', hours.end),
  ] : [
    make('arrival', '실제로 가장 일찍 등원할 수 있는 시각은 언제인가요?'),
    make('departure', '하원 마감 시각과 늦어질 때의 절차는 어떻게 되나요?'),
  ];
  const disclosed = parseHours(school.operationHours);
  if (hours && hours.end === disclosed?.end && hours.start !== disclosed.start) result.reverse();
  result.push(make('care', '방과후·연장 돌봄 대상, 신청 방법과 추가 비용은 어떻게 되나요?'));
  if (busAvailability(school) !== false) result.push(make('transport', '우리 동네에 통학차량이 오나요? 등원·하원 정류장과 시각을 알려주세요.'));
  if (school.mealType === 'none') result.push(make('meal', '급식과 간식은 어떻게 제공하나요? 식품 알레르기 대응 방법도 알려주세요.'));
  result.push(hours
    ? make('vacation', '방학에도 ' + timeLabel(hours.start) + ' 등원과 ' + timeLabel(hours.end) + ' 하원이 가능한가요?', hours.start, hours.end)
    : make('vacation', '방학 중에도 돌봄을 운영하나요? 쉬는 기간이 있나요?'));
  result.push(make('admission', '지금 지원 가능한 연령과 대기 절차, 필요한 서류는 무엇인가요?'));
  return result;
}

interface ConsultationState {
  items: Question[];
  hideResume: boolean;
  setHideResume: (hidden: boolean) => void;
  save: (entries: Question[]) => number;
  toggle: (id: string) => void;
  remove: (id: string) => void;
  clear: () => void;
}

export const useConsultationStore = create<ConsultationState>()(persist((set, get) => ({
  items: [],
  hideResume: false,
  setHideResume: hideResume => set({ hideResume }),
  save(entries) {
    const current = get().items;
    const known = new Set(current.map(row => row.id));
    const fresh = entries.filter(item => {
      if (known.has(item.id)) return false;
      known.add(item.id);
      return true;
    });
    if (fresh.length > 0) set({ items: [...current, ...fresh] });
    return fresh.length;
  },
  toggle: id => set(state => ({
    items: state.items.map(item => item.id === id ? { ...item, done: !item.done } : item),
  })),
  remove: id => set(state => ({ items: state.items.filter(item => item.id !== id) })),
  clear: () => set({ items: [] }),
}), {
  name: collectionKeys.questions,
  storage: collectionStorage(),
  partialize: ({ items, hideResume }) => ({ items, hideResume }),
  merge(persisted, current) {
    const saved = persisted as Partial<ConsultationState> | null;
    const items = Array.isArray(saved?.items) ? saved.items.filter(entry => entry &&
      typeof entry.kindercode === 'string' && typeof entry.school === 'string' &&
      typeof entry.text === 'string' && typeof entry.id === 'string' && typeof entry.done === 'boolean') : [];
    return { ...current, items: Array.from(new Map(items.map(item => [item.id, item])).values()),
      hideResume: saved?.hideResume === true };
  },
}));

export function bySchool(items: Question[]) {
  const groups = new Map<string, Question[]>();
  for (const item of items) {
    const list = groups.get(item.kindercode) ?? [];
    list.push(item);
    groups.set(item.kindercode, list);
  }
  return Array.from(groups, ([id, rows]) => ({
    id, rows: [...rows].sort((a, b) => Number(a.done) - Number(b.done)),
    pending: rows.filter(item => !item.done).length,
  })).sort((a, b) => b.pending - a.pending);
}
