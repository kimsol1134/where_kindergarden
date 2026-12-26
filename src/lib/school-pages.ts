import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import manifest from '../../public/data/freshness.json';
import type { KindergartenRaw } from '@/stores/kindergartenStore';
import { schoolDial } from './school-contact';
import { validSchoolId } from './share/comparisonLink';
import { SITE_URL, TYPE_STYLES } from './constants';
import { koreanDay } from './vacancy/presentation';
import { intervalLabel, parseHours } from './search/hours';

export const source = manifest.sources.kindergartens;
// Public school data is shared across static pages in each build worker, never serialized as a catalog prop.
let byID: Map<string, KindergartenRaw> | undefined;
export function schoolPages() {
  if (byID) return byID;
  const bytes = readFileSync(join(process.cwd(), 'public/data/kindergartens.json'));
  if (source.status !== 'complete' || createHash('sha256').update(bytes).digest('hex') !== source.checksumSha256) {
    throw new Error('공시 자료와 기준일이 일치하지 않습니다. validate:data 결과를 확인하세요.');
  }
  const rows: KindergartenRaw[] = JSON.parse(bytes.toString('utf8'));
  const index = new Map(rows.map(row => [row.kindercode, row]));
  if (!rows.length || index.size !== source.totalCount || index.size !== rows.length ||
      rows.some(row => !validSchoolId(row.kindercode) || !row.name.trim() || !row.address.trim())) {
    throw new Error('공시 자료의 기관별 경로가 누락되었거나 중복되었습니다.');
  }
  byID = index;
  return byID;
}

export function schoolInfo(row: KindergartenRaw) {
  const region = row.address.trim().split(/\s+/).slice(0, 2).join(' ');
  const title = row.name + ' · ' + region;
  const canonical = SITE_URL + '/kindergarten/' + row.kindercode + '/';
  const hours = parseHours(row.operation_hours);
  const time = hours ? intervalLabel(hours) : '확인 필요';
  const type = TYPE_STYLES[row.type].label;
  const checked = koreanDay(new Date(source.checkedAt));
  const description = region + ' ' + type + ' ' + row.name + '의 공시 운영시간은 ' +
    (hours ? time + '입니다.' : '확인이 필요합니다.') + ' ' + source.sourceLabel +
    ' 자료로 주소, 통학차량, 정원과 현원을 살펴보고 근처 유치원과 비교하세요.';
  const phone = row.phone?.trim();
  const dial = schoolDial(phone);
  const telephone = dial ? phone : undefined;
  const structuredData = JSON.stringify({
    '@context': 'https://schema.org', '@type': 'Preschool', name: row.name, url: canonical,
    address: { '@type': 'PostalAddress', streetAddress: row.address, addressCountry: 'KR' },
    telephone, description,
  }).replace(/</g, '\\u003c');
  return { title, region, type, canonical, time, checked, description, telephone, dial, structuredData };
}
