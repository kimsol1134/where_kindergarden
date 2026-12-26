import { busAvailability } from '../bus-disclosure';
import type { Kindergarten } from '@/types';

export interface CompareCandidateInsight {
  kindercode: string;
  name: string;
  reasons: string[];
  cautions: string[];
}

export function getCompareCandidateInsights(items: Kindergarten[]): CompareCandidateInsight[] {
  const maxArea = new Set(items.map(item => item.areaPerChild)).size > 1 && items.every(item => item.areaPerChild > 0)
    ? Math.max(...items.map(item => item.areaPerChild)) : 0;

  const maxBusCount = new Set(items.map(item => item.busCount)).size > 1 && items.every(item => busAvailability(item) !== null && (!item.hasBus || item.busCount > 0))
    ? Math.max(...items.map(item => item.busCount)) : 0;

  return items.map((item) => {
    const reasons: string[] = [];
    const cautions: string[] = [];

    if (item.distance >= 0 && item.distance <= 1) {
      reasons.push('직선거리 1km 이내');
    } else if (item.distance >= 0 && item.distance <= 2) {
      reasons.push('직선거리 2km 이내');
    }

    if (busAvailability(item)) {
      reasons.push(maxBusCount > 0 && item.busCount === maxBusCount ? '공시 통학차량 수 최다' : '통학차량 운영');
    } else {
      cautions.push(busAvailability(item) === false ? '통학차량 미운영' : '통학차량 운영 여부 확인 필요');
    }

    if (item.hasAfterSchool) {
      reasons.push('방과후 과정 운영');
    } else {
      cautions.push('방과후 운영 여부 확인 필요');
    }

    if (item.mealType === 'direct') {
      reasons.push('직영급식');
    } else if (item.mealType === 'none') {
      cautions.push('급식 방식 확인 필요');
    }

    if (item.areaPerChild > 0 && item.areaPerChild === maxArea) {
      reasons.push('정원 1인당 교실 면적 가장 넓음');
    }

    return {
      kindercode: item.kindercode,
      name: item.name,
      reasons: reasons.slice(0, 3),
      cautions: cautions.slice(0, 2),
    };
  });
}

export function getConsultationQuestions(items: Kindergarten[]): string[] {
  const questions = new Set<string>();

  if (items.some(item => busAvailability(item) !== false)) {
    questions.add('우리 주소 기준 통학차량 노선과 승하차 시간을 확인하세요.');
  }

  if (items.some((item) => item.hasAfterSchool)) {
    questions.add('방과후 과정 종료 시간, 비용, 방학 중 운영 여부를 물어보세요.');
  }

  questions.add('희망 연령의 현재 결원과 추가모집 가능 여부를 전화로 확인하세요.');
  questions.add('특별활동비, 현장학습비 등 월 추가 비용을 확인하세요.');
  questions.add('급식 알레르기 대응과 간식 제공 방식을 확인하세요.');

  return Array.from(questions).slice(0, 5);
}
