import { describe, expect, it } from 'vitest';
import { getCompareCandidateInsights, getConsultationQuestions } from '../compare-insights';
import type { Kindergarten } from '@/types';

function makeKindergarten(overrides: Partial<Kindergarten>): Kindergarten {
  return {
    kindercode: 'K001',
    name: '테스트유치원',
    type: 'private',
    address: '서울시',
    lat: 37,
    lng: 127,
    distance: 0.8,
    sidoCode: '11',
    sigunguCode: '11680',
    capacity: 100,
    currentCount: 90,
    classCountAge3: 0,
    classCountAge4: 0,
    classCountAge5: 0,
    capacityAge3: 0,
    capacityAge4: 0,
    capacityAge5: 0,
    currentAge3: 0,
    currentAge4: 0,
    currentAge5: 0,
    classCountMix: 0,
    capacityMix: 0,
    currentMix: 0,
    capacitySpecial: 0,
    currentSpecial: 0,
    hasBus: true,
    busCount: 2,
    mealType: 'direct',
    hasAfterSchool: true,
    establishDate: '20200101',
    areaPerChild: 5,
    hasPlayground: true,
    buildingYear: 2020,
    floorInfo: null,
    classroomArea: 0,
    indoorPlaygroundArea: 0,
    outdoorPlaygroundArea: 0,
    teacherCount: 0,
    seniorTeacherCount: 0,
    cctvCount: 0,
    phone: null,
    homepage: null,
    operationHours: null,
    ...overrides,
  };
}

describe('compare insights', () => {
  it('summarizes candidate reasons and cautions', () => {
    const insights = getCompareCandidateInsights([
      makeKindergarten({ kindercode: 'K001', name: '가온유치원' }),
      makeKindergarten({
        kindercode: 'K002',
        name: '봄빛유치원',
        distance: 2.5,
        hasBus: false,
        busCount: 0,
        busStatus: 'not_operating',
        hasAfterSchool: false,
        mealType: 'outsourced',
        areaPerChild: 6,
      }),
    ]);

    expect(insights[0].reasons).toContain('직선거리 1km 이내');
    expect(insights[1].reasons).toContain('정원 1인당 교실 면적 가장 넓음');
    expect(insights[1].cautions).toContain('통학차량 미운영');
  });

  it('does not make a comparison claim against an unknown value or call missing transport unavailable', () => {
    const [known, unknown] = getCompareCandidateInsights([
      makeKindergarten({ distance: 3, hasAfterSchool: false, mealType: 'outsourced' }),
      makeKindergarten({ kindercode: 'U', hasBus: false, busCount: 0, areaPerChild: 0, mealType: 'none' }),
    ]);
    expect(known.reasons).not.toContain('공시 통학차량 수 최다');
    expect(known.reasons).not.toContain('정원 1인당 교실 면적 가장 넓음');
    expect(unknown.cautions).toContain('통학차량 운영 여부 확인 필요');
    expect(unknown.cautions).toContain('급식 방식 확인 필요');
  });

  it('avoids a claim of superiority for tied amenities or a larger enrollment gap', () => {
    const shared = { distance: 3, mealType: 'outsourced' as const, hasAfterSchool: false };
    const rows = getCompareCandidateInsights([
      makeKindergarten({ ...shared, capacity: 300 }), makeKindergarten({ ...shared, kindercode: 'U', capacity: 125 }),
    ]);
    for (const row of rows) expect(row.reasons).toEqual(['통학차량 운영']);
  });

  it('creates consultation questions from compared items', () => {
    const questions = getConsultationQuestions([makeKindergarten({})]);

    expect(questions).toContain('우리 주소 기준 통학차량 노선과 승하차 시간을 확인하세요.');
    expect(questions).toContain('희망 연령의 현재 결원과 추가모집 가능 여부를 전화로 확인하세요.');
  });
});
