import XCTest
@testable import Domain
@testable import Features
@testable import Models
@testable import Services

@MainActor
final class CompareAnalyticsSemanticsTests: XCTestCase {
    private func makeViewModel(
        selection: CompareSelection,
        analytics: MockAnalytics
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
            router: AppRouter(),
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
}
