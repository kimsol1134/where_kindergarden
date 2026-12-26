import XCTest
@testable import Domain
@testable import Features
@testable import Models
@testable import Services

@MainActor
final class CompareAnalyticsSemanticsTests: XCTestCase {
    private func makeViewModel(
        selection: CompareSelection,
        analytics: MockAnalytics,
        sharedRouter: AppRouter? = nil
    ) async -> CompareViewModel {
        let kindergartenRepository = KindergartenRepository(
            loader: { try JSONEncoder().encode(NativePreviewFixtures.kindergartens) }
        )
        await kindergartenRepository.load()

        let persistence = NativeAppPersistence(store: InMemoryNativeAppStore())
        let compareRepository = CompareRepository(persistence: persistence)
        compareRepository.replace(with: selection)
        let reviewRepository = ReviewRepository(
            localLoader: {
                Data("""
                {"version":"2026-08-06","totalCount":0,"kindergartenCount":0,"reviews":{}}
                """.utf8)
            }
        )

        return CompareViewModel(
            compareRepo: compareRepository,
            kindergartenRepo: kindergartenRepository,
            reviewRepo: reviewRepository,
            vacancyRepo: VacancyRepository.empty,
            analytics: analytics,
            router: sharedRouter ?? AppRouter(),
            configuration: NativeAppConfiguration(kakaoAppKey: nil)
        )
    }

    func testCompareViewedRequiresAtLeastTwoCandidates() async {
        let analytics = MockAnalytics()
        let oneCandidate = await makeViewModel(
            selection: CompareSelection(ids: ["A001"]),
            analytics: analytics
        )

        oneCandidate.trackCompareViewed()
        XCTAssertTrue(analytics.events.filter { $0.event == .compareViewed }.isEmpty)

        let twoCandidates = await makeViewModel(
            selection: CompareSelection(ids: ["A001", "A002"]),
            analytics: analytics
        )
        twoCandidates.trackCompareViewed()

        let viewed = analytics.events.filter { $0.event == .compareViewed }
        XCTAssertEqual(viewed.count, 1)
        XCTAssertEqual(viewed.first?.properties["compare_count"], .int(2))
    }

    func testShareInitiationIsSeparatedFromCompletion() async throws {
        let analytics = MockAnalytics()
        let viewModel = await makeViewModel(
            selection: CompareSelection(ids: ["A001", "A002"]),
            analytics: analytics
        )

        let request = try XCTUnwrap(viewModel.beginShare(.system))
        XCTAssertEqual(analytics.events.filter { $0.event == .compareShareInitiated }.count, 1)
        XCTAssertTrue(analytics.events.filter { $0.event == .compareShared }.isEmpty)

        viewModel.finishShare(request, .cancelled)
        XCTAssertEqual(analytics.events.filter { $0.event == .compareShareResult }.count, 1)
        XCTAssertTrue(analytics.events.filter { $0.event == .compareShared }.isEmpty)

        XCTAssertFalse(viewModel.finishShare(request, .completed))
        let next = try XCTUnwrap(viewModel.beginShare(.system))
        viewModel.finishShare(next, .completed)
        XCTAssertEqual(analytics.events.filter { $0.event == .compareShareResult }.count, 2)
        XCTAssertEqual(analytics.events.filter { $0.event == .compareShared }.count, 1)
    }

    func testShareFailureKeepsReasonAndDoesNotCountAsShared() async throws {
        let analytics = MockAnalytics()
        let viewModel = await makeViewModel(
            selection: CompareSelection(ids: ["A001", "A002"]),
            analytics: analytics
        )

        let request = try XCTUnwrap(viewModel.beginShare(.kakao))
        viewModel.finishShare(request, .failed)

        let results = analytics.events.filter { $0.event == .compareShareResult }
        XCTAssertEqual(results.count, 1)
        XCTAssertEqual(results.first?.properties["failure_reason"], .string("kakao_open_failed"))
        XCTAssertTrue(analytics.events.filter { $0.event == .compareShared }.isEmpty)
    }
    func testThirtyAttemptsAndInterruptedRecoveryArePairedExactlyOnce() {
        let analytics = MockAnalytics()
        let persistence = InMemoryNativeAppStore()
        let tracker = ShareTracker(analytics: analytics, store: persistence)
        for index in 0..<30 {
            let outcomes: [ShareTracker.Outcome] = [.completed, .cancelled, .failed, .handoffSucceeded, .copied]
            let result = outcomes[index % outcomes.count]
            let method: ShareTracker.Method = result == .copied ? .copy : result == .handoffSucceeded ? .kakao : .system
            let request = tracker.begin(method, count: 2)
            XCTAssertTrue(tracker.finish(request, result))
            XCTAssertFalse(tracker.finish(request, result))
        }
        _ = tracker.begin(.system, count: 3)
        _ = ShareTracker(analytics: analytics, store: persistence)
        let initiated = analytics.events.filter { $0.event == .compareShareInitiated }
        let results = analytics.events.filter { $0.event == .compareShareResult }
        XCTAssertEqual(initiated.count, 31)
        XCTAssertEqual(results.map { $0.properties["share_id"] }, initiated.map { $0.properties["share_id"] })
        XCTAssertEqual(results.last?.properties["result"], .string("unconfirmed"))
        XCTAssertEqual(analytics.events.filter { $0.event == .compareShared }.count, 12)
    }

    func testSuggestionsRankSimilarClosingTimeAndOnlyAddOnDemand() async throws {
        let analytics = MockAnalytics()
        let vm = await makeViewModel(selection: CompareSelection(ids: ["A001"]), analytics: analytics)
        let options = vm.alternatives
        XCTAssertEqual(options.map(\.id), ["A003", "A002"])
        let candidate = try XCTUnwrap(options.first)
        XCTAssertEqual(candidate.closingDifference, 0)
        XCTAssertTrue(candidate.reason.contains("종료 시각 같음"))
        XCTAssertEqual(vm.comparedKindergartens.count, 1)
        XCTAssertFalse(analytics.events.contains { $0.event == .comparisonAdded })
        vm.addAlternative(candidate)
        vm.addAlternative(candidate)
        XCTAssertEqual(vm.comparedKindergartens.map(\.kindercode), ["A001", "A003"])
        XCTAssertTrue(vm.alternatives.isEmpty)
        let added = analytics.events.filter { $0.event == .comparisonAdded }
        XCTAssertEqual(added.count, 1)
        XCTAssertEqual(added.first?.properties["source"], .string("recommended"))
    }

    func testSwapConfirmationUndoPersistenceAndConflictingChanges() async throws {
        let catalog = KindergartenRepository(loader: { try JSONEncoder().encode(NativePreviewFixtures.kindergartens) })
        await catalog.load()
        let persistence = NativeAppPersistence(store: InMemoryNativeAppStore())
        let repository = CompareRepository(persistence: persistence)
        let original = CompareSelection(ids: ["A001", "retired", "A002"])
        repository.replace(with: original)
        let router = AppRouter()
        let analytics = MockAnalytics()
        let flow = ComparisonActions(compare: repository, catalog: catalog, analytics: analytics, router: router)
        let candidate = Kindergarten(raw: try XCTUnwrap(catalog.lookup["A003"]), distance: 2)
        router.noteDetail(candidate.kindercode)
        flow.toggle(candidate, source: "detail")
        let request = try XCTUnwrap(flow.request)
        XCTAssertEqual(repository.selection, original)
        XCTAssertEqual(request.slots[1].id, "retired")
        XCTAssertTrue(analytics.events.isEmpty)
        flow.request = nil
        XCTAssertEqual(repository.selection, original)
        flow.toggle(candidate, source: "saved")
        let next = try XCTUnwrap(flow.request)
        flow.replace(next.slots[1], in: next)
        XCTAssertEqual(repository.selection.ids, ["A001", "A003", "A002"])
        XCTAssertEqual(persistence.restore().compareSelection, repository.selection)
        XCTAssertTrue(flow.canUndo)
        let added = try XCTUnwrap(analytics.events.last { $0.event == .comparisonAdded })
        XCTAssertEqual(added.properties["detail_seen_in_run"], .bool(true))
        XCTAssertEqual(added.properties["is_replacement"], .bool(true))
        flow.undo()
        XCTAssertFalse(flow.canUndo)
        XCTAssertEqual(persistence.restore().compareSelection, original)
        flow.toggle(candidate, source: "saved")
        let stale = try XCTUnwrap(flow.request)
        repository.remove(at: 0)
        flow.replace(stale.slots[1], in: stale)
        XCTAssertEqual(repository.selection.ids, ["retired", "A002"])
        repository.replace(with: original)
        flow.toggle(candidate, source: "saved")
        let last = try XCTUnwrap(flow.request)
        flow.replace(last.slots[1], in: last)
        repository.remove(at: 0)
        flow.undo()
        XCTAssertEqual(repository.selection.ids, ["A003", "A002"])
    }

    func testUnresolvedSelectionRequiresDeliberateRemoval() async {
        let vm = await makeViewModel(selection: CompareSelection(ids: ["A001", "retired", "A002"]),
                                     analytics: MockAnalytics())
        XCTAssertEqual(vm.unresolvableIDs, ["retired"])
        XCTAssertNil(vm.shareURL())
        vm.removeMissing("A001")
        XCTAssertEqual(vm.comparedKindergartens.count, 2)
        vm.removeMissing("retired")
        XCTAssertTrue(vm.unresolvableIDs.isEmpty)
        XCTAssertNotNil(vm.shareURL())
    }

    func testRestoredSelectionDeduplicatesBeforeCapping() throws {
        let data = Data(#"{"ids":["","A","A","B","C","D"]}"#.utf8)
        let decoded = try JSONDecoder().decode(CompareSelection.self, from: data)
        XCTAssertEqual(decoded.ids, ["A", "B", "C"])
    }

    func testSharedComparisonIsReadOnlyUntilImportedAndNeverSendsExtraFields() async throws {
        let router = AppRouter()
        let analytics = MockAnalytics()
        let vm = await makeViewModel(selection: CompareSelection(ids: ["A001"]),
                                     analytics: analytics, sharedRouter: router)
        let parser = DeepLinkParser()
        let orders = [["A003", "A002"], ["A001", "A002", "A003"], ["A002", "A001"], ["A002", "A003", "A001"]]
        for i in 0..<20 {
            let ids = orders[i % orders.count]
            let prefix = i.isMultiple(of: 2) ? "https://where-kindergarden.vercel.app/" : "wherekindergarten://"
            let url = try XCTUnwrap(URL(string: prefix + "compare?ids=" + ids.joined(separator: i % 3 == 0 ? "%2C" : ",") + "&memo=secret"))
            guard case let .compare(incoming) = parser.destination(for: url) else { return XCTFail("Bad comparison") }
            router.sharedComparison = CompareSelection(ids: incoming)
            XCTAssertEqual(vm.comparedKindergartens.map(\.kindercode), ids)
            XCTAssertTrue(vm.canImportShared)
            vm.remove(at: 0)
            let link = try XCTUnwrap(vm.shareURL())
            XCTAssertEqual(link.query, "ids=" + ids.joined(separator: ","))
            vm.closeShared()
            XCTAssertEqual(vm.comparedKindergartens.map(\.kindercode), ["A001"])
        }
        router.sharedComparison = CompareSelection(ids: ["A001", "missing"])
        XCTAssertFalse(vm.canImportShared)
        vm.importShared()
        XCTAssertTrue(vm.isShared)
        router.sharedComparison = CompareSelection(ids: orders[0])
        vm.importShared()
        XCTAssertFalse(vm.isShared)
        XCTAssertEqual(vm.comparedKindergartens.map(\.kindercode), orders[0])
    }
}
