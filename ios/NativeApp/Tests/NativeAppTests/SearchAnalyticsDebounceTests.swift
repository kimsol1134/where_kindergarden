import XCTest
@testable import Domain
@testable import Features
@testable import Models
@testable import Services

/// 검색창은 글자가 바뀔 때마다 뷰모델을 갱신한다. 계측이 디바운스되지 않으면
/// "강남"을 입력하는 동안 `Search Executed`가 네 번 발생하고, 조합 중 상태의 0건 결과가
/// 검색 실패로 기록된다. 이 테스트는 그 회귀를 막는다.
@MainActor
final class SearchAnalyticsDebounceTests: XCTestCase {

    // MARK: - Stubs

    private final class StubKindergartenRepo: KindergartenProviding, @unchecked Sendable {
        var kindergartens: [KindergartenRaw]
        var isLoading = false
        var error: String?

        init(kindergartens: [KindergartenRaw]) { self.kindergartens = kindergartens }
        func load() async {}
    }

    private final class StubReviewRepo: ReviewProviding, @unchecked Sendable {
        var reviewsData: ReviewsData?
        var isLoading = false
        var error: String?

        init(reviewsData: ReviewsData? = nil) { self.reviewsData = reviewsData }
        func load() async {}
        func reviews(for kindercode: String) -> [ReviewLink] {
            reviewsData?.reviews[kindercode] ?? []
        }
    }

    private final class StubVacancyRepo: VacancyProviding, @unchecked Sendable {
        var vacancyData: VacancyDataset?
        var isLoading = false
        var error: String?

        func load() async {}
        func vacancy(for kindercode: String) -> VacancySummary? { nil }
        func vacancyCount(for kindercode: String) -> Int { 0 }
    }

    private final class StubCompareRepo: CompareStoring, @unchecked Sendable {
        var selection = CompareSelection()

        func toggle(id: String) -> CompareToggleResult {
            if selection.ids.contains(id) {
                selection = CompareSelection(ids: selection.ids.filter { $0 != id })
                return .removed
            }
            selection = CompareSelection(ids: selection.ids + [id])
            return .added
        }
        func remove(at index: Int) {
            var ids = selection.ids
            guard ids.indices.contains(index) else { return }
            ids.remove(at: index)
            selection = CompareSelection(ids: ids)
        }
        func replace(with selection: CompareSelection) { self.selection = selection }
        func contains(_ kindercode: String) -> Bool { selection.ids.contains(kindercode) }
        func order(for kindercode: String) -> Int? { selection.ids.firstIndex(of: kindercode) }
    }

    private final class StubFavoriteRepo: FavoriteStoring, @unchecked Sendable {
        var favorites: [FavoriteItem] = []

        func toggle(for kindergarten: Kindergarten) {
            if let index = favorites.firstIndex(where: { $0.kindercode == kindergarten.kindercode }) {
                favorites.remove(at: index)
            } else {
                favorites.append(
                    FavoriteItem(
                        kindercode: kindergarten.kindercode,
                        name: kindergarten.name,
                        address: kindergarten.address,
                        type: kindergarten.type
                    )
                )
            }
        }
        func isFavorite(_ kindercode: String) -> Bool {
            favorites.contains { $0.kindercode == kindercode }
        }
        func delete(atOffsets offsets: IndexSet) -> [IndexedFavoriteItem] { [] }
        func restore(_ items: [IndexedFavoriteItem]) {}
    }

    private final class StubRecentSearchRepo: RecentSearchStoring, @unchecked Sendable {
        var recentSearches: [RecentSearch] = []

        func record(_ search: RecentSearch) { recentSearches.insert(search, at: 0) }
        func delete(atOffsets offsets: IndexSet) -> [IndexedRecentSearch] { [] }
        func deleteAll() -> [IndexedRecentSearch] { [] }
        func restore(_ items: [IndexedRecentSearch]) {}
    }

    private final class StubLocationProvider: CurrentLocationProviding, @unchecked Sendable {
        func requestCurrentLocation() async throws -> Coordinates {
            Coordinates(lat: 37.4981, lng: 127.0276)
        }
        func permissionState() -> LocationPermissionState { .notDetermined }
    }

    private struct StubRemoteSearch: RemoteLocationSuggesting {
        var isConfigured: Bool { false }
        var unavailableMessage: String { "검색 서비스를 사용할 수 없어요" }
        func suggestions(for query: String, near origin: Coordinates?) async -> RemoteLocationSearchResult {
            RemoteLocationSearchResult(suggestions: [])
        }
    }

    // MARK: - Fixtures

    /// 기본 검색 기준점(서울 시청)에 딱 맞춰 둔다. 반경 필터에 걸리지 않아야
    /// 이 테스트가 거리 계산이 아니라 계측 동작만 검증하게 된다.
    private func makeKindergarten(kindercode: String, name: String) throws -> KindergartenRaw {
        let center = SearchViewModel.defaultCenter
        let json = """
        {
          "kindercode": "\(kindercode)", "name": "\(name)",
          "address": "서울 중구 세종대로 110", "lat": \(center.lat), "lng": \(center.lng),
          "type": "public", "phone": null, "homepage": null, "operation_hours": null,
          "sido_code": "11", "sigungu_code": "11680",
          "capacity": 40, "current_count": 32,
          "class_count_age3": 1, "class_count_age4": 1, "class_count_age5": 1,
          "capacity_age3": 12, "capacity_age4": 14, "capacity_age5": 14,
          "current_age3": 10, "current_age4": 10, "current_age5": 12,
          "class_count_mix": 0, "capacity_mix": 0, "current_mix": 0,
          "capacity_special": 0, "current_special": 0,
          "establish_date": "20160302", "has_bus": true, "bus_count": 1,
          "meal_type": "direct", "has_after_school": true, "area_per_child": 4.9,
          "has_playground": true, "building_year": 2016, "floor_info": "지상 3층",
          "classroom_area": 180, "indoor_playground_area": 36, "outdoor_playground_area": 82,
          "teacher_count": 8, "senior_teacher_count": 2, "cctv_count": 12
        }
        """
        return try JSONDecoder().decode(KindergartenRaw.self, from: Data(json.utf8))
    }

    /// 디바운스 간격을 아주 짧게 두어 테스트가 결정적으로 끝나게 한다.
    private let debounce = Duration.milliseconds(20)

    private func makeViewModel(
        kindergartens: [KindergartenRaw],
        analytics: MockAnalytics,
        provider: CurrentLocationProviding? = nil,
        remote: (any RemoteLocationSuggesting)? = nil,
        catalog: StubKindergartenRepo? = nil,
        router: AppRouter? = nil
    ) -> SearchViewModel {
        SearchViewModel(
            kindergartenRepo: catalog ?? StubKindergartenRepo(kindergartens: kindergartens),
            reviewRepo: StubReviewRepo(),
            vacancyRepo: StubVacancyRepo(),
            compareRepo: StubCompareRepo(),
            favoriteRepo: StubFavoriteRepo(),
            recentSearchRepo: StubRecentSearchRepo(),
            locationProvider: provider ?? StubLocationProvider(),
            remoteSearchService: remote ?? StubRemoteSearch(),
            analytics: analytics,
            router: router ?? AppRouter(),
            persistence: NativeAppPersistence(store: InMemoryNativeAppStore()),
            configuration: NativeAppConfiguration(kakaoAppKey: nil),
            searchDebounceDuration: remote == nil ? .milliseconds(300) : .zero,
            searchAnalyticsDebounce: debounce
        )
    }

    /// 디바운스 창이 닫히고 이벤트가 방출될 때까지 기다린다.
    private func waitForDebounce() async throws {
        try await Task.sleep(for: debounce * 6)
    }

    // MARK: - Tests

    /// Intentionally ignores cancellation like some callback-based geocoders.
    private actor ReorderedSearch: RemoteLocationSuggesting {
        nonisolated let isConfigured = true
        nonisolated let unavailableMessage = ""
        private var requests: [(String, CheckedContinuation<RemoteLocationSearchResult, Never>)] = []
        private var finished = 0
        func suggestions(for query: String, near origin: Coordinates?) async -> RemoteLocationSearchResult {
            let result = await withCheckedContinuation { requests.append((query, $0)) }
            finished += 1
            return result
        }

        func hasStarted(_ count: Int) -> Bool { requests.count == count }
        func hasFinished(_ count: Int) -> Bool { finished == count }

        func resolveLast() {
            guard let (query, continuation) = requests.popLast() else { return }
            let suggestion = SearchSuggestion(id: "\(requests.count)", kind: .address, title: query,
                subtitle: nil, coordinates: Coordinates(lat: 37.5, lng: 127))
            continuation.resume(returning: RemoteLocationSearchResult(suggestions: [suggestion]))
        }
    }

    func testHundredReversedRemoteResultsIncludeRepeatedQueriesAndNeverReplaceLatest() async throws {
        let remote = ReorderedSearch()
        let vm = makeViewModel(kindergartens: [try makeKindergarten(kindercode: "A", name: "강남유치원")],
                               analytics: MockAnalytics(), remote: remote)
        let start = vm.userLocation
        for i in 0..<100 {
            vm.updateSearchText(i.isMultiple(of: 2) ? "강동" : "강남")
            let deadline = ContinuousClock.now + .seconds(2)
            while !(await remote.hasStarted(i + 1)) {
                if ContinuousClock.now >= deadline {
                    for _ in 0...i { await remote.resolveLast() }
                    return XCTFail("Request did not start")
                }
                await Task.yield()
            }
        }
        for _ in 0..<100 { await remote.resolveLast() }
        let deadline = ContinuousClock.now + .seconds(2)
        while !(await remote.hasFinished(100)) || vm.isSearchSuggestionsLoading {
            if ContinuousClock.now >= deadline { return XCTFail("Results did not settle") }
            await Task.yield()
        }
        await Task.yield()
        XCTAssertEqual(vm.remoteSearchSuggestions.map(\.id), ["99"])
        XCTAssertEqual(vm.searchText, "강남")
        XCTAssertEqual(vm.results.map(\.kindercode), ["A"])
        XCTAssertEqual(vm.userLocation, start)
    }

    func testRecentFromSavedAndSuggestionPreserveSchoolIntentAndRestoreArea() async throws {
        let analytics = MockAnalytics()
        let router = AppRouter()
        let vm = makeViewModel(kindergartens: try [
            makeKindergarten(kindercode: "one", name: "별빛유치원"),
            makeKindergarten(kindercode: "two", name: "달빛유치원")
        ], analytics: analytics, router: router)
        await vm.bootstrapIfNeeded()
        vm.updateSearchText("달빛")
        router.activeTab = .saved
        let center = SearchViewModel.defaultCenter
        vm.restoreRecentSearch(RecentSearch(label: "별빛유치원", coordinates: center, searchType: .kindergarten))
        try await waitForDebounce()
        XCTAssertEqual(router.activeTab, .search)
        XCTAssertEqual(vm.searchText, "별빛유치원")
        XCTAssertEqual(vm.results.map(\.kindercode), ["one"])
        let event = try XCTUnwrap(analytics.events.last { $0.event == .searchExecuted })
        XCTAssertEqual(event.properties["trigger"], .string("recent"))
        XCTAssertEqual(event.properties["is_direct"], .bool(true))
        XCTAssertEqual(event.properties["query_type"], .string("keyword"))
        let school = try XCTUnwrap(vm.recentSearchSuggestions.first)
        vm.restoreRecentSearch(RecentSearch(label: "동네", coordinates: center, searchType: .address))
        XCTAssertTrue(vm.searchText.isEmpty)
        XCTAssertEqual(vm.locationLabel, "동네")
        XCTAssertEqual(vm.activeSearchType, .address)
        vm.selectSearchSuggestion(school)
        XCTAssertEqual(vm.activeSearchType, .kindergarten)
        XCTAssertEqual(vm.searchText, "별빛유치원")
        router.activeTab = .saved
        vm.restoreRecentSearch(RecentSearch(label: "달빛유치원"))
        XCTAssertEqual(router.activeTab, .search)
        XCTAssertEqual(vm.searchText, "달빛유치원")
        XCTAssertEqual(vm.userLocation, center)
        try await waitForDebounce()
        XCTAssertEqual(vm.results.map(\.kindercode), ["two"])
    }

    func testTypingHangulEmitsSingleSearchEvent() async throws {
        let analytics = MockAnalytics()
        let viewModel = makeViewModel(
            kindergartens: [try makeKindergarten(kindercode: "A001", name: "강남유치원")],
            analytics: analytics
        )
        try await waitForDebounce()
        let baseline = analytics.events.filter { $0.event == .searchExecuted }.count

        // 한글 IME가 "강남"을 만드는 실제 중간 상태들.
        for step in ["ㄱ", "가", "강", "강ㄴ", "강나", "강남"] {
            viewModel.updateSearchText(step)
        }
        try await waitForDebounce()

        let emitted = analytics.events.filter { $0.event == .searchExecuted }.count - baseline
        XCTAssertEqual(emitted, 1, "타이핑 6단계는 확정 후 1건으로 합쳐져야 한다")
    }

    func testDebouncedEventReportsFinalQueryOnly() async throws {
        let analytics = MockAnalytics()
        let viewModel = makeViewModel(
            kindergartens: [try makeKindergarten(kindercode: "A001", name: "강남유치원")],
            analytics: analytics
        )
        try await waitForDebounce()

        for step in ["ㄱ", "가", "강", "강ㄴ", "강나", "강남"] {
            viewModel.updateSearchText(step)
        }
        try await waitForDebounce()

        let last = try XCTUnwrap(analytics.events.last { $0.event == .searchExecuted })
        XCTAssertNil(last.properties["search_query"])
        XCTAssertNil(last.properties["query_length"])
        XCTAssertEqual(last.properties["query_length_bucket"], .string("2-3"))
        XCTAssertEqual(last.properties["trigger"], .string("typing"))
        XCTAssertEqual(last.properties["included_ime_composition"], .bool(true))
        XCTAssertEqual(last.properties["is_direct"], .bool(false))
    }

    func testIncompleteJamoDoesNotProduceEmptyResults() async throws {
        let analytics = MockAnalytics()
        let viewModel = makeViewModel(
            kindergartens: [try makeKindergarten(kindercode: "A001", name: "강남유치원")],
            analytics: analytics
        )
        try await waitForDebounce()

        // 자모만 입력된 상태는 "아직 키워드 없음"으로 취급되어 주변 결과가 유지된다.
        viewModel.updateSearchText("ㄱ")
        XCTAssertFalse(viewModel.results.isEmpty, "조합 중 자모 때문에 결과가 사라지면 안 된다")

        viewModel.updateSearchText("강ㄴ")
        XCTAssertFalse(viewModel.results.isEmpty, "'강ㄴ'은 '강'으로 검색되어야 한다")
    }

    func testEmptyStateIsNotReportedForIntermediateTypingStates() async throws {
        let analytics = MockAnalytics()
        let viewModel = makeViewModel(
            kindergartens: [try makeKindergarten(kindercode: "A001", name: "강남유치원")],
            analytics: analytics
        )
        try await waitForDebounce()

        for step in ["ㅅ", "서", "서초", "서초ㄷ", "서초동"] {
            viewModel.updateSearchText(step)
        }
        try await waitForDebounce()

        let emptyStates = analytics.events.filter { $0.event == .emptyStateShown }
        XCTAssertEqual(
            emptyStates.count,
            1,
            "결과 없는 검색어 하나는 1건만 보고되어야 하고, 조합 중 상태는 잡히면 안 된다"
        )
        XCTAssertNil(emptyStates.first?.properties["search_query"])
        XCTAssertEqual(emptyStates.first?.properties["query_length_bucket"], .string("2-3"))
    }

    func testSearchEventCarriesResultCountAndHasResults() async throws {
        let analytics = MockAnalytics()
        let viewModel = makeViewModel(
            kindergartens: [try makeKindergarten(kindercode: "A001", name: "강남유치원")],
            analytics: analytics
        )
        try await waitForDebounce()

        viewModel.updateSearchText("강남")
        try await waitForDebounce()

        let last = try XCTUnwrap(analytics.events.last { $0.event == .searchExecuted })
        XCTAssertEqual(last.properties["has_results"], .bool(true))
        XCTAssertEqual(last.properties["result_count"], .int(1))
        XCTAssertEqual(last.properties["query_type"], .string("keyword"))
        XCTAssertEqual(last.properties["sigungu_code"], .string("11680"))
    }

    func testExperimentsDoNotChangeUnrelatedDecisionsAndOnlyCollectExplicitCorrections() throws {
        let school = try makeKindergarten(kindercode: "A", name: "원")
        let off = MockAnalytics()
        let normal = makeViewModel(kindergartens: [school], analytics: off)
        normal.areaWasPresented()
        normal.reportAreaCorrection()
        XCTAssertTrue(normal.emphasizeArea)
        XCTAssertFalse(normal.canReportAreaCorrection)
        XCTAssertFalse(off.events.contains { [.areaCorrectionReported, .experimentViewed].contains($0.event) })

        for stage in ParentExperiment.Stage.allCases {
            for arm: ParentExperiment.Arm in [.control, .candidate] {
                let analytics = MockAnalytics(experiment: .init(stage: stage, arm: arm))
                let model = makeViewModel(kindergartens: [school], analytics: analytics)
                model.areaWasPresented()
                model.reportAreaCorrection()
                let detail = model.makeDetailSheet(for: Kindergarten(raw: school, distance: 1))
                detail.onComparisonPresented()
                model.trackScheduleResults(count: 0, flowID: "empty")
                model.trackScheduleResults(count: 1, flowID: "real")
                XCTAssertEqual(model.emphasizeArea, !(stage == .area && arm == .control))
                XCTAssertEqual(detail.emphasizeComparison, !(stage == .comparison && arm == .control))
                XCTAssertEqual(model.consultationActionTitle, stage == .consultation && arm == .candidate
                    ? "원에 물어볼 질문 고르기" : "확인할 항목 고르기")
                XCTAssertEqual(analytics.events.filter { $0.event == .experimentViewed }.count, 1)
                let corrections = analytics.events.filter { $0.event == .areaCorrectionReported }
                XCTAssertEqual(corrections.count, stage == .area ? 1 : 0)
                XCTAssertTrue(corrections.allSatisfy { $0.properties.isEmpty })
            }
        }
    }

    func testNearbyHintIsCoarseOnlyWhenTwoNearbySchoolsAgree() throws {
        let a = try makeKindergarten(kindercode: "A", name: "첫째")
        let b = try makeKindergarten(kindercode: "B", name: "둘째")
        let center = SearchViewModel.defaultCenter
        XCTAssertNil(NeighborhoodHint.nearby(center, schools: [a]))
        XCTAssertNil(NeighborhoodHint.nearby(Coordinates(lat: 35.1, lng: 129.1), schools: [a, b]))
        var json = try XCTUnwrap(JSONSerialization.jsonObject(with: JSONEncoder().encode(b)) as? [String: Any])
        json["sigungu_code"] = "11140"
        let boundary = try JSONDecoder().decode(KindergartenRaw.self, from: JSONSerialization.data(withJSONObject: json))
        XCTAssertNil(NeighborhoodHint.nearby(center, schools: [a, boundary]))
        XCTAssertEqual(NeighborhoodHint.district("경기도 수원시 영통구 도로명 2"), "수원시 영통구")
        XCTAssertEqual(NeighborhoodHint.district("세종특별자치시 세종로 101"), "세종")
        XCTAssertNil(NeighborhoodHint.district("상세 주소 1234"))
        let model = makeViewModel(kindergartens: [a, b], analytics: MockAnalytics())
        model.setLocation(center, label: "현재 위치", recordRecents: false, searchType: .currentLocation)
        XCTAssertEqual(model.displayArea, "현재 위치 · 서울 중구 인근")
        model.updateSearchText("없는 원")
        XCTAssertEqual(model.displayArea, "현재 위치 · 서울 중구 인근")
        model.setLocation(center, label: "직접 선택한 곳")
        XCTAssertEqual(model.displayArea, "직접 선택한 곳")
    }

    func testEmptyNearbySearchExpandsRadiusUntilResultsAppear() async throws {
        let analytics = MockAnalytics()
        let far = try makeKindergarten(kindercode: "FAR1", name: "먼유치원")
        // 기본 중심(서울 시청)에서 약 3km 남쪽으로 옮겨 2km 기본 반경 밖, 5km 안에 둔다.
        let encoded = try JSONEncoder().encode(far)
        var object = try JSONSerialization.jsonObject(with: encoded) as? [String: Any]
        object?["lat"] = 37.5395
        object?["lng"] = 126.9780
        object?["sigungu_code"] = "11140"
        let data = try JSONSerialization.data(withJSONObject: object as Any)
        let distant = try JSONDecoder().decode(KindergartenRaw.self, from: data)

        let viewModel = makeViewModel(kindergartens: [distant], analytics: analytics)
        try await waitForDebounce()

        XCTAssertEqual(viewModel.filters.radiusKM, 5)
        XCTAssertEqual(viewModel.results.count, 1)
        let last = try XCTUnwrap(analytics.events.last { $0.event == .searchExecuted })
        XCTAssertEqual(last.properties["radius"], .int(5))
        XCTAssertEqual(last.properties["has_results"], .bool(true))
    }

    func testAddressSelectionFindsNearbySchoolsWithoutMatchingTheDistrictName() throws {
        let viewModel = makeViewModel(
            kindergartens: [try makeKindergarten(kindercode: "A001", name: "햇살유치원")],
            analytics: MockAnalytics()
        )
        viewModel.updateSearchText("태평로")
        XCTAssertTrue(viewModel.results.isEmpty)
        XCTAssertEqual(viewModel.filters.radiusKM, 2)

        viewModel.selectSearchSuggestion(SearchSuggestion(
            id: "address:city-hall", kind: .address, title: "태평로1가",
            subtitle: "서울 중구", coordinates: SearchViewModel.defaultCenter
        ))
        viewModel.updateSearchText("")

        XCTAssertEqual(viewModel.locationLabel, "태평로1가")
        XCTAssertEqual(viewModel.resultQuery, "")
        XCTAssertEqual(viewModel.results.map(\.kindercode), ["A001"])
        XCTAssertEqual(viewModel.filters.radiusKM, 2)
    }

    func testExplicitSearchRadiusIsPreservedAfterMovingToAnEmptyArea() throws {
        let viewModel = makeViewModel(
            kindergartens: [try makeKindergarten(kindercode: "A001", name: "햇살유치원")],
            analytics: MockAnalytics()
        )
        viewModel.updateRadius(to: 1)
        viewModel.selectSearchSuggestion(SearchSuggestion(
            id: "address:far", kind: .address, title: "다른 동네",
            subtitle: "서울", coordinates: Coordinates(lat: 37.54, lng: 126.978)
        ))
        XCTAssertTrue(viewModel.results.isEmpty)
        XCTAssertEqual(viewModel.filters.radiusKM, 1)
    }

    func testDetailOpenedIsRecordedOnlyAfterSheetPresentation() async throws {
        let analytics = MockAnalytics()
        let viewModel = makeViewModel(
            kindergartens: [try makeKindergarten(kindercode: "A001", name: "강남유치원")],
            analytics: analytics
        )
        try await waitForDebounce()
        let kindergarten = try XCTUnwrap(viewModel.results.first)

        viewModel.select(kindergarten: kindergarten, source: "result", rankPosition: 1)

        XCTAssertEqual(analytics.events.filter { $0.event == .resultTapped }.count, 1)
        XCTAssertEqual(
            analytics.events.filter { $0.event == .detailOpened }.count,
            0,
            "선택만으로 상세 노출을 기록하면 안 된다"
        )

        let sheet = viewModel.makeDetailSheet(for: kindergarten)
        sheet.onDetailPresented()

        let detailEvent = try XCTUnwrap(analytics.events.last { $0.event == .detailOpened })
        XCTAssertEqual(detailEvent.properties["kindercode"], .string("A001"))
        XCTAssertEqual(detailEvent.properties["source"], .string("result"))
    }
    func testPrivateSearchAndTapBeforeDebounce() async throws {
        let analytics = MockAnalytics()
        let vm = makeViewModel(kindergartens: [try makeKindergarten(kindercode: "A001", name: "강남유치원")], analytics: analytics)
        for number in 1...30 {
            vm.updateSearchText("예시보호자 집 123동 \(number)호 010-1234-5678")
            vm.submitSearch()
        }
        XCTAssertEqual(analytics.events.filter { $0.properties["trigger"] == .string("submit") && $0.event == .searchExecuted }.count, 30)
        for event in analytics.events {
            XCTAssertNil(event.properties["search_query"])
            XCTAssertNil(event.properties["query_length"])
            for value in event.properties.values {
                if case .string(let text) = value {
                    XCTAssertFalse(text.contains("예시보호자") || text.contains("010-1234"))
                }
            }
        }
        vm.updateSearchText("강남")
        let school = try XCTUnwrap(vm.results.first)
        vm.select(kindergarten: school)
        vm.makeDetailSheet(for: school).onDetailPresented()
        try await waitForDebounce()
        let last = analytics.events.suffix(3)
        XCTAssertEqual(last.map(\.event), [.searchExecuted, .resultTapped, .detailOpened])
        let id = try XCTUnwrap(last.first?.properties["search_id"])
        XCTAssertTrue(last.allSatisfy { $0.properties["search_id"] == id })
        vm.toggleBusFilter()
        XCTAssertEqual(analytics.events.last { $0.event == .searchExecuted }?.properties["filter_count"], .int(1))
    }

    func testSchoolLinkResolvesOnceAfterLoadWithoutSyntheticTapOrAmbiguousName() async throws {
        let analytics = MockAnalytics()
        let repo = StubKindergartenRepo(kindergartens: [])
        let router = AppRouter()
        let model = makeViewModel(kindergartens: [], analytics: analytics, catalog: repo, router: router)
        router.openConsultations(from: .saved)
        XCTAssertTrue(model.applyDeepLink(try XCTUnwrap(URL(string: "https://where-kindergarden.vercel.app/kindergarten/B/"))))
        XCTAssertFalse(router.showsConsultations)
        XCTAssertNil(model.selectedKindergarten)
        repo.kindergartens = try ["A", "B"].map { try makeKindergarten(kindercode: $0, name: "푸른유치원") }
        await model.loadCatalog()
        let school = try XCTUnwrap(model.selectedKindergarten)
        XCTAssertEqual(school.kindercode, "B")
        model.makeDetailSheet(for: school).onDetailPresented()
        XCTAssertEqual(analytics.events.last?.properties["source"], .string("school_universal"))
        XCTAssertFalse(analytics.events.contains { $0.event == .resultTapped })
        model.dismissDetail()
        await model.loadCatalog()
        XCTAssertNil(model.selectedKindergarten)
        XCTAssertTrue(model.applyDeepLink(try XCTUnwrap(URL(string: "wherekindergarten://school?id=A"))))
        let other = try XCTUnwrap(model.selectedKindergarten)
        XCTAssertEqual(other.kindercode, "A")
        model.makeDetailSheet(for: other).onDetailPresented()
        XCTAssertEqual(analytics.events.last?.properties["source"], .string("school_web_button"))
        XCTAssertTrue(model.applyDeepLink(try XCTUnwrap(URL(string: "wherekindergarten://school?id=missing"))))
        XCTAssertNil(model.selectedKindergarten)
        XCTAssertEqual(router.toast?.isWarning, true)
    }

    func testManualSearchSupersedesUnresolvedSchoolURL() async throws {
        let repo = StubKindergartenRepo(kindergartens: [])
        let vm = makeViewModel(kindergartens: [], analytics: MockAnalytics(), catalog: repo)
        XCTAssertTrue(vm.applyDeepLink(try XCTUnwrap(URL(string: "wherekindergarten://school?id=A"))))
        vm.updateSearchText("한빛")
        repo.kindergartens = [try makeKindergarten(kindercode: "A", name: "푸른유치원")]
        await vm.loadCatalog()
        XCTAssertNil(vm.selectedKindergarten)
        XCTAssertEqual(vm.searchText, "한빛")
    }

    func testSubmitDoesNotMoveCenterOrSelectFirstSuggestion() throws {
        let analytics = MockAnalytics()
        let vm = makeViewModel(kindergartens: [try makeKindergarten(kindercode: "A001", name: "강남유치원")], analytics: analytics)
        let origin = vm.userLocation
        vm.updateSearchText("강남")
        vm.submitSearch()
        XCTAssertEqual(vm.userLocation, origin)
        XCTAssertEqual(analytics.events.last?.properties["is_direct"], .bool(true))
        vm.resultsPresented()
        vm.resultsPresented()
        XCTAssertEqual(analytics.events.filter { $0.event == .firstResultsPresented }.count, 1)
    }

    private final class DelayedGPS: CurrentLocationProviding, @unchecked Sendable {
        let permission: LocationPermissionState
        init(_ permission: LocationPermissionState = .granted) { self.permission = permission }
        func permissionState() -> LocationPermissionState { permission }
        func requestCurrentLocation() async throws -> Coordinates {
            guard permission == .granted else { throw LocationServiceError.authorizationDenied }
            try await Task.sleep(for: .milliseconds(50))
            return Coordinates(lat: 35.123, lng: 129.123)
        }
    }

    func testLateGPSDoesNotOverrideManualSelectionOrRevealCoordinates() async throws {
        let analytics = MockAnalytics()
        let vm = makeViewModel(kindergartens: [], analytics: analytics, provider: DelayedGPS())
        let request = Task { await vm.centerOnCurrentLocation() }
        while !vm.isLocatingCurrentPosition { await Task.yield() }
        let manual = Coordinates(lat: 37.1, lng: 127.1)
        vm.setLocation(manual, label: "내가 고른 동네", searchType: .address)
        await request.value
        XCTAssertEqual(vm.userLocation, manual)
        XCTAssertEqual(vm.locationLabel, "내가 고른 동네")
        XCTAssertEqual(vm.recentSearches.count, 1)
        XCTAssertNil(vm.locationError)
        for denied in [LocationPermissionState.denied, .restricted, .servicesDisabled] {
            let limited = makeViewModel(kindergartens: [], analytics: analytics, provider: DelayedGPS(denied))
            limited.setLocation(manual, label: "직접 선택", searchType: .address)
            await limited.centerOnCurrentLocation()
            XCTAssertEqual(limited.userLocation, manual)
            XCTAssertEqual(limited.recentSearches.first?.label, "직접 선택")
        }
    }

    func testMapPanRequiresExplicitSearchKeepsQueryAndDoesNotPersistPin() throws {
        let analytics = MockAnalytics()
        let vm = makeViewModel(kindergartens: [try makeKindergarten(kindercode: "A", name: "햇살유치원")], analytics: analytics)
        vm.highlightMarker(id: "A")
        XCTAssertEqual(vm.highlightedMarkerID, "A")
        vm.updateSearchText("햇살")
        let moved = Coordinates(lat: 36.997, lng: 126.9)
        vm.mapDidMove(to: moved)
        XCTAssertEqual(vm.userLocation, SearchViewModel.defaultCenter)
        XCTAssertEqual(vm.pendingMapCenter, moved)
        XCTAssertNil(vm.highlightedMarkerID)
        vm.searchThisArea()
        XCTAssertEqual(vm.userLocation, moved)
        XCTAssertEqual(vm.resultQuery, "햇살")
        XCTAssertNil(vm.pendingMapCenter)
        XCTAssertTrue(vm.recentSearches.isEmpty)
        let event = try XCTUnwrap(analytics.events.last { $0.event == .searchExecuted })
        XCTAssertEqual(event.properties["trigger"], .string("map_area"))
        XCTAssertFalse(String(describing: event).contains("36.997"))
    }

    func testOutOfRadiusCandidatesRequireExplicitSelectionTwentyTimes() throws {
        let raw = try makeKindergarten(kindercode: "A", name: "푸른유치원")
        let vm = makeViewModel(kindergartens: [raw], analytics: MockAnalytics())
        for i in 0..<20 {
            let center = Coordinates(lat: 35.0 + Double(i) * 0.1, lng: 128.0)
            vm.setLocation(center, label: "다른 지역", recordRecents: false)
            vm.updateSearchText("푸른 유")
            vm.submitSearch()
            XCTAssertEqual(vm.userLocation, center)
            XCTAssertTrue(vm.results.isEmpty)
            let selected = try XCTUnwrap(vm.outsideMatches.first)
            XCTAssertTrue(selected.outsideRadius)
            XCTAssertEqual(selected.subtitle, raw.address)
            vm.selectSearchSuggestion(selected)
            XCTAssertEqual(vm.userLocation, SearchViewModel.defaultCenter)
            XCTAssertEqual(vm.results.first?.kindercode, "A")
        }
    }

    func testRelaxOneFilterUndoAndAreaChangeRetainKeyword() throws {
        let vm = makeViewModel(kindergartens: [try makeKindergarten(kindercode: "A", name: "푸른유치원")],
                               analytics: MockAnalytics())
        vm.updateSearchText("푸른")
        let original = SearchFilters(radiusKM: 3, hasBus: true, hasLargeSpace: true)
        vm.filters = original
        let removeSpace = try XCTUnwrap(vm.filterRelaxations.first { $0.id == "space" })
        XCTAssertEqual(removeSpace.count, 1)
        vm.relaxFilter(removeSpace)
        XCTAssertEqual(vm.results.count, 1)
        XCTAssertEqual(vm.filters.hasBus, true)
        vm.undoFilterChange()
        XCTAssertEqual(vm.filters, original)
        XCTAssertTrue(vm.results.isEmpty)
        vm.changeAreaKeepingQuery(SearchSuggestion(id: "B", kind: .address, title: "다른 동네", subtitle: nil,
                                                  coordinates: Coordinates(lat: 35, lng: 128)))
        XCTAssertEqual(vm.searchText, "푸른")
        XCTAssertEqual(vm.resultQuery, "푸른")
        XCTAssertEqual(vm.filters, original)
    }

    func testScheduleEntryFromDetailWaitsForDismissalAndPreviewIsNotSubmission() throws {
        let tracking = MockAnalytics()
        let model = makeViewModel(kindergartens: [try makeKindergarten(kindercode: "A", name: "푸른유치원")],
                                  analytics: tracking)
        let school = try XCTUnwrap(model.results.first)
        let detail = model.makeDetailSheet(for: school)
        let original = model.userLocation
        detail.onScheduleEntry()
        detail.onFindBySchedule()
        XCTAssertFalse(model.showsSchedulePlanner)
        model.detailDidDismiss()
        XCTAssertTrue(model.showsSchedulePlanner)
        XCTAssertEqual(model.scheduleAnchor?.kindercode, school.kindercode)
        let hours = try XCTUnwrap(SchoolHours(start: 510, end: 1110))
        model.trackSchedulePlanner(flowID: "flow")
        _ = model.previewScheduleChanges(near: original, radius: 2, hours: hours)
        XCTAssertFalse(tracking.events.contains { $0.event == .scheduleSearchSubmitted })
        let results = model.nearbySchedules(center: original, radius: 2, hours: hours, flowID: "flow", action: .adjust)
        model.trackScheduleResults(count: results.count, flowID: "flow")
        XCTAssertEqual(model.userLocation, original)
        XCTAssertEqual(tracking.events.filter { $0.properties["flow_id"] == .string("flow") }.map(\.event),
                       [.schedulePlannerViewed, .scheduleSearchSubmitted, .scheduleResultsViewed])
        let search = try XCTUnwrap(tracking.events.first { $0.event == .scheduleSearchSubmitted })
        XCTAssertEqual(search.properties["source"], .string("detail"))
        XCTAssertEqual(search.properties["trigger"], .string("adjust"))
        XCTAssertEqual(Set(search.properties.keys), ["source", "trigger", "flow_id"])
    }
}
