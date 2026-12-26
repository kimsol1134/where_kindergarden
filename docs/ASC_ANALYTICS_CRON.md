# ASC Analytics 일일 자동 수집

App Store Connect 분석 데이터를 매일 자동으로 수집하는 GitHub Actions 워크플로우.

## 실행과 보관

- `.github/workflows/daily-asc-analytics.yml`의 기존 일정은 매일 08:10 KST다. 보고서 일자는 UTC 실행일을 기준으로 고른다. 수동 실행은 GitHub Actions에서 `Daily ASC Analytics Collection`을 선택한다.
- 월별 파일 `scripts/data-output/asc-analytics-YYYY-MM.json`과 요청별 `asc-sales-status.json`을 실행별 산출물로 최대 90일 보관한다.
- **공개 저장소에서는 실행 로그와 산출물을 다른 열람자가 확인할 수 있다.** 공개 여부를 결정할 권한이 없거나 다운로드 수치를 비공개로 관리해야 하면 비공개 실행 환경에서만 수집한다. 원본 응답, 사용자별 행, 서명된 주소, 인증 자료를 산출물에 추가하지 않는다.

## 필요한 GitHub Secrets

Repo Settings → Secrets and variables → Actions에 아래 설정을 사용한다. 앱 ID는 공개 기본값을 쓰며 직접 지정한 값이 일치하지 않으면 수집을 중단한다.

| 이름 | 설명 | 예시 |
|------|------|------|
| `APP_STORE_CONNECT_API_KEY_ID` | ASC API Key ID | `<ASC_API_KEY_ID>` |
| `APP_STORE_CONNECT_API_ISSUER_ID` | ASC Issuer ID | `<ASC_ISSUER_ID>` |
| `APP_STORE_CONNECT_API_KEY_P8_B64` | .p8 파일 내용을 base64로 인코딩한 문자열 | (아래 참조) |
| `APP_STORE_APP_ID` | Apple App ID (숫자, CSV Apple Identifier 필터용) | `6758149645` |
| `APP_STORE_VENDOR_NUMBER` | ASC Vendor Number (Sales Reports API 필수, 계정 레벨 식별자) | `<ASC_VENDOR_NUMBER>` |

### 계정 확인

Apple 공개 앱 ID는 `6758149645`다. `APP_STORE_VENDOR_NUMBER`에는 App Store Connect의 지불 및 재무 보고서에서 확인한 **공급업체 번호**를 쓴다. 우측 상단의 Provider Number로는 판매 보고서 요청이 거절될 수 있다.

로컬 실행에는 `APP_STORE_CONNECT_API_KEY_FILEPATH`로 저장소 외부의 키 파일을 지정한다. GitHub Actions는 `APP_STORE_CONNECT_API_KEY_P8_B64`에서 러너 전용 임시 파일을 준비한다. 키 원문과 인코딩된 문자열 모두 비공개로 관리한다.

## 수동 실행

```bash
# 기본 일별 수집 (UTC T-2)
gh workflow run "Daily ASC Analytics Collection"

# 특정 월 수집
gh workflow run "Daily ASC Analytics Collection" -f month=2026-03

# 일별 보고서 범위 지정
gh workflow run "Daily ASC Analytics Collection" -f from_date=2026-10-01 -f to_date=2026-10-07
```

### 별도 Analytics Reports 경로

기본 수집 경로는 Sales and Trends다. 선택형 `--analytics`는 Apple에 별도 요청을 생성한다. 요청·응답 계약과 권한을 확인한 환경에서만 사용한다. 기본 일별 수집이나 재시도와 함께 사용하지 않는다. 이 경로의 실계정 동작은 아직 확인되지 않았다.

선택형 경로는 직접 다운로드 주소가 있는 응답과 날짜·지표명·값이 명시된 단일 시계열 형식을 기대한다. 다른 형식과 같은 날 같은 지표의 중복 행은 실패로 처리한다. 다른 세부 분류를 합산하거나 누락값을 0으로 바꾸지 않는다. 인증 헤더는 App Store Connect API 호스트에만 보내고, Apple 하위 도메인의 서명된 파일 요청에는 추가 인증 정보를 싣지 않는다. 지원하지 않는 출처와 리디렉션은 거절한다.

## 데이터 다운로드

```bash
# 최근 실행 artifact 목록
gh run list --workflow="Daily ASC Analytics Collection" --limit 10

# 특정 run의 artifact 다운로드
gh run download "$RUN_ID" -n "asc-analytics-$RUN_ID" --dir "$PRIVATE_OUTPUT"
```

## 일별 집계와 복원

기존 예약 실행은 UTC 기준 2일 전, 3일 전, 7일 전 보고서를 한 번씩 조회한다. 한 요청이 실패해도 나머지 날짜의 처리는 계속한다. 날짜 범위 복원에는 일별 보고서를 사용한다. 월별 합계와 일별 수치를 합산하지 않는다.

    pnpm collect:asc-analytics -- --dry-run
    pnpm collect:asc-analytics -- --retry
    pnpm collect:asc-analytics -- --from 2026-10-01 --to 2026-10-07

앱 ID는 공개 스토어 ID와 대조한다. 공급업체 번호와 분리해 관리한다. [Apple 상품 유형](https://developer.apple.com/help/app-store-connect/reference/reporting/product-type-identifiers/) 중 이 앱의 신규 다운로드는 1, 1F, 1T를 합산하고 재다운로드는 3, 3F, 3T를 합산한다. 7 계열 업데이트와 인앱결제 등은 제외한다. 음수 조정은 별도로 행 수만 기록한다. 이전 installs 수치와 이어 붙이지 않는다.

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
