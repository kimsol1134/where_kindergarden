import type { KindergartenRaw } from '@/stores/kindergartenStore';
import type { Kindergarten } from '@/types';
import { parseHours } from './hours';
import { calculateDistance } from '@/lib/geo';

export function similarSchools(origin: Kindergarten, rows: KindergartenRaw[], limit = 3) {
  if (limit < 1) return [];
  const base = parseHours(origin.operationHours);
  return rows.flatMap(row => {
    if (row.kindercode === origin.kindercode) return [];
    const distance = calculateDistance(origin, row);
    if (distance > 5) return [];
    const hours = parseHours(row.operation_hours);
    const difference = base && hours ? Math.abs(base.end - hours.end) : null;
    const group = difference === null ? 2 : difference <= 30 ? 0 : 1;
    const time = difference === null ? '종료 시각 확인 필요'
      : difference === 0 ? '공시 종료 시각 같음' : '공시 종료 ' + difference + '분 차이';
    return [{ row, group, distance, reason: '담은 원에서 직선 ' + distance.toFixed(1) + 'km · ' + time }];
  }).sort((a, b) => a.group - b.group || a.distance - b.distance || a.row.kindercode.localeCompare(b.row.kindercode)).slice(0, limit);
}
