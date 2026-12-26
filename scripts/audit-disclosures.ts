/**
 * pnpm exec tsx scripts/audit-disclosures.ts > disclosures.json
 * Count ambiguous public fields locally. No IDs, names, addresses or user data.
 * Zeros include real zeros and placeholders. Counts overlap and must not be summed.
 */
import { readFileSync } from 'node:fs';
import type { KindergartenRaw } from '../src/stores/kindergartenStore';
import { schoolDial, schoolHomepage } from '../src/lib/school-contact';
import { classCapacity } from '../src/lib/capacity-disclosure';
import { busAvailability } from '../src/lib/bus-disclosure';

const data: KindergartenRaw[] = JSON.parse(readFileSync('public/data/kindergartens.json', 'utf8'));
const meta = JSON.parse(readFileSync('public/data/kindergartens.meta.json', 'utf8'));
if (data.length === 0 || data.length !== meta.totalCount || new Set(data.map(row => row.kindercode)).size !== data.length)
  throw new Error('기관 수 또는 고유 코드가 일치하지 않습니다.');

const fields: Record<string, (row: KindergartenRaw) => boolean> = {
  '차량 운영 여부 미확정': row => busAvailability({ hasBus: row.has_bus, busCount: row.bus_count, busStatus: row.bus_status }) === null,
  '차량 운영 표기 · 대수 확인 필요': row => row.has_bus && !row.bus_count,
  '급식 방식 미제공': row => !row.meal_type,
  '방과후 참여 또는 학급 표기 없음': row => !row.has_after_school,
  '교사 수 0': row => !row.teacher_count,
  '현 기관 4년 이상 근무 교사 수가 직위별 교사 합계 초과': row => row.senior_teacher_count > row.teacher_count,
  '실내체육장 면적 0': row => !row.indoor_playground_area,
  '실외놀이터 면적 0': row => !row.outdoor_playground_area,
  '교실 면적 0': row => !row.classroom_area,
  '정원 1인당 교실 면적 0': row => !row.area_per_child,
  'CCTV 대수 0': row => !row.cctv_count,
  '정원 0': row => !row.capacity,
  '인가 총정원 별도 값 없음': row => row.authorized_capacity == null,
  '비교 기준 정원이 학급별 합계 초과': row => row.capacity > (classCapacity(row) ?? Infinity),
  '현원과 연령별·혼합·특수 합계 불일치': row => row.current_count !==
    row.current_age3 + row.current_age4 + row.current_age5 + row.current_mix + row.current_special,
  '현원 0': row => !row.current_count,
  '현원이 정원 초과': row => row.current_count > row.capacity,
  '운영시간 미제공': row => !row.operation_hours,
  '연락처 미제공': row => !row.phone,
  '연락처 표기 있으나 단일 전화번호 확인 필요': row => !!row.phone && !schoolDial(row.phone),
  '홈페이지 표기 있으나 주소 형식 확인 필요': row => !!row.homepage && !schoolHomepage(row.homepage),
};

console.log(JSON.stringify({
  source: meta.source, sourceLabel: meta.sourceLabel, collectedAt: meta.collectedAt,
  note: '항목별 중복 포함. 0에는 실제 0과 미제공이 섞여 있으며 운영 여부를 단정할 수 없습니다.',
  schools: data.length,
  counts: Object.fromEntries(Object.entries(fields).map(([title, matches]) => [title, data.filter(matches).length])),
}, null, 2));
