# 등·하원 시간으로 유치원 비교하기

iOS 첫 버전 제안 · 2026년 12월 1일

보호자가 원하는 두 시각을 입력하면 근처 유치원의 공시 운영시간을 비교하고, 전화나 방문 때 물어볼 질문을 원별로 가져갈 수 있다. 첫 버전의 완료 지점은 **질문을 저장하고 앱을 다시 열어 같은 원에서 찾아보는 것**이다.

![등하원 시간 입력, 세 원의 운영시간 비교, 상담 질문 선택 화면](mockups/ios-schedule-compare.png)

시안의 망원동 검색 결과, 원 이름, 거리, 운영시간은 기능을 설명하기 위한 예시다. 그림은 ImageGen으로 생성했다. 실제 비교 막대와 시간 눈금은 분 단위 값에서 계산한다.

## 화면과 동작

| 화면 | 보호자의 행동 | 구현할 동작 |
|---|---|---|
| 탐색 → 등·하원 시간 | 검색할 동네와 반경을 보고 등원·하원 시각을 정한다. | 기존 위치·반경을 가져오고, 위치가 없으면 동네를 직접 선택한다. 시간 선택기는 5분 단위로 제공한다. 하원 시각이 등원 시각보다 늦어야 검색할 수 있다. |
| 유치원 비교 | 원하는 시간대와 각 원의 운영시간을 한눈에 대조한다. | 반경 안에서 두 시각을 모두 포함하는 원을 가까운 순서로 최대 3곳 보여준다. 각 행에 이름, 직선거리, 공시 시작·종료 시각을 적는다. 같은 축에 요청 구간을 음영으로 표시한다. 더 많은 후보가 있으면 한 곳씩 바꿔 비교하고, 시간이나 반경도 수정할 수 있다. |
| 상담 질문 저장 → 찜한곳 | 필요한 질문만 골라 저장하고 상담 때 다시 꺼낸다. | 질문을 원별로 묶고 버튼에 선택 개수를 표시한다. 저장 후 ‘저장한 질문 보기’로 연결한다. ‘찜한곳’ 안에서 찜 여부와 독립적으로 원별 질문을 조회하거나 확인 완료·삭제할 수 있다. 이미 저장한 질문은 중복 생성하지 않는다. |

예시 조건은 **08:30 등원, 18:30 하원**이다. 숲길유치원의 공시 종료 시각이 18:30이면 조건에 포함하되, “18:30 하원은 별도 신청이 필요한가요?”를 함께 제안한다. 표에 나오는 시간이 실제 등원 허용 시각, 돌봄 신청 자격, 차량 승하차 시각까지 증명하는 것은 아니다. 화면에서 쓰는 표현은 ‘공시 운영시간’으로 통일한다.

## 데이터 준비와 매칭

2026년 1차 카탈로그의 고유 유치원 7,149곳에 운영시간 문자열이 있다. 시·분의 범위와 시작이 종료보다 이른지를 검사하면 7,148곳이 통과한다. 나머지 한 곳의 값은 `18:30~18:30`이다. 검사를 통과한 곳 중 전국 3,160곳의 운영시간이 08:30~18:30을 포함한다. 이 수치는 반경 적용 전 카탈로그 집계다. [카탈로그 메타데이터](../public/data/kindergartens.meta.json) · [카탈로그](../public/data/kindergartens.json)

- 검색 조건은 같은 날의 분 단위 수치로 비교한다. 원의 시작 시각 ≤ 원하는 등원 시각, 원하는 하원 시각 ≤ 원의 종료 시각을 모두 만족해야 한다. 표시용 반올림은 판정 이후에 한다.
- 현재 수집기는 원문에 여러 시각이 나오면 첫 시각과 마지막 시각을 연결할 수 있다. 출시 전에 복수 과정·요일·분리된 구간이 있는 원문 표본과 대조한다. 연속 운영 여부를 확인할 수 없는 행은 ‘시간 확인 필요’로 처리한다. [운영시간 정규화](../scripts/sync-kindergartens.ts)
- 0곳이면 입력한 조건을 보여주고 ‘반경 넓히기’와 ‘시간 바꾸기’를 제공한다. 1~2곳이면 실제 개수로 계속 진행한다. 시간이 없거나 유효하지 않은 원을 끼워 넣지 않는다.
- 이미 수동으로 고른 비교 목록이 있을 수 있다. 시간 검색 결과는 임시 비교 목록으로 열어 기존 목록을 유지한다. 사용자가 후보를 교체해도 앞서 저장한 질문은 해당 유치원에 남는다.

## 구현 순서와 완료 조건

| 순서 | 변경 범위 | 완료 조건 |
|---|---|---|
| 1. 운영시간 판정 | 원문 표본을 점검하고 검색 도메인에 시간 구간 판정을 추가한다. 기존 반경·위치 계산을 사용한다. | 경계 시각과 정확히 일치, 1분 초과, 누락, 잘못된 시·분, 동일 시각, 분리된 구간을 각각 테스트한다. [검색 엔진](../ios/NativeApp/Sources/Domain/Services/KindergartenSearchEngine.swift) |
| 2. 입력·비교 | ‘탐색’에 진입점을 두고 기존 비교 화면에 운영시간 행과 시간대 표시를 추가한다. | 0·1·2·3·4곳 이상인 경우, 후보 교체, 위치 권한 거절 후 동네 선택, 뒤로 갔다가 입력값 복원을 확인한다. 큰 글씨와 VoiceOver에서도 숫자만으로 비교할 수 있다. [비교 화면](../ios/NativeApp/Sources/Features/Compare/CompareMatrixView.swift) |
| 3. 원별 질문 저장 | 기존 기기 내 저장 방식을 사용한다. 원 코드, 질문 유형, 질문에 들어간 시각, 저장 당시 문구, 확인 상태를 기록한다. | 같은 원·같은 질문·같은 시각은 한 번만 저장된다. 같은 질문이라도 원이나 질문의 시각이 다르면 구분된다. 앱 재실행과 비교 후보 변경 후에도 질문을 찾을 수 있다. [기기 내 저장](../ios/NativeApp/Sources/Services/NativeAppPersistence.swift) · [찜한곳](../ios/NativeApp/Sources/Features/Saved/SavedView.swift) |
| 4. 사용성 검증·계측 | 보호자에게 자신의 일정으로 후보를 찾고 상담 질문을 저장한 뒤 다시 꺼내보게 한다. 검색 제출, 결과 노출, 저장 성공, 저장한 질문 다시 열기를 계측한다. | 화면 재렌더링·뒤로 가기·저장 연타로 중복 집계되지 않는지 확인한다. 해당 흐름에서 정확한 위치, 시각, 질문 본문은 분석 이벤트로 보내지 않는다. [기존 분석 이벤트](../ios/NativeApp/Sources/Services/Analytics.swift) |

## 구현한 iOS 화면

탐색의 ‘등·하원 시간’에서 입력과 비교를 시작한다. 원별 질문을 저장하면 ‘찜한곳 → 저장한 상담 질문’이 열린다. 거리와 시간 구간은 카탈로그로 계산한다. 입력 화면의 동네 풍경은 ImageGen에서 생성한 뒤 앱 에셋에 포함했다. [앱에 포함된 일러스트](../ios/App/App/Assets.xcassets/ScheduleDay.imageset/day.jpg)

<details>
<summary>등·하원 일러스트 제작 프롬프트</summary>

```text
Wide horizontal panoramic premium editorial watercolor and opaque gouache illustration asset for a Korean native iOS kindergarten finder. Art directed, polished, environmental storytelling; Korean neighborhood at two times of day in one contiguous landscape. LEFT: a parent and a little child with a yellow backpack walking hand in hand toward a small light apricot community kindergarten in luminous morning light. CENTER: modest two-storey kindergarten, sage roof, cream walls, textured wood gate, curved walking path, soft leafy elm tree. RIGHT: another small parent-child silhouette leaving in warm late-afternoon light with long shadows. Contemporary Seoul quiet low-rise neighbourhood, credible scale, elevated children's book landscape artwork, simple legible shapes, nuanced ink edges, refined colored pencil highlights and matte painterly paper. Airy warm ivory sky across the upper quarter, muted jade, deep forest, gentle ochre and coral, dark details for rich but calm contrast. Panoramic composition 3:1 with all people and important features contained within middle 70% of height for a modest cropped mobile landscape banner. Image should feel specifically commissioned for a parent-facing Korean app. Pure artwork edge to edge, no frame, no badges, no text or printed letters anywhere, no clocks, no UI or devices.
```

</details>

## 출시 후 볼 지표

1. **주 지표**는 후보를 1곳 이상 본 사용자 중 같은 검색 흐름에서 질문을 1개 이상 저장한 사용자 비율이다. 사용자별 첫 적격 검색을 기준으로 앱 버전별 출시 첫 14일을 집계한다.
2. **결과 0곳 비율**은 전체 시간 검색 제출 건수 중 0곳을 반환한 비율이다. 이 값과 후보 1~2곳, 3곳 이상 비중을 같이 보면 어느 단계에서 선택지가 부족한지 알 수 있다.
3. **7일 내 질문 재열람률**은 최초 저장 사용자 중 저장 세션 종료 후 7일 안에 ‘찜한곳’에서 질문을 다시 연 비율이다. 7일 관찰이 끝난 사용자만 분모로 쓰고 테스트 설치는 제외한다.

<details>
<summary>시안 제작에 사용한 ImageGen 프롬프트</summary>

```text
Use case: ui-mockup. Create ONE meticulously typeset high-fidelity iOS product design board showing THREE complete, legible, distinct Korean app screens side by side, read left to right. This is an actual interaction proposal for the Korean kindergarten finder '유치원 어디가', used by parents on the go. Landscape 3:2 canvas; three matching tall, straight-on iPhone screen canvases, nearly edge to edge with slim warm-gray gutters, no metallic devices, no tilt, no external titles or annotations, all three top edges and home indicators aligned. Polished, calm native SwiftUI look: off-white mist background with almost imperceptible mint and butter watercolor wash, very dark ink text, fine neutral dividers, white rounded surfaces, deep jade evergreen primary controls, restrained golden daylight accents. Korean native Apple SD Gothic Neo typography, large accessible sizes, clean neat Hangul, crisp tabular numerals. Strong typographic hierarchy. A parent should understand the flow immediately. No marketing copy, watermarks, stock photos, badges, random decorative characters or fake navigation. Aim for a well-crafted shipped-quality utility interface. Use generous vertical rhythm and put primary CTA in a consistent bottom zone. Time typography and the shared time-axis visualization are the visual focus.

LEFT SCREEN • Set a family's weekday hours. iOS status bar 9:41 and back chevron. Large title "등·하원 시간". Beneath it a location pin and "망원동 · 반경 3km" with a subtle chevron, usable location control. One white rounded card with two spacious rows: tiny line sunrise icon, label "등원", large editable "08:30"; tiny sunset icon, label "하원", large editable "18:30". Under the card, a restrained, wide horizontal visualization of a SINGLE DAY on the same screen - small rising sun moving to dusk across a gentle curved arc mounted on a thin baseline, no scenic photograph or characters, endpoint captions "08:30" and "18:30". Below in small but legible dark gray text "공시 운영시간을 기준으로 찾아요." Wide deep green button at the bottom "시간 맞는 원 찾기".

MIDDLE SCREEN • Compare three nearby schools using the same hours. Large header "유치원 3곳 비교". Beneath it a pale jade clock pill "08:30 등원 · 18:30 하원", small "조건 수정" action. A continuous white comparison panel, with a single shared horizontal clock axis and subtly shaded vertical band from requested 08:30 to 18:30. Header "공시 운영시간". Three vertically stacked rows, precisely 3 schools, times and distances are independently and clearly legible. "새봄유치원" with "0.6km" at right; "08:00–19:00" and a horizontal jade line on the common time scale. "숲길유치원" with "1.1km" at right; "07:30–18:30" and its own horizontal line on same scale ending exactly at the requested 18:30. "다온유치원" with "1.8km" at right; "08:30–19:30" and a horizontal line beginning exactly at requested 08:30 and ending later. Labels if needed only "07:00" and "20:00" for extreme axis ends. Every row covers the requested interval. Bottom primary action "확인할 항목 고르기". Do not award winners, stars or percentages.

RIGHT SCREEN • Choose what to ask individually on a call. Large header "상담 질문 저장". Smaller text "원에 직접 확인할 질문을 골라요." Three calm separated white groups, one choice per school in the EXACT same order, header above the question in each group. Group 1 "새봄유치원" with square selected green check and the question "08:30 등원 시 아침 돌봄이 있나요?" Group 2 "숲길유치원" with square selected green check and "18:30 하원은 별도 신청이 필요한가요?" Group 3 "다온유치원" with empty selection square and "방학에도 같은 시간에 운영하나요?" All text should fit with natural Hangul wrapping if needed. Small heart outline above bottom action, "찜한곳에서 다시 볼 수 있어요." Wide green button "질문 2개 저장". The two green checks are selection to save, not answered questions. No bottom tab bar necessary on these focused child screens. No arrow overlays between panels. Accurate spelling of all Korean words and times, no substitution.
```

</details>
