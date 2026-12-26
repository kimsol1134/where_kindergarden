import type { Kindergarten } from '@/types/kindergarten';

type Transport = Pick<Kindergarten, 'hasBus' | 'busCount' | 'busStatus'>;

/** Older data used the same false/0 pair for a missing row and a negative answer. */
export function busAvailability({ hasBus, busCount, busStatus }: Transport): boolean | null {
  if (hasBus && (!busStatus || busStatus === 'operating')) return true;
  if (hasBus === false && busStatus === 'not_operating' && busCount === 0) return false;
  return null;
}

export function busLabel(school: Transport) {
  switch (busAvailability(school)) {
    case true: return school.busCount > 0 ? '운영 · ' + school.busCount + '대' : '운영 · 대수 확인 필요';
    case false: return '미운영';
    case null: return !school.busStatus && school.hasBus === false && school.busCount === 0 ? '운영 표기 없음' : '확인 필요';
  }
}
