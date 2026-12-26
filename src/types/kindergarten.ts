export type BusDisclosure = 'operating' | 'not_operating' | 'unknown';

/**
 * 유치원/어린이집 관련 타입 정의
 */

/** 기관 유형 */
export type InstitutionType = 'public' | 'private' | 'home';

/** 급식 방식 */
export type MealType = 'direct' | 'outsourced' | 'none';

/** 좌표 */
export interface Coordinates {
  lat: number;
  lng: number;
}

/** 유치원 기본 정보 */
export interface Kindergarten {
  kindercode: string;
  name: string;
  type: InstitutionType;
  address: string;
  lat: number;
  lng: number;
  distance: number; // km
  sidoCode: string; // 시도 코드
  sigunguCode: string; // 시군구 코드

  // 정원/현원
  capacity: number; // 비교 기준 정원
  authorizedCapacity?: number | null;
  currentCount: number; // 현원

  // 연령별 학급 수
  classCountAge3: number;
  classCountAge4: number;
  classCountAge5: number;

  // 연령별 정원
  capacityAge3: number;
  capacityAge4: number;
  capacityAge5: number;

  // 연령별 현원
  currentAge3: number;
  currentAge4: number;
  currentAge5: number;

  // 혼합반
  classCountMix: number;
  capacityMix: number;
  currentMix: number;

  // 특수학급
  capacitySpecial: number;
  currentSpecial: number;

  // 운영 정보
  hasBus: boolean;
  busStatus?: BusDisclosure;
  busCount: number;
  mealType: MealType;
  hasAfterSchool: boolean;
  establishDate: string; // 설립일

  // 시설 정보
  areaPerChild: number; // 정원 1인당 교실 면적 (㎡)
  hasPlayground: boolean;
  buildingYear: number | null; // 건축년도
  floorInfo: string | null; // 층 정보
  classroomArea: number; // 교실 면적
  indoorPlaygroundArea: number; // 실내체육장 면적
  outdoorPlaygroundArea: number; // 실외놀이터 면적

  // 교직원 정보
  teacherCount: number;
  seniorTeacherCount: number; // 이 기관에서 4년 이상 근무한 교사 수

  // 안전 정보
  cctvCount: number;

  // 연락처
  phone: string | null;
  homepage: string | null;
  operationHours: string | null;
}

/** 검색 결과 */
export interface SearchResult {
  count: number;
  items: Kindergarten[];
}

/** 검색 파라미터 */
export interface SearchParams {
  lat: number;
  lng: number;
  radius: number;
  type?: 'all' | 'kindergarten' | 'daycare';
}

/** 비교 데이터 */
export interface ComparisonData {
  ids: string[];
  items: Kindergarten[];
}

/** 반경 옵션 (km) */
export const RADIUS_MIN = 1;
export const RADIUS_MAX = 10;
export const RADIUS_DEFAULT = 3;
export type RadiusOption = number;
