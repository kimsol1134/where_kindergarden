# 우리동네 유치원 iOS 화면 시안 생성 프롬프트

모든 화면은 ImageGen으로 개별 생성했다. 각 요청에는 공통 프롬프트와 해당 화면 프롬프트를 순서대로 사용했다. 기준 이미지는 기존 등·하원 입력 화면이다. 일러스트 참조에는 기존 등굣길 그림을, 브랜드 참조에는 앱의 배낭·돋보기 심벌을 함께 사용했다.

## 공통 프롬프트

Use case: ui-mockup. Redesign the attached Korean iOS app screenshot into ONE new full-screen native iPhone screenshot for the exact destination described below. Keep the approved visual family, not the source screen's contents. Single portrait canvas aspect ratio approximately 9:19.5; no side by side devices, no outer hardware/bezel, no conceptual board or text outside the screen. Status bar 9:41, native safe areas. Strong, clean Korean Apple SD Gothic Neo typography, heavy ink-black native navigation title on left, compact medium regular body, tabular numbers. Bone ivory paper (#FAFBF5), warm white surfaces, deep forest jade (#216140) actions and sage selected states, fine warm-gray hairlines, small sunflower ochre accents; thin SF-style glyphs, restrained paper grain ONLY in any art, absolutely crisp actual UI. Keep 20pt margins, generous touch targets, 16pt corners; make it feel professional and useful on a real phone. Where specifically requested create art in exactly the hand-painted Korean-neighborhood gouache/watercolor spirit of the reference. Keep illustrated scenery away from factual data. Clean contrast, harmonious editorial rhythm, consistent type sizes. Exact Hangul copy specified by screen; avoid English filler, tiny unrelated text, promotional slogans, invented stars, fake logo, portraits/testimonials or app features not listed. Entire screen visible top to bottom.

## 01 앱 시작

브랜드를 알아본 뒤 바로 탐색으로 넘어간다.

참조 이미지는 등·하원 입력 화면, 앱 심벌, 등굣길 그림이다.

The brand launch screen only. The additional supplied icon reference is the genuine app identity: replicate the exact overlapping sage backpack, golden handle, round magnifier motif visibly at the center; don't give it a new mascot. Under it only the name "우리동네 유치원". Lower third watercolor panorama with a low Korean school gate under one large leafy tree and two very small parent-and-child figures entering, soft paper-faded edges. Lots of plain light cream negative space. No back button, CTA, tabs, or progress text.

## 02 첫 방문 안내

한 화면에서 현재 위치와 직접 동네 선택 중 하나로 시작한다.

참조 이미지는 등·하원 입력 화면과 등굣길 그림이다.

Single actionable first-run welcome screen. Top right "건너뛰기". Top half is one fresh high quality watercolor of a Korean adult and small child wearing an ochre backpack looking at paths through a sunny Korean residential neighborhood, beautifully framed, as reference, not a real-school photo. Large two-line heading "어느 동네에서 찾아볼까요?" Small copy "동네를 정하면 가까운 유치원을 비교할 수 있어요." Bottom strong dark green full-width button with pin "현재 위치로 찾기"; underneath a real, clearly tap-able secondary action "동네 직접 선택". No tabs, no mandatory login, no carousel.

## 03 탐색 지도

지도와 결과 목록을 한 화면에 두고 등·하원 검색을 바로 연다.

참조 이미지는 등·하원 입력 화면이다.

Root map discovery. Header "탐색", small current neighborhood selector "망원동 ▾". Search field "동네 또는 유치원 검색". Chips "등·하원 시간", "필터". Main discovery canvas: a believable modern 2D street map of an illustrative Seoul neighborhood, cream blocks, jade-sage park patches, a powder blue river near bottom edge, 3 school pins, one selected dark green. Sparse labels "망원동", "망원역". Map is a legible cartographic tool with streets, not a painting or decorative landscape. A white anchored half-height results sheet with drag handle "가까운 유치원", one fully visible row "새봄유치원", "국공립 · 0.6km", "08:00–19:00", heart and compact "비교 담기"; hint of next row "숲길유치원". Distinct priorities for map movement, school selection and compare. Pinned bottom native tab bar with exactly four correctly spelled labels in this order: "탐색" search icon, "비교" grid icon, "찜한곳" heart icon, "더보기" ellipsis icon. Only "탐색" is active dark green.

## 04 동네·유치원 검색

주소와 유치원 이름 결과를 나눠 검색 기준점을 고른다.

참조 이미지는 등·하원 입력 화면이다.

Focused location-and-school search state, usable in both discovery and schedule flow. Large title "검색할 위치". Active native search field showing "망원", clear X. Two sections with distinctive pin vs building glyphs. "주소·장소": "망원동" / "서울 마포구", "망원역" / "서울 마포구". "유치원": "새봄유치원" / "서울 마포구". Apple Korean Hangul software keyboard occupies lower third, restrained gray and white, single search action "검색". Content stays above keyboard. Calm solid background; no illustration. A single upper-left native back chevron, no bottom tabs; appropriate home indicator.

## 05 탐색 목록

거리와 공시 운영시간을 보고 상세 보기 또는 비교 담기를 선택한다.

참조 이미지는 등·하원 입력 화면이다.

Expanded search result list, map mostly collapsed to small action "지도 보기". Header "망원동 주변 유치원", locality strip "반경 3km" and "거리순", filter action. Three clear list rows with matching order. Row 1 "새봄유치원", "국공립 · 0.6km", clock "08:00–19:00", small "비교함에 담김". Row 2 "숲길유치원", "사립 · 1.1km", clock "07:30–18:30", selected in comparison. Row 3 "다온유치원", "사립 · 1.8km", clock "08:30–19:30", small outline "비교 담기". Each row has separate heart target and plausible roomy touch padding; no hero art or school photographs. Floating slim jade CTA "담은 2곳 비교하기" above tabs. Pinned bottom native tab bar with exactly four correctly spelled labels in this order: "탐색" search icon, "비교" grid icon, "찜한곳" heart icon, "더보기" ellipsis icon. Only "탐색" is active dark green.

## 06 상세 필터

조건을 조합하고 초기화하거나 검색에 적용한다.

참조 이미지는 등·하원 입력 화면이다.

Native nearly full-height modal edit sheet presented over a subtle glimpse of desaturated map, short grabber. Title "상세 필터", right text button "초기화". "기관 유형" segmented "전체", "국공립", "사립"; selected 전체. "검색 반경" three chips "1km", "3km", "5km"; selected 3km. "원하는 조건" in a grouped list: "방과후 운영" switch ON, "통학차량" OFF, "실내 놀이터" OFF. Optional slim navigation row "등·하원 시간 설정" with clock. Dark green bottom CTA "조건 적용". Screen is visual, crisp, functional; no background mural, no tabs.

## 07 유치원 상세

운영시간, 돌봄, 연락처와 결원 공개 여부를 출처별로 확인한다.

참조 이미지는 등·하원 입력 화면과 등굣길 그림이다.

Kindergarten detail sheet. A single upper-left native back chevron, no bottom tabs; appropriate home indicator. Heart in top right. Title "새봄유치원". Subtitle "국공립 · 망원동 · 0.6km". Small slim gouache banner of anonymous green leaves, school gate and path; thematic not photographic, no landmark claim. Segmented control "기본 정보" active, "후기" inactive. Distinct white group with rows "공시 운영시간" — "08:00–19:00"; "방과후" — "운영"; "통학차량" — "운영". Small source label "유치원알리미 공시". Separate muted block "공식 결원정보" with status "공개 기간 종료", no number of seats, secondary "다음 공개 예정 2027.03.02". Bottom one primary "비교 담기", secondary icon/label "전화하기".

## 08 후기 원문

글의 출처를 먼저 보고 외부 원문을 연다.

참조 이미지는 등·하원 입력 화면이다.

Review subsection of school detail, compact header "새봄유치원", A single upper-left native back chevron, no bottom tabs; appropriate home indicator. Segmented control "기본 정보" and selected "후기". Section heading "후기 원문". Two article rows with external-link icon. "네이버 블로그" / "유치원 설명회 방문 기록" and "네이버 카페" / "입학 상담 때 물어본 것들". Tiny muted watercolor motif of an open notebook and pencil as small header vignette optional; not photography and no artwork intruding into links. Enough breathing room. Slim secondary action "후기 링크 제보하기". No stars, numeric ratings, author portraits, quotations or invented review excerpts.

## 09 후보 비교표

같은 항목을 가로로 읽고 차이가 있는 행만 남겨본다.

참조 이미지는 등·하원 입력 화면이다.

Root comparison screen, large title "유치원 비교". Compact subtitle "선택한 3곳". Functional "차이점만 보기" switch OFF. A compact but genuinely legible three-school comparison table: left row headers, three school columns "새봄", "숲길", "다온". Data EXACTLY: "거리" : "0.6km", "1.1km", "1.8km"; "설립" : "국공립", "사립", "사립"; "통학차량" : "운영", "미운영", "운영"; "방과후" : "운영", "운영", "운영". Straight aligned rows, all values readable; gentle alternate row surface, no trophy/winner or rankings. Intro over the table can feature a tiny 3-color school-tab motif only. Bottom "가족에게 비교표 보내기" with share icon. Pinned bottom native tab bar with exactly four correctly spelled labels in this order: "탐색" search icon, "비교" grid icon, "찜한곳" heart icon, "더보기" ellipsis icon. Only "비교" is active dark green.

## 10 비교표 공유

가족에게 보낼 세 곳을 확인한 다음 공유 수단을 고른다.

참조 이미지는 등·하원 입력 화면과 등굣길 그림이다.

Native sharing preview sheet in Korean from compare root. Title "비교표 보내기". Large share preview: tasteful wide original Korean neighborhood gouache panorama at top and recipient preview text "망원동 유치원 3곳" then three names "새봄유치원 · 숲길유치원 · 다온유치원" with breaking allowed. Inside preview small link caption "비교표 열기" with external arrow, not a phone number. Below two generous sharing actions: warm pale-yellow Kakao-styled "카카오톡으로 보내기" with speech bubble and subdued "다른 방법으로 공유" with system share glyph. Sheet title and grabber, no tabs, no real contact names/photos or message-sending confirmation.

## 11 등·하원 시간 입력

원하는 두 시각과 동네를 한 번에 확인한다.

참조 이미지는 등·하원 입력 화면과 등굣길 그림이다.

Improve the supplied approved schedule input screenshot while preserving its contents and signature Korean school watercolor. A single upper-left native back chevron, no bottom tabs; appropriate home indicator. Title "등·하원 시간". Soft jade row "망원동" and "반경 3km". White group with sunrise row "등원" large tabular "08:30" and sunset row "하원" large "18:30". Below put the actual reference neighborhood illustration in a wide banner with the LEFT parent in morning and small RIGHT parent in evening, no text embedded in the art. Underneath small text "공시 운영시간을 기준으로 찾아요." Strong bottom full width "시간 맞는 원 찾기". Balanced spacing, all controls usable.

## 12 시각 선택

5분 단위로 시각을 정한 뒤 입력 화면에 적용한다.

참조 이미지는 등·하원 입력 화면이다.

Time editing bottom sheet. Upper background shows the "등·하원 시간" screen with its two time rows and small watercolor strip dimmed softly. Real bright lower modal sheet covering 45% of height with grab handle, centered title "하원 시각", "취소" left, dark jade "적용" right. Native two-column wheel in a horizontal pale jade focus band. Selected center "18시" and "30분"; above "17시", "25분"; below "19시", "35분". Accurately aligned. Keep distinction between background and wheel. No numeric keyboard, no tabs, no engineering annotations.

## 13 운영시간 비교

희망 구간이 각 원의 시작·종료 시각과 어떻게 겹치는지 확인한다.

참조 이미지는 등·하원 입력 화면이다.

Schedule search comparison, NOT generic table. A single upper-left native back chevron, no bottom tabs; appropriate home indicator. Title "유치원 3곳 비교". Clock pill "08:30 등원 · 18:30 하원", "조건 수정". Single white panel, header "공시 운영시간". One shared horizontal time scale, endpoints "07:00" and "20:00", a pale sage vertical band for requested 08:30 through 18:30. Three stacked rows "새봄유치원", "08:00–19:00", "0.6km"; "숲길유치원", "07:30–18:30", "1.1km"; "다온유치원", "08:30–19:30", "1.8km". Slim horizontal jade bars aligned to same scale; second ends exactly at right edge of the shaded band, third starts exactly at left edge. Small "원 교체" action for a row. CTA "확인할 항목 고르기". Only data text and chart, no illustrations, stars, or red/green ranking.

## 14 비교할 원 교체

현재 후보 한 곳을 다른 시간 조건 일치 후보로 바꾼다.

참조 이미지는 등·하원 입력 화면이다.

A replacement candidate selection sheet, grabber, back/close. Title "대신 비교할 원". Small context "새봄유치원 대신 비교해요". Requested time chip "08:30–18:30". Three selectable rows, small unselected radio circles and one clearly selected with green border: "누리유치원" / "08:00–19:00 · 2.0km" selected; "솔잎유치원" / "07:30–19:00 · 2.2km"; "한빛유치원" / "08:30–19:30 · 2.5km". Clear single bottom CTA "이 원으로 교체". Warm white flat list with round controls, no tabs or paintings.

## 15 상담 질문 선택

전화나 방문 때 물어볼 질문을 원별로 골라 저장한다.

참조 이미지는 등·하원 입력 화면이다.

Select questions before calling schools, not answered checkmarks. A single upper-left native back chevron, no bottom tabs; appropriate home indicator. Header "상담 질문 저장". Subtitle "원에 직접 확인할 질문을 골라요." Exactly three white school groups. "새봄유치원" selected checkbox with "08:30 등원 시 아침 돌봄이 있나요?"; "숲길유치원" selected checkbox with "18:30 하원은 별도 신청이 필요한가요?"; "다온유치원" empty checkbox with "방학에도 같은 시간에 운영하나요?". Slim "다른 질문 보기" link. Bottom button "질문 2개 저장". Large type with natural Korean wrapping.

## 16 찜한곳

찜한 원과 저장한 상담 질문을 서로 구분해 다시 찾는다.

참조 이미지는 등·하원 입력 화면과 등굣길 그림이다.

Saved root. Title "찜한곳". First prominent slim pale mint card "저장한 상담 질문" with checklist glyph, "2개" and a chevron, small commissioned watercolor pocket notebook and leaf in right corner only. Next section "찜한 유치원" two rows with solid heart, "새봄유치원" / "국공립 · 망원동", "숲길유치원" / "사립 · 망원동"; optional compact call icon. Lower section "최근 검색" simple row "망원동 · 반경 3km" with clock icon. This is a working personal shortlist, recognizable, low clutter. Pinned bottom native tab bar with exactly four correctly spelled labels in this order: "탐색" search icon, "비교" grid icon, "찜한곳" heart icon, "더보기" ellipsis icon. Only "찜한곳" is active dark green.

## 17 저장한 상담 질문

통화 중에도 원별 질문과 확인 완료 여부를 구분한다.

참조 이미지는 등·하원 입력 화면이다.

Saved checklist detail. A single upper-left native back chevron, no bottom tabs; appropriate home indicator. Header "저장한 상담 질문". Segmented filter "전체" selected, "미확인", "확인 완료". Progress caption "2개 중 1개 확인" and a short half-filled jade bar. School group "새봄유치원": a muted checked ROUND circle, "08:30 등원 시 아침 돌봄이 있나요?" and small "확인 완료". School group "숲길유치원": an empty ROUND circle and "18:30 하원은 별도 신청이 필요한가요?", small "미확인". School heading may have small telephone icon for future contact shortcut. Native list, no primary save button (already saved), no fake notes, no illustrative campus photography.

## 18 더보기

권한과 정보 출처를 확인하고 도움말과 문의에 접근한다.

참조 이미지는 등·하원 입력 화면과 등굣길 그림이다.

Settings/help root. Header "더보기". Compact editorial identity band "우리동네 유치원" with a small painted cream-and-sage school gate scene cropped on the right. First grouped native list "지원": "자주 묻는 질문", "문의하기", "개인정보처리방침". Second group "권한 및 정보": "위치 권한" value "사용 중", "데이터 출처" chevron, "앱스토어에서 평가하기" with external arrow. A modest scannable layout, no sales cards or subscription, no debug controls. Pinned bottom native tab bar with exactly four correctly spelled labels in this order: "탐색" search icon, "비교" grid icon, "찜한곳" heart icon, "더보기" ellipsis icon. Only "더보기" is active dark green.

## 19 시간 조건 결과 없음

기존 조건을 보여주고 반경과 시간을 조정할 수 있게 한다.

참조 이미지는 등·하원 입력 화면과 등굣길 그림이다.

Empty schedule comparison result. A single upper-left native back chevron, no bottom tabs; appropriate home indicator. Small top title "검색 결과". Compact strip "망원동 · 반경 1km" and "07:30 등원 · 19:30 하원". Center small bespoke watercolor vignette of a rolled-up street map and a green magnifying glass beside a yellow pencil, on warm ivory. Strong honest message "시간이 맞는 원을 찾지 못했어요". Short body "반경을 넓히거나 등·하원 시간을 바꿔 보세요." One green action "반경 3km로 넓히기" and secondary text button "시간 바꾸기". Result is absence within these search conditions, not nationwide absence. No candidate cards or tabs.

## 20 위치 권한 없이 탐색

권한을 허용하지 않아도 동네 이름으로 탐색을 계속한다.

참조 이미지는 등·하원 입력 화면과 등굣길 그림이다.

Location unavailable recovery visible WITHIN discovery app, not the OS permission dialogue. Title "검색할 동네 선택". Calm sparse watercolor vignette of a neighborhood signpost and folded paper map framed by two small trees, no lettering in illustration. Message "현재 위치를 사용할 수 없어요". Helper "동네 이름으로도 가까운 원을 찾을 수 있어요." Strong actionable full-width "동네 직접 선택", smaller secondary "위치 권한 설정 열기". Subtle back chevron; no modal system alert, no warning triangle or guilt.
