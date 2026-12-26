// @vitest-environment node
import { expect, it } from 'vitest';
import { schoolPages, source, schoolInfo } from '../school-pages';
import { entrySource, measureWeb, webPlatform } from '../web-milestones';
import { koreanDay } from '../vacancy/presentation';

it('keeps a unique school path for every published institution including namesakes', () => {
  const rows = [...schoolPages().values()];
  const paths = rows.map(row => schoolInfo(row).canonical);
  expect(new Set(paths).size).toBe(source.totalCount);
  const namesakes = rows.filter(row => row.name === '한빛유치원');
  expect(namesakes.length).toBeGreaterThan(1);
  expect(new Set(namesakes.map(row => schoolInfo(row).title)).size).toBe(namesakes.length);
});

it('quotes structured data safely, preserves KST date and never dials untrusted text', () => {
  const row = [...schoolPages().values()][0];
  const info = schoolInfo({ ...row, name: '</script><img>', phone: '010-0000-0000?invalid', operation_hours: '' });
  expect(info.checked).toBe(koreanDay(new Date(source.checkedAt)));
  expect(info.structuredData).not.toContain('<');
  expect(JSON.parse(info.structuredData).name).toBe('</script><img>');
  expect(info.time).toBe('확인 필요');
  expect(info.telephone).toBeUndefined();
});

it('reports bounded source and device groups only and never tracks during static rendering', () => {
  expect(entrySource('https://search.naver.com/?q=private', 'https://example.org')).toBe('search_engine');
  expect(entrySource('https://notgoogle.com/private', 'https://example.org')).toBe('external');
  expect(entrySource('https://example.org/private', 'https://example.org')).toBe('internal');
  expect(entrySource('', 'https://example.org')).toBe('unknown');
  expect(webPlatform('Android SDK 33 device-id', true)).toEqual({ platform: 'android_web', mode: 'standalone' });
  expect(webPlatform('iPhone; CPU iOS 16', false)).toEqual({ platform: 'ios_web', mode: 'browser' });
  expect(measureWeb({ name: 'Detail Opened', source: 'map' })).toBeUndefined();
});
