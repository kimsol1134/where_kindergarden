# iOS 계측과 검증

## 행동 기준

`analytics_schema = 2`부터 직접 실행한 검색 뒤 7일 동안 두 곳 이상 비교한 뒤 같은 원을 찜하거나 그 원의 질문을 새로 저장한 기기, 또는 원별 상담 질문을 직접 완료한 기기의 합집합을 본다. 분모는 첫 직접 검색 이후 7일을 관찰할 수 있는 식별자로 한정한다. 비교 대상 일치는 기기 내에서 확인하며 원 목록이나 질문 원문을 분석용으로 보내지 않는다. 구버전 자동 검색과 새 직접 검색의 비율은 별도로 보고한다. 기기 수는 보호자 수와 다를 수 있다.

- `App Launched`는 프로세스 시작 한 번이다. `is_first_launch`는 기존 첫 실행 기록이 없는 경우만 참이다.
- `Session Started`는 시작 시점과 백그라운드에서 30분을 초과해 복귀한 경우다. 30분 이내면 같은 `session_id`로 `App Resumed`를 기록한다. 권한 시트 등 비활성 전환만으로는 세션을 만들지 않는다.
- `days_since_install`은 첫 실행과 현재 기기 달력 날짜의 차이다. 자정과 복귀 시 다시 계산한다. 재방문은 첫 실행 후 특정 날짜의 활동으로 산출하고 정확히 24시간을 뜻하는 지표와 구별한다.
- `Catalog Load Finished`는 성공과 실패 모두 기록한다. `First Results Presented`는 탐색 결과 영역이 준비되고 실제로 나타난 한 번이다. 초기 로딩과 온보딩이 포함될 수 있다.
- `Search Executed`의 `trigger`는 자동 갱신, 입력 대기, 검색 버튼, 지역 선택, 현재 위치, 지도 재검색, 원 선택, 조건 변경, 지우기, 최근 검색, 링크 진입을 구분한다. `is_direct`가 참인 경우만 직접 실행으로 센다. 입력 대기와 자동 갱신에는 600ms 지연을 둔다. 미완성 한글 끝 자모로 별도의 검색을 세지 않는다. 입력 중 자모를 감지했는지만 `included_ime_composition`에 남기며 자판이 조합 중간값을 노출하지 않으면 거짓으로 남는다. 결과를 빨리 눌러도 검색을 먼저 보내고 같은 `search_id`로 `Result Tapped`와 실제 `Detail Opened`를 연결한다.
- 검색 길이는 0, 1, 2–3, 4–7, 8자 이상으로만 보낸다. 입력 원문, 좌표, 휴대전화 번호, 상담 문장, 시간표, 외부 URL이나 자유 형식 오류는 보내지 않는다. 지역 코드는 첫 결과의 시군구를 나타낸다. 빈 결과에서는 생략한다.
- `Comparison Added`의 `detail_seen_in_run`은 같은 앱 실행 중 최근 24시간의 같은 원 상세 열람을 확인한다. 재실행을 포함하는 1일 전환 분석은 두 이벤트의 기관 ID를 대조한다. 추천 추가는 `recommended`, 교체 실행 취소는 `replace_undo`이며 실행 취소는 신규 추가 전환에서 뺀다.
- `Compare Viewed`는 원이 두 곳 이상 표시될 때다. `Compare Share Initiated`와 `Compare Share Result`는 `share_id`로 묶는다. 시스템 완료와 카카오 인계만 기존 `Compare Shared`에 포함하며 취소, 실패, 복사, 결과 미확인은 따로 집계한다. 재시도는 새 ID를 쓴다. 수신자 열람은 측정하지 않는다.
- `Review Link Tapped`는 접근 조건별 원문 열기 요청이다. `Review Viewer Closed`는 브라우저 시트를 닫았다는 뜻이다. 이후 동일한 원에서 찜 또는 비교를 이어가는지 확인하며 완독이나 로그인 성공은 추정하지 않는다.
- `Schedule Entry Shown`은 탐색·상세 버튼 표시, `Schedule Planner Viewed`는 입력 화면 열기, `Schedule Search Submitted`는 사용자가 확정한 검색이다. 첫 제출은 입력 화면과 같은 `flow_id`를 사용한다. 조건 재검색은 새 ID를 발급하며 `trigger`는 직접 실행, 시간 조정, 반경 확대에 따라 `submit`, `adjust`, `expand`로 구분한다. 미리보기를 위해 센 후보 수와 희망 시각은 기록하지 않는다.
- `Consultation Questions Saved`는 새로 저장된 개수만 기록한다. 저장 직후 전환은 `Consultation Questions Shown After Save`다. 수동 열람은 `Consultation Questions Opened`다. 새 세션 재열람은 최초 저장의 세션과 대조한다. `Consultation Status Changed`에서 완료와 취소는 `is_done`으로 나뉜다.

### 전송 경계

- 앱에서 직접 구성한 이벤트 속성은 [AnalyticsPayload](../ios/NativeApp/Sources/Services/AnalyticsPayload.swift)가 Mixpanel과 로컬 로그 직전에 검사한다. 이벤트별 등록 필드와 값 형식을 모두 통과한 항목만 남는다. 검색어·질문·공유 URL·소수 좌표를 제외하고 기관·흐름 식별자는 UUID, 지역은 다섯 자리 시군구 코드, 출처는 정해진 값만 허용한다. 기존 보고서용 `kindergarten_id`는 `kindercode`와 일치할 때만 남긴다. 공통 속성의 중간 갱신은 세션 ID, 설치 경과일, 분석 스키마만 가능하다.
- 분석을 끄면 대기 중인 공유의 결과 연결 기록과 기기의 비교 귀속·실험 배정을 삭제한다. 분석을 다시 켜도 도중에 끝난 공유를 재전송하지 않는다. 공유 자체와 개인 비교표·질문은 유지한다. SDK가 자동으로 붙이는 값과 이미 서버에 전송된 데이터는 별도의 실기기·보존 정책 확인 대상이다.
- 필드 추가 시 아래 사전과 값 검사 규칙을 함께 수정한다. `pnpm exec tsx scripts/generate-mixpanel-lexicon.ts --write-swift`로 소스 목록을 다시 만들고 변경 내용을 검토한다. 일반 실행은 목록 불일치 시 중단한다. 실제 외부 사전 업로드는 하지 않는다.

이벤트·속성 사전은 [이벤트 CSV](mixpanel-lexicon-events.csv), [속성 CSV](mixpanel-lexicon-properties.csv), [속성 연결표](../scripts/generate-mixpanel-lexicon.ts)를 함께 관리한다. `pnpm gen:mixpanel-lexicon`은 로컬 파일만 생성한다.

[iOS 화면 실험](PARENT_EXPERIMENTS.md)은 빌드에서 한 단계만 명시하면 사용할 수 있다. 그룹 배정과 화면 노출은 구분한다. 배정이 없는 빌드에서는 동네 정정률을 계산하지 않는다.

## 7일 후보 검토와 보조 지표

승인된 이벤트를 밀리초 단위로 내보낸 JSONL을 표준 입력으로 전달한다. 파일은 저장소 밖에서 취급한다. 운영 데이터는 `analytics_schema = 2`와 `is_testflight = false`가 모두 있어야 포함한다. 출력은 합계와 비율, Wilson 95% 구간이며 개인의 식별자, 기관명, 검색어나 원본 행은 출력하지 않는다. 새 버전 이전 기록으로 이 수치를 소급 계산할 수 없다.

```sh
pnpm exec tsx scripts/measure-parent-journey.ts YYYY-MM-DD YYYY-MM-DD YYYY-MM-DD < /private/events.jsonl
```

날짜는 한국 시간 기준으로 유입 첫날, 마지막 날, 관찰 완료일을 양 끝 포함으로 넣는다. 마지막에 앱 버전과 빌드 번호를 추가하면 그 빌드의 첫 적격 행동만을 각 지표의 시작점으로 삼는다. 이후 업데이트를 해도 동일 기기의 후속 행동은 추적한다. 입력에 서비스 중단이나 수집 공백이 있다면 판정을 보류한다. `through`는 마지막으로 수집을 완료한 날짜여야 한다.

- 기기별 최초 직접 검색부터 168시간이 지나지 않으면 `pending`이다. 유입은 기간 안의 첫 적격 행동이며 사용자의 생애 최초 행동과 구분한다. 종료 경계의 행동은 다음 기간에 속한다.
- 두 원 이상 비교 시 임시 `comparison_id`를 발급한다. 찜 또는 새 질문의 `matched_comparison`이 참이고 그 식별자와 같은 비교 화면을 이 기간 안에서 앞서 본 경우만 인정한다. 기기에서 최근 7일간의 비교를 대조한다. 분석 해제 또는 저장 목록 전체 삭제 시 해당 기록을 지운다. 다시 추가한 기존 질문은 중복 저장되지 않는다.
- 상담 질문 완료는 `is_done`이 참인 직접 변경이고, 같은 `change_id`에 대한 `is_undo`가 없어야 한다. 두 경로를 모두 충족한 기기는 한 번만 센다. 질문 본문과 후보 목록은 수집하지 않는다.
- 전체 검색과 직접 검색의 첫 10분을 따로 본다. 검색, 탭, 상세의 `search_id`와 탭·상세의 기관이 일치해야 한다. 검색어 0건 회복은 같은 10분 안에 결과가 있는 키워드 검색과 연결된 탭이 있는 경우다.
- 첫 상세의 같은 원 비교 추가, 첫 단독 추가 후 다른 원 추가, 첫 후기 뷰어 복귀 후 같은 원 찜·비교의 관찰 창은 각각 24시간이다. 교체 취소는 신규 추가에서 제외한다. 첫 추가 후 60초 내 같은 원 제거를 별도로 본다. 시간 검색 저장은 양수 결과 이후 24시간 안의 동일 `flow_id`가 필요하다.
- `launchSecondSchool1d`는 첫 실행부터 24시간 동안 첫 비교 추가로 한 곳이 된 기기 중 같은 24시간 안에 다른 원을 추가해 두 곳 이상에 도달한 비율이다. 시작 때 저장된 한 곳에 곧바로 두 번째 원을 더한 경우와 단순 복귀는 제외한다. `secondSchool1d`는 실행을 요구하지 않고 첫 단독 추가 시점부터 24시간을 추적한다. 두 분모는 다르다.
- `submittedKeywords.devices`는 직접 제출한 키워드의 고유 기기 수다. 0건 비중은 실행 건수로 계산하되 적은 수의 사용자가 반복한 경우를 판별하기 위해 기기 수도 확인한다.
- 상담을 직접 다시 연 경우에는 신규 저장 때와 다른 `session_id`를 확인한다. 세션 정보가 없으면 별도 집계한다. 공유는 중복 시도 ID를 합치고 미확인은 상태 수신에만 포함한다. 결과 충돌, 누락, 미확인을 실패율과 함께 본다.
- 표본 하한은 일반 지표 100, 상담과 공유 30이다. 키워드 0건 비중의 단위는 검색 실행이고 공유는 시도 건수다. 반복 행동의 구간은 독립 표본을 가정한 참고치다. 노출별 효과를 추정하려면 별도 표본 설계가 필요하다.

## 앱스토어 리뷰 요청

| 항목 | 값 |
|------|-----|
| 발동 경로 | `compare_shared` (비교표 공유 성공), `favorite_milestone` (즐겨찾기 2곳째) |
| 세션당 최대 | 1회 (두 경로 합산) |
| 앱 버전당 최대 | 1회 |
| 최소 재요청 간격 | 90일 |
| 연간 최대 | 3회 (iOS 시스템 한도와 동일) |

`Review Prompt Triggered`는 **호출**을 의미하며 실제 노출을 보장하지 않는다.
iOS가 표시 여부를 결정하고 앱에 알려주지 않으므로, 이 이벤트를 리뷰 획득 수로 해석하면 안 된다.
실제 성과는 App Store Connect의 평점 수로 확인한다.

## 개발 및 운영 프로젝트 분리

### xcconfig 분기 패턴

```
// KakaoKeys.local.xcconfig (git에서 제외)

WK_MIXPANEL_TOKEN_DEBUG = <Debug Mixpanel Project Token>
WK_MIXPANEL_TOKEN_RELEASE = <Release Mixpanel Project Token>

// WhereKindergartenNative.xcconfig
MIXPANEL_TOKEN[config=Debug] = $(WK_MIXPANEL_TOKEN_DEBUG)
MIXPANEL_TOKEN[config=Release] = $(WK_MIXPANEL_TOKEN_RELEASE)
```

- **Debug 빌드** (시뮬레이터/개발 디바이스): Dev Mixpanel 프로젝트로 전송 → 개발 노이즈와 실데이터 격리
- **Release 빌드** (TestFlight/App Store): Prod Mixpanel 프로젝트로 전송 → 실사용자 데이터만 포함
- `is_testflight` Super Property (`true`/`false`)로 TestFlight 배포분 추가 필터링 가능

### Info.plist 주입

기존 `KAKAO_NATIVE_APP_KEY` 주입 패턴과 동일:

```xml
<!-- ios/NativeApp/Config/NativeAppInfo.plist -->
<key>MIXPANEL_TOKEN</key>
<string>$(MIXPANEL_TOKEN)</string>
```

### NativeAppConfiguration 로드

```swift
// NativeAppConfiguration.live(bundle:) 내부에서 로드
let mixpanelToken = bundle.object(forInfoDictionaryKey: "MIXPANEL_TOKEN") as? String ?? ""
```

---

## 배포 점검

- 실제 호스트의 Release 기기 아카이브 단계에서 토큰 누락·Debug와의 중복을 차단한다. 시뮬레이터에서는 키 없이 동작한다. 공용 파일을 쓰는 경우에도 Debug와 Release 키를 구분한다.
- 배포 버전과 수신 이벤트 대조, 일별 다운로드 합산 및 복원은 [운영 문서](ASC_ANALYTICS_CRON.md)를 따른다. Sales 단위와 Mixpanel을 사람 단위로 연결할 수 없다. 시간대, 중복 실행, 추적 거부 및 설치와 실행 간 지연을 명시한다.
- 기기에서 강제 종료, 재시작, 29분·31분 복귀, 자정, 위치 거부, 한글 조합, 미확인 공유 복구를 점검한다. TestFlight와 실제 배포를 분리한다. 테스트 토큰과 진단용 식별자를 저장소에 넣지 않는다.
- 더보기의 분석 설정은 SDK 수집과 앱 이벤트 전송을 함께 제어한다. 선택한 지역은 기기에서 최근 10건까지 보관하며 기기 GPS는 최근 검색에서 제외한다. 카카오·Apple의 검색 및 지도 처리와 분석 이벤트는 별개다. 현재 공지된 보존 기간 5년을 운영 프로젝트 설정과 대조하고, 삭제 요청은 요청자 확인 후 공급자별 절차로 처리하고 결과를 기록한다.
- 제출 전 [개인정보처리방침](../src/app/privacy/page.tsx), 실제 SDK 설정과 App Store Connect의 수집 항목·사용 목적·연결 여부·추적 여부를 대조한다. IDFV의 사용이나 앱 재설치만으로 익명성 또는 식별자 변경을 단정하지 않는다.
