/**
 * Run after the static export. Check every published path and inspect the actual
 * rendered HTML for a reproducible sample covering each province and both types.
 * This is not a live index-coverage or installed-app test.
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { JSDOM } from 'jsdom';
import { SITE_URL } from '../src/lib/constants';
import { schoolInfo, schoolPages } from '../src/lib/school-pages';
import { getKindergartenInfoUrl } from '../src/lib/utils/kindergarten-url';

const out = join(process.cwd(), 'out');
const read = (path: string) => readFileSync(join(out, path), 'utf8');
const robots = read('robots.txt');
assert(robots.includes('Sitemap: ' + SITE_URL + '/sitemap.xml'));
assert(!/^Disallow:\s*\/(?:kindergarten.*)?$/mi.test(robots));
const urls = [...read('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1]);
const indexed = new Set(urls);
assert.equal(indexed.size, urls.length, 'duplicate sitemap URLs');
assert(!urls.some(url => /\/test\/?$/.test(url)));
const aasaPath = '/.well-known/apple-app-site-association';
const association = JSON.parse(read(aasaPath));
const appID = 'D48DDX5D5W.com.solkim.kindergarden';
const app = association.applinks.details.find((item: { appID: string }) => item.appID === appID);
assert(app && ['/search/', '/compare/', '/kindergarten/*'].every(path => app.paths.includes(path)));
const config = JSON.parse(readFileSync('vercel.json', 'utf8'));
const associationRule = config.headers.find((entry: { source: string }) => entry.source === aasaPath);
assert(associationRule.headers.some((entry: { key: string; value: string }) =>
  entry.key.toLowerCase() === 'content-type' && entry.value === 'application/json'));
const manifest = JSON.parse(read('manifest.webmanifest'));
assert.equal(manifest.id, '/');
assert.equal(manifest.start_url, '/search/?source=installed');
for (const icon of manifest.icons) assert(existsSync(join(out, icon.src)));
const rows = Array.from(schoolPages().values());
const sample = new Set<string>();
const regions = new Set<string>();
let directNumbers = 0;
for (const row of rows) {
  const path = '/kindergarten/' + row.kindercode + '/';
  assert(indexed.has(SITE_URL + path), path + ' missing from sitemap');
  assert(existsSync(join(out, path, 'index.html')), 'missing HTML ' + path);
  const html = read('kindergarten/' + row.kindercode + '/index.html');
  const { dial } = schoolInfo(row);
  const calls = Array.from(html.matchAll(/href="tel:([^"]+)"/g), match => match[1]);
  assert.deepEqual(calls, dial ? [dial] : [], 'unexpected phone target ' + path);
  if (dial) ++directNumbers;
  else assert(html.includes('유치원알리미에서 전화번호 확인'), 'missing registry fallback ' + path);
  if (!row.has_after_school) assert(html.includes('운영 표기 없음'), path);
  if (!regions.has(row.sido_code)) sample.add(row.kindercode);
  regions.add(row.sido_code);
}
for (const row of rows.filter(row => row.name === '한빛유치원').slice(0, 2)) sample.add(row.kindercode);
for (let index = 0; sample.size < Math.min(rows.length, 30) && index < rows.length; index++) {
  sample.add(rows[(index * 137) % rows.length].kindercode);
}
assert.equal(sample.size, 30);
const schoolIDs = schoolPages();
const types = new Set();
for (const id of sample) {
  const row = schoolIDs.get(id)!;
  types.add(row.type);
  const { canonical, title, checked } = schoolInfo(row);
  const dom = new JSDOM(read('kindergarten/' + id + '/index.html'));
  const doc = dom.window.document;
  const get = (selector: string, attr = 'content') => doc.querySelector(selector)?.getAttribute(attr);
  assert(doc.title.includes(title), id + ' title');
  assert.equal(doc.querySelector('h1')?.textContent, row.name);
  assert.equal(get('link[rel="canonical"]', 'href'), canonical);
  assert.equal(get('meta[property="og:url"]'), canonical);
  assert.equal(get('meta[property="og:title"]'), title);
  assert.equal(get('meta[name="twitter:title"]'), title);
  assert(existsSync(join(out, new URL(get('meta[property="og:image"]')!).pathname)));
  assert(get('meta[name="description"]')?.includes(row.name));
  assert.equal(get('meta[name="robots"]'), 'index, follow');
  assert.equal(get('time', 'datetime'), checked);
  const official = getKindergartenInfoUrl({ name: row.name, sidoCode: row.sido_code, sigunguCode: row.sigungu_code });
  const links = Array.from(doc.querySelectorAll('a'), link => link.getAttribute('href'));
  assert(links.includes(official), 'missing official link ' + id);
  assert(links.includes('/search/?school=' + id), 'missing browser destination ' + id);
  assert(links.includes('wherekindergarten://school?id=' + id), 'missing app destination ' + id);
  const schema = JSON.parse(doc.querySelector('main script[type="application/ld+json"]')!.textContent!);
  assert.equal(schema.url, canonical);
  assert.equal(schema.name, row.name);
  assert.equal(schema.telephone, schoolInfo(row).telephone);
  assert.equal(schema.address.streetAddress, row.address);
  dom.window.close();
}
assert.equal(types.size, 2);
console.log(JSON.stringify({ paths: rows.length, sitemap: indexed.size, verified: sample.size,
  directNumbers, registryFallbacks: rows.length - directNumbers, regions: regions.size, types: types.size, association: appID, start: manifest.start_url }));
