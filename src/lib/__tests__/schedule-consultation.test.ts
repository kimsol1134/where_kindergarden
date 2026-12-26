import { beforeEach, describe, expect, it } from 'vitest';
import { covers, fitNote, hoursComparison, parseHours, timeSuggestions } from '@/lib/search/hours';
import { localCollections } from '@/lib/local-collections';
import { bySchool, questionsFor, useConsultationStore } from '@/stores/consultationStore';
import type { Kindergarten } from '@/types';

const desired = { start: 510, end: 1110 };

describe('공시 운영시간', () => {
  it.each([
    [null, false], ['', false], ['안내 필요', false], ['00:00~24:00', false],
    ['-01:00~23:00', false], ['7:60~18:40', false], ['7:5~19:00', false],
    ['08:30~08:30', false], ['18:00~07:00', false], ['08:31~18:31', false],
    ['08:29~18:29', false], ['8:30~18:30', true], ['08:30 – 19:00', true],
    ['07:00-18:30', true], ['07:00~18:31', true],
  ] as const)('공시 %s의 전체 시간 포함 여부가 %s', (text, expected) => {
    expect(covers(parseHours(text), desired)).toBe(expected);
  });

  it('explains identical, mixed and missing operating hours across the whole selection', () => {
    const early = { start: 480, end: 1110 };
    const late = { start: 510, end: 1155 };
    expect(hoursComparison([desired])).toBeNull();
    expect(hoursComparison([desired, parseHours('8:30 - 18:30')])).toBe('모두 공시 운영시간이 같아요. 08:30–18:30');
    expect(hoursComparison([desired, late])).toBe('공시 시작 시각은 같고 종료 시각은 최대 45분 차이예요.');
    expect(hoursComparison([desired, early])).toBe('공시 종료 시각은 같고 시작 시각은 최대 30분 차이예요.');
    expect(hoursComparison([late, desired, early])).toBe('공시 시작 시각은 최대 30분, 종료 시각은 최대 45분 차이예요.');
    expect(hoursComparison([desired, desired, null])).toBe('1곳의 공시 운영시간을 확인할 수 없어요.');
    expect(hoursComparison([null, null])).toBe('2곳의 공시 운영시간을 확인할 수 없어요.');
  });

  it('flags exact boundaries and previews each of six valid alternatives without applying any of them', () => {
    expect(fitNote(desired, desired)).toContain('모두 공시 경계');
    expect(fitNote({ start: 510, end: 1200 }, desired)).toContain('공시 시작');
    expect(fitNote({ start: 480, end: 1110 }, desired)).toContain('공시 종료');
    const schools = ['08:45~18:30', '08:30~18:15', '09:00~18:00', '09:00~18:30', null].map(operationHours => ({ operationHours }));
    const choices = timeSuggestions(schools, desired);
    expect(choices.map(item => item.count)).toEqual([1, 1, 2, 2, 1, 4]);
    expect(desired).toEqual({ start: 510, end: 1110 });
    expect(timeSuggestions(schools, { start: 500, end: 515 })).toHaveLength(0);
  });
});

describe('기기에 저장하는 상담 질문', () => {
  const state = useConsultationStore.getState;
  const school = { kindercode: 'A', name: '첫 원', operationHours: '08:00~18:30', hasBus: true } as Kindergarten;
  beforeEach(() => state().clear());

  it('deduplicates by institution, question and relevant times, preserving done status and pending-first order', () => {
    const a = questionsFor(school, desired);
    const b = questionsFor({ ...school, name: '다른 원', kindercode: 'B', hasBus: false, busCount: 0, busStatus: 'not_operating' }, desired);
    expect(a).toHaveLength(6);
    expect(a[0].text).toContain('18:30 하원');
    expect(b).toHaveLength(5);
    const unsure = questionsFor({ ...school, hasBus: false, busCount: 0, mealType: 'none' });
    expect(unsure.map(question => question.id)).toEqual(expect.arrayContaining(['A/meal', 'A/transport']));
    expect(state().save([a[0], a[0], b[0]])).toBe(2);
    state().toggle(a[0].id);
    expect(state().save([a[0]])).toBe(0);
    expect(bySchool(state().items).map(group => group.id)).toEqual(['B', 'A']);
    expect(state().save(questionsFor(school, { start: 510, end: 1125 }))).toBe(6);
    expect(state().save(a)).toBe(1);
    state().toggle(a[0].id);
    expect(state().items.find(row => row.id === a[0].id)?.done).toBe(false);
    state().remove(a[0].id);
    expect(state().items.some(row => row.id === a[0].id)).toBe(false);
  });

  it('repairs a broken current value but cannot recover entries the user deleted', async () => {
    const key = 'kindergarten-questions:v1';
    const option = questionsFor(school)[0];
    state().save([option]);
    localStorage.setItem(key, 'broken');
    await useConsultationStore.persist.rehydrate();
    expect(state().items).toEqual([option]);
    expect(localStorage.getItem(key)).toBe(localStorage.getItem(key + '.mirror'));
    state().clear();
    localStorage.setItem(key, 'invalid');
    await useConsultationStore.persist.rehydrate();
    expect(state().items).toHaveLength(0);
    state().save([option]);
    localStorage.removeItem(key);
    expect(localCollections.getItem(key)).toBeNull();
    expect(localStorage.getItem(key + '.mirror')).toBeNull();
  });
});
