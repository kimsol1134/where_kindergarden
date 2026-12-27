# HANDOFF.md

## 2026-12-27 · iOS 2.3.1(15)와 공시 자료

- [배포 변경](https://github.com/kimsol1134/where_kindergarden/pull/83)의 앱과 운영 자료를 대조했다. 기관·후기·결원·갱신 정보 네 파일이 일치한다. 2026년 2차 공시는 일부 항목이 빠져 있어 1차 자료를 다시 수집했다. 결원은 공시 기간 밖이다.
- Xcode에서 Debug와 Release 호스트 빌드 및 패키지 검사 188건을 확인했다. UI 검사는 두 화면 크기와 기본·최대 글자를 조합해 단계별로 실행했다. 글자가 크면 목록에 아직 나타나지 않은 항목을 스크롤하고, 비교표 아래 고정된 공유 버튼을 피해서 질문 버튼을 누른다. 실제 동작 검사는 그대로 유지한다.
- 기기와 TestFlight에서 [배포 검증](docs/RELEASE_CHECKS.md)을 이어간다. 실기기 녹화, 개인별 이벤트, 서명 자료는 저장소 밖에 유지한다.
- 별도 웹 검사에서는 Mobile Safari의 확대 화면, 검색 반경과 동네 선택 후 초점 복원, 손상 응답 시 저장 자료 안내를 재확인해야 한다. 관련 검사는 `landing-discovery.spec.ts`, `mobile-journey.spec.ts`, `search-recovery.spec.ts`에 있다.

## 2026-12-26 · 보호자의 탐색부터 상담까지

개발 브랜치에서 iOS 네이티브와 정적 웹을 수정했다. 스토어 제출, 운영 데이터 교체, 키 교체, 데이터베이스 변경은 실행하지 않았다. 실제 출시 여부와 App Store Connect의 빌드 번호를 다시 확인해야 한다. 이 문서 아래쪽의 4월 기록은 당시 설정과 이력이다.

### 이번 변경

- iOS에서 앱 실행, 세션, 검색과 결과 선택, 비교표 열람, 질문 저장·완료, 공유 요청과 결과를 구분한다. [계측 안내](docs/ANALYTICS.md)와 [스토어 일별 보고서](docs/ASC_ANALYTICS_CRON.md)에 운영 집계 방법을 정리했다.
- 위치 권한이 없어도 동네를 선택할 수 있다. 한글 검색, 반경 밖 결과 선택, 조건별 예상 건수, 둘째 원 찾기와 비교 교체 취소를 지원한다. 공시 운영시간과 실제 돌봄 조건을 구분한다.
- 기관별 질문과 확인 상태를 기기에 저장한다. iOS 캘린더는 편집기를 통해 본인이 저장한다. 가족 비교 링크에는 기관 코드만 넣고, 기존 목록을 바꾸기 전에 받은 원을 확인한다.
- 공식 결원은 중앙 공지, 공개 기간과 모든 지역의 수집 결과가 맞아야 표시한다. 정원 계산, 후기 접근 조건, 출처와 시점은 [공시 자료 관리](docs/DATA_REFRESH.md)에서 확인한다. [제보 저장](docs/REVIEW_INTAKE.md)은 별도 설정이 필요하다.
- Android는 현재 브라우저 및 홈 화면 설치 경로로 검증한다. `ios/App`은 레거시 앱이며 네이티브 iOS 변경은 `ios/NativeApp`과 `ios/WhereKindergartenNative`에 있다.

### 재현과 다음 검증

Node.js 22 이상과 pnpm 10을 사용한 예시다. 기존 잠금 파일을 유지한다.

```sh
pnpm install --frozen-lockfile
pnpm test
pnpm type-check
pnpm type-check:tools
pnpm lint
pnpm build
pnpm verify:school-pages
pnpm exec tsx scripts/verify-review-export.ts
PLAYWRIGHT_STATIC_EXPORT=1 pnpm exec playwright test
python3 scripts/check-ios-privacy.py
bash scripts/check-ios-domain.sh
```

Playwright의 Chromium과 WebKit이 설치돼 있어야 전체 브라우저 조합을 실행할 수 있다. 마지막 명령은 Swift 6 환경에서 실제 앱의 Models·Domain과 해당 테스트를 독립 실행한다. Linux의 로컬 결과에는 Chromium과 Swift 도메인 시험이 포함된다. WebKit·Xcode와 실기기는 별도 검증한다.

1. [공시 자료 관리](docs/DATA_REFRESH.md)에 따라 기관·지역 코드와 후기 목록의 기준일을 갱신하고 `pnpm validate:data`를 통과시킨다. 실제 재수집 없이 날짜를 바꾸지 않는다. 자료와 검증 파일, 웹 빌드를 함께 확인한다.
2. 공개 이력이 있는 기존 Android 서명 파일의 용도와 교체 필요성을 서명 담당자와 확인한다. 로컬의 추적 제외만으로 과거 공개본이 무효화되지는 않는다. 키를 추가하거나 로그에 출력하지 않는다.
3. macOS에서 `bash scripts/verify-native-ios.sh`를 실행한 뒤 [플랫폼별 확인](docs/PLATFORM_CHECKS.md)과 [배포 검증](docs/RELEASE_CHECKS.md)을 따른다. 새 빌드와 리비전을 기준으로 서명, 링크 연결, 실기기 사용성, 실제 수신과 복구를 검수한다. 개인정보·결원·저장 장애의 미확인 상태를 0으로 기록하지 않는다.
4. `pnpm exec tsx scripts/assess-release.ts preflight`로 근거를 확인한다. 관찰 자료와 동의 기록은 공개 저장소 밖에 둔다. 제품 실험은 [실험 설계](docs/PARENT_EXPERIMENTS.md)에 따라 한 번에 하나씩 검토한다.

---

## 2026-04-22 · 이전 작업 기록
2026-04-22 (ASC Sales Reports API 완전 동작 — Vendor Number 재확인 + App ID 수정)

## 🎉 이번 세션 최종 결과

### Daily ASC Analytics Collection workflow 정상 동작 확인
- **Workflow run 24783704565** (2026-03): **conclusion: success**, Total metrics: 9건 (127 installs, SKU/Country 조합별)
- artifact `asc-analytics-2026-03.json` 정상 생성
- 이제 매일 08:10 KST cron이 전일 데이터 자동 수집

### 핵심 발견: ASC 계정의 Vendor Number / App ID 재확인
- **Vendor Number (`filter[vendorNumber]`)**:
  - 잘못된 값: `<ASC_PROVIDER_NUMBER>` (이건 top-right drawer의 **Provider Number** — 계정 레벨 식별자, Sales API는 거부)
  - 올바른 값: **`<ASC_VENDOR_NUMBER>`** — ASC → 지불 및 재무 보고서 페이지의 "공급업체 #" (= Vendor/Supplier number)
- **App ID (`APP_STORE_APP_ID`, CSV Apple Identifier 필터)**:
  - 잘못된 값: `6737649116` (이 계정에 없음)
  - 올바른 값: **`6758149645`** — "유치원 알리미 - 우리동네 유치원" 앱의 Apple Identifier (ASC → 앱 목록에서 확인)
- **계정에 있는 전체 앱 목록**:
  - `6758149645` — 유치원 알리미 - 우리동네 유치원 (본 프로젝트)
  - `6760273514` — 별말 - 사라지기 전에 담는 아이의 말
  - `6756474655` — Pieceful - 3초 육아 기록

### 머지된 PR (이번 세션)
- **PR #72** — `fix(analytics): Sales Reports API vendorNumber 분리`
  - `AscApiConfig.vendorNumber` 신설, `filter[vendorNumber]`에 사용
  - 워크플로우 env / docs / tests 동기화
- **PR #73** — `chore(analytics): ASC error detail 1500자 확장`
  - 잘려 있던 Apple 에러 detail 복구 → "Invalid vendor number specified" 원문 확보
- **PR #74** — `docs: 2026-04-22 HANDOFF — ASC vendorNumber Invalid 원인 좁히기`
  - 그 시점 snapshot. 이후 이 세션에서 실제 원인 밝혀냄

### GitHub Secret 변경 이력 (이번 세션)
- `APP_STORE_VENDOR_NUMBER`: `<ASC_PROVIDER_NUMBER>` → `<ASC_VENDOR_NUMBER>` (공급업체 번호)
- `APP_STORE_APP_ID`: `6737649116` → `6758149645` (Apple Identifier)

---

## 현재 설정된 GitHub Secrets (ASC 자동화용)

| 이름 | 값 | 의미 |
|------|----|------|
| `APP_STORE_CONNECT_API_KEY_ID` | `<ASC_API_KEY_ID>` | ASC API Key ID (관리자 권한) |
| `APP_STORE_CONNECT_API_ISSUER_ID` | `<ASC_ISSUER_ID>` | Issuer ID |
| `APP_STORE_CONNECT_API_KEY_P8_B64` | `/Users/solkim/.private_keys/AuthKey_<ASC_API_KEY_ID>.p8` base64 | .p8 개인 키 |
| `APP_STORE_APP_ID` | **`6758149645`** | 유치원 알리미 앱의 Apple Identifier (CSV 필터) |
| `APP_STORE_VENDOR_NUMBER` | **`<ASC_VENDOR_NUMBER>`** | 공급업체 #(Sales Reports API filter[vendorNumber]) |

### 로컬 `.env.testflight.local` 동기화 필요 (선택)
로컬에서 ASC 데이터 수집 실행하려면 아래 두 줄 추가:
```env
APP_STORE_APP_ID=6758149645
APP_STORE_VENDOR_NUMBER=<ASC_VENDOR_NUMBER>
```

---

## 다음 세션에서 할 수 있는 일 (선택 사항, 우선순위 낮음)

### 1. MONTHLY → DAILY 전환 고려
- 현재 스크립트는 `filter[frequency]=MONTHLY`를 사용 → 모든 행의 BeginDate가 월 첫날로 동일
- daily cohort 분석이 목적이면 `DAILY` + `reportDate=YYYY-MM-DD`로 전환 필요
- T-2 일 이전 데이터는 확실하게 제공됨 (Apple 공식 레이턴시)

### 2. 여러 앱 동시 수집
- 현재 단일 `APP_STORE_APP_ID` 필터링 → 우리동네 유치원(6758149645)만 수집
- "별말"(6760273514), "Pieceful"(6756474655)도 같은 계정에 있으므로 확장 가능
- 단, Mixpanel 프로젝트도 앱별로 다를 수 있어 분석 전략 설계 필요

### 3. 버그 B (Analytics Reports API 409 RELATIONSHIP.INVALID)
- `--analytics` 플래그 사용 시 발생
- Sales Reports API 정상 동작했으므로 일단 대기 가능한 non-critical 이슈

### 4. App Privacy 섹션 업데이트 (기존 Task 4)
- ASC UI 수동 작업
- 다음 App Store 제출 시 `docs/ANALYTICS.md` 섹션 10 체크리스트대로 진행

---

## 현재 상태 요약

### Main HEAD
- `545429b docs: 2026-04-22 HANDOFF — ASC vendorNumber Invalid 원인 좁히기 (#74)`
  - 이번 HANDOFF 업데이트로 곧 새 커밋 추가 예정

### 최근 머지 히스토리
- `545429b` PR #74 — HANDOFF 중간 스냅샷
- `cdedc2c` PR #73 — 에러 로그 1500자 확장
- `2af3529` PR #72 — vendorNumber 분리

### Worktree
- `/Users/solkim/Dev/where_kindergarden` — main
- `/Users/solkim/Dev/where_kindergarden-naver-place-audit` — 별도 피처 (무관)

### Untracked (커밋 안 함 — 세션 스크래치)
- `.claude/agents/harness-*.md`, `.claude/skills/harness/`, `.harness/` — harness 시스템 상태
- `.xcodebuildmcp/` — xcodebuildmcp 세션 defaults

### 워크플로우 실행 이력 (이번 세션까지 누적)
- 1회차: 406 (fixed by PR #70)
- 2회차: 400 PARAMETER_ERROR (appId를 vendorNumber로 사용 — PR #72로 수정)
- 3회차: 409 RELATIONSHIP.INVALID (`--analytics` 플래그, 버그 B)
- 4회차 (24729576895): 400 Invalid vendor number (`<ASC_PROVIDER_NUMBER>`, 잘못된 값)
- 5회차 (24729655050): 400 같은 에러
- 6회차 (24729752598): 400 같은 에러 — 전체 detail 확보
- 7회차 (24729951853): 400 같은 에러 (clean secret 재등록해도 실패)
- 8회차 (24783606196): **success** metrics 0 (vendorNumber 수정 완료, appId가 CSV 필터 미스)
- 9회차 (24783704565): **success** metrics 9 ✅ (appId까지 수정 완료)

---

## 새 세션이 바로 시작할 수 있는 명령

```bash
# 최신 main 받기
git pull origin main --ff-only

# 현재 secret 상태 확인
gh secret list | grep APP_STORE

# 다음 cron 트리거 (또는 수동)
gh workflow run "Daily ASC Analytics Collection" -f month=2026-04
gh run list --workflow="Daily ASC Analytics Collection" --limit 3

# 최신 artifact 다운로드
LATEST_RUN=$(gh run list --workflow="Daily ASC Analytics Collection" --limit 1 --json databaseId -q '.[0].databaseId')
gh run download $LATEST_RUN -D /tmp/asc-artifact
ls /tmp/asc-artifact
```

## 참고 파일
- `docs/ANALYTICS.md` — Analytics 설계 전체
- `docs/ASC_ANALYTICS_CRON.md` — ASC cron 운영 가이드 (5개 Secret 목록)
- `scripts/collect-asc-analytics.ts` — ASC 수집 스크립트 (vendorNumber 필드 포함)
- `.github/workflows/daily-asc-analytics.yml` — 워크플로우

## 앱 레벨 메모
- Bundle ID: `com.solkim.kindergarden`
- App ID (Apple Identifier): **`6758149645`** (유치원 알리미 - 우리동네 유치원)
- Vendor Number (공급업체 #): **`<ASC_VENDOR_NUMBER>`** (Sales Reports API용)
- Provider Number (display only): `<ASC_PROVIDER_NUMBER>` (top-right drawer의 `sol kim|<ASC_PROVIDER_NUMBER>|1`)
- Mixpanel Project: `kindegarden` (ID 4014822, workspace 4510961)
- iOS 네이티브 앱 시뮬레이터: iPhone 17 Pro (`87C67713-AC8B-48FC-AE92-397C04F5215E`)
- Xcode 프로젝트: `ios/WhereKindergartenNative/WhereKindergartenNative.xcodeproj` (scheme: `WhereKindergartenNative`)
