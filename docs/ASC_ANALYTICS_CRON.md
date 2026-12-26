# ASC Analytics 일일 자동 수집

App Store Connect 분석 데이터를 매일 자동으로 수집하는 GitHub Actions 워크플로우.

## 워크플로우

`.github/workflows/daily-asc-analytics.yml`

- **스케줄**: 매일 08:10 KST (23:10 UTC 전일)
- **수동 실행**: GitHub → Actions → Daily ASC Analytics Collection → Run workflow
- **결과**: `scripts/data-output/asc-analytics-YYYY-MM.json`을 artifact로 업로드 (90일 보관)
- **토리거**: `schedule` + `workflow_dispatch`

## 필요한 GitHub Secrets

Repo Settings → Secrets and variables → Actions에 아래 설정을 사용한다. 앱 ID는 공개 기본값을 쓰며 직접 지정한 값이 일치하지 않으면 수집을 중단한다.

| 이름 | 설명 | 예시 |
|------|------|------|
| `APP_STORE_CONNECT_API_KEY_ID` | ASC API Key ID | `<ASC_API_KEY_ID>` |
| `APP_STORE_CONNECT_API_ISSUER_ID` | ASC Issuer ID | `<ASC_ISSUER_ID>` |
| `APP_STORE_CONNECT_API_KEY_P8_B64` | .p8 파일 내용을 base64로 인코딩한 문자열 | (아래 참조) |
| `APP_STORE_APP_ID` | Apple App ID (숫자, CSV Apple Identifier 필터용) | `6758149645` |
| `APP_STORE_VENDOR_NUMBER` | ASC Vendor Number (Sales Reports API 필수, 계정 레벨 식별자) | `<ASC_PROVIDER_NUMBER>` |

> **주의**: `APP_STORE_APP_ID`와 `APP_STORE_VENDOR_NUMBER`는 서로 다른 값입니다.
> - **App ID**: 앱 단위 식별자, App Store URL에 노출됨 (`6758149645`)
> - **Vendor Number**: 계정 레벨 식별자, ASC → Sales and Trends 우측 상단 계정 메뉴에서 확인 (`solkim|<ASC_PROVIDER_NUMBER>|1` 형식)

### .p8 파일 base64 인코딩

로컬에서 한 번만 실행:

```bash
base64 -i /Users/solkim/.private_keys/AuthKey_<ASC_API_KEY_ID>.p8 | tr -d '\n' | pbcopy
```

클립보드에 복사된 값을 `APP_STORE_CONNECT_API_KEY_P8_B64` secret으로 등록.

### 값 레퍼런스 (.env.testflight.local과 동일)

이미 로컬에서 사용 중이면 해당 파일에서 값 그대로 가져다 쓰면 됨. `.p8` 경로만 base64 변환 필요.

## 수동 실행

```bash
# 기본 일별 수집 (UTC T-2)
gh workflow run "Daily ASC Analytics Collection"

# 특정 월 수집
gh workflow run "Daily ASC Analytics Collection" -f month=2026-03

# Analytics Reports API 사용 (비동기 3단계)
gh workflow run "Daily ASC Analytics Collection" -f use_analytics_api=true
```

## 데이터 다운로드

```bash
# 최근 실행 artifact 목록
gh run list --workflow="Daily ASC Analytics Collection" --limit 10

# 특정 run의 artifact 다운로드
gh run download <RUN_ID> -n asc-analytics-<RUN_ID>
```

## 일별 집계와 복원

기존 예약 실행은 UTC 기준 2일 전, 3일 전, 7일 전 보고서를 한 번씩 조회한다. 한 요청이 실패해도 나머지 날짜의 처리는 계속한다. 날짜 범위 복원에는 일별 보고서를 사용한다. 월별 합계와 일별 수치를 합산하지 않는다.

    pnpm collect:asc-analytics -- --dry-run
    pnpm collect:asc-analytics -- --retry
    pnpm collect:asc-analytics -- --from 2026-10-01 --to 2026-10-07

앱 ID는 공개 스토어 ID와 대조한다. 공급자 번호와는 다른 값이다. [Apple 상품 유형](https://developer.apple.com/help/app-store-connect/reference/reporting/product-type-identifiers/) 중 이 앱의 신규 다운로드는 1, 1F, 1T를 합산하고 재다운로드는 3, 3F, 3T를 합산한다. 7 계열 업데이트와 인앱결제 등은 제외한다. 음수 조정은 별도로 행 수만 기록한다. 이전 installs 수치와 이어 붙이지 않는다.

| asc-sales-status.json | 해석 |
|---|---|
| not_available | Apple 404. 미발행과 해당 날짜 판매 없음이 모두 가능해 건수 미상 |
| empty_report | 정상 응답에 데이터 행이 없음 |
| no_matching_app | 다른 앱의 행만 존재. 앱과 공급자 설정 대조 |
| no_download_rows | 대상 앱이 있으나 적격 다운로드 행이 없음. 제외 상품 유형 확인 |
| zero | 적격 행에 단위가 명시되어 있고 합계가 실제 0 |
| collected | 적격 상품별 일자 합계 저장 |
| failed | HTTP, 날짜, 스키마, 파일 검증 또는 저장 실패. 작업도 실패로 종료 |

로컬에서는 같은 출력 디렉터리의 날짜·출처를 교체하며 빈 재시도는 정상 파일을 덮지 않는다. GitHub Actions는 실행마다 별도의 작업 공간이므로 결과 파일은 해당 실행 범위만 담는다. 장기 분석은 보존 기간 내 비공개 저장소에 수집 날짜별로 내려받아 가장 최근 정상 응답만 사용한다. 배포 전 원본 7일과 유형별 합계를 대조한다. 일별 자료 제공 기한을 넘긴 경우 결측을 유지한다.

## 배포 이벤트 확인

기존 예약 작업에서 선택적으로 scripts/check-ios-receipts.ts를 실행한다. 읽기 전용 Mixpanel 서비스 계정과 프로젝트 번호를 MIXPANEL_SERVICE_ACCOUNT, MIXPANEL_SERVICE_SECRET, MIXPANEL_PROJECT_ID로 주입한다. 계정이 없으면 경고를 남기고 생략한다. App Store Connect에 실제 배포된 버전과 빌드를 조회해 한국 시간 오늘과 직전 이틀에 수신한 이벤트 종류를 비교한다. 활동이 적은 앱에서는 비교 이벤트 부재가 장애의 증거가 되지 않는다. 배포 후보 검증은 QA_APP_VERSION과 QA_BUILD_NUMBER를 함께 설정하고 별도 TestFlight 시나리오 2개에서 순서와 세션을 직접 대조한다. 자동 검사는 종류별 2건 이상 수신만 보증한다.

테스트 기기에서 연속된 두 실행과 검색·상세·비교 연결을 확인할 때는 [배포 검증 절차](RELEASE_CHECKS.md)를 따른다. 일별 이벤트 합계는 누락 경보용이다.
