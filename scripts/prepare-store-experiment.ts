/**
 * pnpm exec tsx scripts/prepare-store-experiment.ts [private-directory]
 * Checks the local listing and writes a private, standalone comparison.
 * Does not contact App Store Connect, upload, edit images or run an experiment.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const limits = {
  name: 30, subtitle: 30, keywords: 100, promotional_text: 170, description: 4000, release_notes: 4000,
};
type Field = keyof typeof limits;
type Listing = Record<Field, string>;
type Slide = { screen: string; headline_ko: string; subtitle_ko: string };
const fields = Object.keys(limits) as Field[];

export function inspectStoreListing(listing: Listing, slides: Slide[]) {
  const checks = fields.map(key => {
    const value = listing[key]?.trim() ?? '';
    const length = key === 'keywords' ? Buffer.byteLength(value, 'utf8') : Array.from(value).length;
    return { key, length, unit: key === 'keywords' ? 'UTF-8 bytes' : 'characters',
      limit: limits[key], ok: length > 0 && length <= limits[key] };
  });
  const issues = checks.filter(check => !check.ok).map(check => check.key + ' length');
  const keywords = listing.keywords.split(',').map(text => text.trim());
  if (keywords.includes('') || new Set(keywords).size !== keywords.length) issues.push('keywords duplicate or empty');
  if (!listing.description.includes('민간 서비스')) issues.push('identify independent service');
  if (/유치원\s*알리미|교육부|공식\s*앱/.test(listing.name + ' ' + listing.subtitle)) issues.push('ambiguous official identity');
  const claims = [...fields.map(field => listing[field]), ...slides.flatMap(s => [s.headline_ko, s.subtitle_ko])];
  if (claims.some(text => /실시간\s*(빈자리|결원)|빈자리\s*보장|입학\s*보장|여유\s*\d+명|모든\s*후기\s*무료/.test(text)))
    issues.push('unverified availability or access claim');
  if (!slides[0]?.headline_ko || !slides[0]?.subtitle_ko) issues.push('missing first slide');
  if (slides[0]?.headline_ko === '등·하원 시간 비교') issues.push('identical variants');
  return { checks, issues };
}

function escapeHTML(value: string) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

export function storeReviewPage(listing: Listing, copy: Slide[]) {
  const { checks, issues } = inspectStoreListing(listing, copy);
  if (issues.length) throw new Error(issues.join(', '));
  const panels = [copy[0].headline_ko, '등·하원 시간 비교'].map((headline, i) => `
    <article><h2>시안 ${i ? 'B' : 'A'}</h2>
      <div class="screen"><strong>${escapeHTML(headline)}</strong>
        <span>${escapeHTML(copy[0].subtitle_ko)}</span>
        <div class="shot"><p>같은 화면을 양쪽에 표시합니다</p><img hidden alt="선택한 iOS 화면"></div>
      </div>
    </article>`).join('');
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src blob:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHTML(listing.name)} · 스토어 첫 이미지 검토</title>
<style>
*{box-sizing:border-box}body{font:16px/1.65 -apple-system,"Apple SD Gothic Neo","Noto Sans KR",sans-serif;color:#193c37;background:#f9f8f3;margin:0;word-break:keep-all;overflow-wrap:anywhere}
main{width:min(960px,94%);margin:3rem auto}header{border-top:5px solid #165c45}h1{font-size:clamp(1.65rem,4vw,2.5rem);letter-spacing:-.05em;line-height:1.25}
h2{font-size:1.15rem}p{margin:.7em 0}section{background:white;border:1px solid #d3e2dc;padding:1.4rem;border-radius:1.3rem;margin:1rem 0}
.versions{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,315px),1fr));gap:1.1rem}
.screen{background:#e1f2e5;border-radius:1.5rem;display:grid;gap:.4rem;text-align:center;padding:1.35rem .8rem;color:#133b2d}
strong{display:block;font-size:clamp(1.35rem,3vw,1.95rem);letter-spacing:-.05em}.screen span{font-size:.95rem}
.shot{align-content:center;width:82%;margin:.9rem auto 0;aspect-ratio:9 / 19;background:white;border:1px solid #accdb7;border-radius:1.2rem;overflow:hidden}
.shot p{padding:2rem;font-size:.9rem;color:#45635c}img{width:100%;height:auto;vertical-align:middle}
input,button{font:inherit;max-width:100%;padding:.4rem;border-radius:.55rem}button{border:0;background:#165c45;color:white;cursor:pointer;padding:.55rem 1.2rem}
b{color:#175d46}output{display:block;margin-top:.6rem;color:#704604}table{width:100%;border-collapse:collapse}td,th{text-align:left;padding:.5rem;border-bottom:1px solid #dce7df}
</style></head><body><main>
<header><p>${escapeHTML(listing.name)} · 로컬 검토용</p><h1>첫 화면에서 어떤 가치를 먼저 전할까요?</h1>
<p>첫 이미지 제목 한 줄만 달라요. 출시 후보의 실제 목록 화면 한 장을 선택해 같은 조건에서 비교하세요. 이미지나 입력값은 전송하거나 저장하지 않습니다.</p></header>
<section><label>검토할 iOS 화면 <input id="file" type="file" accept="image/png,image/jpeg"></label>
<button id="remove">화면 지우기</button><output id="status" role="status">검토할 새 화면이 필요합니다. 기존 빈자리 표시가 있는 캡처는 사용하지 마세요.</output></section>
<div class="versions">${panels}</div>
<section><h2>시작 전에 정할 조건</h2>
<p>한국어 상품 페이지에서 같은 기간에 첫 제목만 바꾸세요. 화면, 순서, 설명, 유입 조건은 같게 두고 다른 제품 실험과 분리합니다.</p>
<p>화면에 주소 입력, 현재 위치, 찜, 질문, 계정이나 테스트용 안내가 없는지 확인하세요. 그림은 비교용이며 실제 제출 규격과 권한은 별도 점검이 필요합니다.</p>
<p>지표는 스토어에서 같은 정의로 제공하는 다운로드 전환율입니다. 최근 동일 지역 기준 전환율과 의미 있는 최소 개선 폭을 넣으면 양측 5% 유의수준과 검정력 80%를 가정한 대략적인 그룹당 표본을 계산합니다.</p>
<label>기준 전환율(%) <input type="number" id="baseline" min="0" max="100" step="any"></label>
<label>최소 개선 폭(%p) <input type="number" id="lift" min="0" max="100" step="any"></label>
<output id="estimate" role="status">기준값이 확인되기 전에는 목표 표본을 확정하지 않습니다.</output>
<p>기간과 표본, 판정 규칙을 미리 기록합니다. 종료 시 스토어의 불확실성 구간과 앱 내 최초 탐색 후 10분 내 상세 전환을 함께 점검하세요. 그룹별 연결 정보가 없으면 앱 지표는 전체 추세로만 해석합니다.</p></section>
<section><h2>한국어 메타데이터 길이</h2><table><thead><tr><th>항목</th><th>사용량</th><th>상한</th></tr></thead><tbody>
${checks.map(check => `<tr><td>${check.key}</td><td>${check.length} ${check.key === 'keywords' ? '바이트' : '자'}</td><td>${check.limit}</td></tr>`).join('')}</tbody></table>
<p>이 파일은 로컬 시안입니다. 스토어 이름 예약, 심사 승인, 실험 생성, 업로드는 하지 않았습니다.</p></section></main>
<script>
const el=id=>document.getElementById(id);
let url='',version=0;
function clearShot(){
  version++;
  if(url) URL.revokeObjectURL(url);
  url='';
  for(const image of document.images){image.hidden=true;image.removeAttribute('src');image.previousElementSibling.hidden=false}
}
el('remove').onclick=()=>{clearShot();el('file').value='';el('status').textContent='화면을 지웠습니다.'};
el('file').onchange=async()=>{
  clearShot();const file=el('file').files[0],current=version;
  if(!file||!['image/png','image/jpeg'].includes(file.type)){el('status').textContent='PNG 또는 JPEG를 선택하세요.';return}
  const probe=new Image();url=URL.createObjectURL(file);probe.src=url;
  try{await probe.decode();if(version!==current)return;
    if(probe.naturalWidth>=probe.naturalHeight)throw new Error();
    for(const image of document.images){image.src=url;image.hidden=false;image.previousElementSibling.hidden=true}
    el('status').textContent='같은 원본을 표시했습니다. '+probe.naturalWidth+' × '+probe.naturalHeight+' px';
  }catch{if(current===version){clearShot();el('status').textContent='읽을 수 있는 세로 화면을 선택하세요.'}}
};
function estimate(){
  const a=el('baseline').valueAsNumber/100,b=a+el('lift').valueAsNumber/100,p=(a+b)/2;
  if(!(a>0&&a<b&&b<1)){el('estimate').textContent='양수를 넣고 두 값의 합이 100보다 작게 설정하세요.';return}
  const n=Math.ceil(((1.96*Math.sqrt(2*p*(1-p))+.84162*Math.sqrt(a*(1-a)+b*(1-b)))/(b-a))**2);
  el('estimate').textContent=Number.isSafeInteger(n)?'동일 배분 시 그룹당 약 '+n.toLocaleString('ko-KR')+'명 · 독립 표본 근사':'개선 폭을 다시 확인하세요.';
}
for(const id of ['baseline','lift'])el(id).addEventListener('input',estimate);
</script></body></html>`;
}

function run() {
  const root = 'ios/WhereKindergartenNative/fastlane/metadata/ko';
  const listing = Object.fromEntries(fields.map(key => [key, readFileSync(resolve(root, key + '.txt'), 'utf8').trim()])) as Listing;
  const slides: Slide[] = JSON.parse(readFileSync('output/copy.json', 'utf8'));
  const html = storeReviewPage(listing, slides);
  const output = resolve(process.argv[2] ?? 'outputs/store-review');
  mkdirSync(output, { recursive: true });
  writeFileSync(resolve(output, 'store-experiment.html'), html);
  console.log(JSON.stringify(inspectStoreListing(listing, slides), null, 2));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) run();
