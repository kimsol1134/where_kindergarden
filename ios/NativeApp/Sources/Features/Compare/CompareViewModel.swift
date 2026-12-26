import Domain
import Foundation
import Models
import Observation
import Services

@Observable
@MainActor
public final class CompareViewModel {
    public enum ShareResult: String, Sendable, Equatable {
        case completed
        case cancelled
        case failed
        case handoffSucceeded = "handoff_succeeded"
    }

    private let compareRepo: any CompareStoring
    private let kindergartenRepo: any KindergartenProviding
    private let reviewRepo: any ReviewProviding
    private let vacancyRepo: any VacancyProviding
    private let compareUseCase: CompareUseCase
    private let analytics: AnalyticsTracking?
    private let router: AppRouter
    private let configuration: NativeAppConfiguration
    private let reviewPrompt: ReviewPromptCoordinator?

    public init(
        compareRepo: any CompareStoring,
        kindergartenRepo: any KindergartenProviding,
        reviewRepo: any ReviewProviding,
        vacancyRepo: any VacancyProviding,
        compareUseCase: CompareUseCase = CompareUseCase(),
        analytics: AnalyticsTracking? = nil,
        router: AppRouter,
        configuration: NativeAppConfiguration,
        reviewPrompt: ReviewPromptCoordinator? = nil
    ) {
        self.compareRepo = compareRepo
        self.kindergartenRepo = kindergartenRepo
        self.reviewRepo = reviewRepo
        self.vacancyRepo = vacancyRepo
        self.compareUseCase = compareUseCase
        self.analytics = analytics
        self.router = router
        self.configuration = configuration
        self.reviewPrompt = reviewPrompt
    }

    // MARK: - Computed Properties

    public var comparedKindergartens: [Kindergarten] {
        let lookup = Dictionary(
            uniqueKeysWithValues: kindergartenRepo.kindergartens.map { ($0.kindercode, $0) }
        )
        return compareRepo.selection.ids.compactMap { id in
            lookup[id].map { Kindergarten(raw: $0, distance: -1) }
        }
    }

    var hasStoredSelection: Bool { !compareRepo.selection.ids.isEmpty }
    var isCatalogLoading: Bool { kindergartenRepo.isLoading }
    var catalogFailed: Bool { kindergartenRepo.error != nil }
    var hasKakaoKey: Bool { configuration.kakaoAppKey != nil }

    func reloadCatalog() async { await kindergartenRepo.load() }

    public var scores: [Int] {
        compareUseCase.calculateScores(for: comparedKindergartens)
    }

    public var winnerSummary: String? {
        compareUseCase.winnerSummary(items: comparedKindergartens, scores: scores)
    }

    public func navigateToSearch() { router.activeTab = .search }

    // MARK: - Actions

    public func removeKindergarten(_ kindergarten: Kindergarten) {
        guard let index = compareRepo.selection.ids.firstIndex(of: kindergarten.kindercode) else { return }
        remove(at: index)
    }

    public func remove(at index: Int) {
        let ids = compareRepo.selection.ids
        guard ids.indices.contains(index) else { return }
        let id = ids[index]
        compareRepo.remove(at: index)
        analytics?.track(event: .comparisonRemoved, properties: [
            "kindergarten_id": .string(id),
            "kindercode": .string(id),
            "source": .string("compare"),
            "compare_count": .int(compareRepo.selection.ids.count),
        ])
    }

    public func shareURL() -> URL? {
        compareUseCase.shareURL(ids: compareRepo.selection.ids, baseURL: configuration.compareShareBaseURL)
    }

    public func trackCompareViewed() {
        let count = comparedKindergartens.count
        guard count >= 2 else { return }
        analytics?.track(event: .compareViewed, properties: [
            "compare_count": .int(count),
        ])
    }

    public func shareKakao(names: [String]) -> URL? {
        _ = names
        guard let url = shareURL() else { return nil }
        trackShareInitiated(method: "kakao")
        return url
    }

    public func shareSystem() -> URL? {
        guard let url = shareURL() else { return nil }
        trackSystemShareInitiated()
        return url
    }

    public func trackSystemShareInitiated() {
        trackShareInitiated(method: "system")
    }

    public func trackShareResult(
        method: String,
        result: ShareResult,
        failureReason: String? = nil
    ) {
        var properties: AnalyticsProperties = [
            "method": .string(method),
            "compare_count": .int(comparedKindergartens.count),
            "result": .string(result.rawValue),
            "measurement_version": .string("completion_v2_2026-08-06"),
        ]
        if let failureReason {
            properties["failure_reason"] = .string(failureReason)
        }
        analytics?.track(event: .compareShareResult, properties: properties)

        // 기존 대시보드와의 연결을 유지하되, 성공으로 판단할 수 있는 결과에만 기록한다.
        if result == .completed || result == .handoffSucceeded {
            analytics?.track(event: .compareShared, properties: properties)
            // 공유가 끝난 뒤에만 리뷰를 물어 비교표 공유를 가로막지 않는다.
            reviewPrompt?.requestReviewIfEligible(
                trigger: .compareShared,
                count: comparedKindergartens.count
            )
        }
    }

    private func trackShareInitiated(method: String) {
        analytics?.track(event: .compareShareInitiated, properties: [
            "method": .string(method),
            "compare_count": .int(comparedKindergartens.count),
            "measurement_version": .string("completion_v2_2026-08-06"),
        ])
    }

    public func reviews(for kindercode: String) -> [ReviewLink] {
        reviewRepo.reviews(for: kindercode)
    }

    func vacancyLabel(for id: String) -> String {
        vacancyRepo.publicationLabel(for: id)
    }

    func reviewLabel(for id: String) -> String {
        guard reviewRepo.reviewsData != nil else { return reviewRepo.isLoading ? "확인 중" : "확인 필요" }
        return "\(reviewRepo.reviews(for: id).count)건"
    }

    public func vacancyCount(for kindercode: String) -> Int {
        vacancyRepo.vacancyCount(for: kindercode)
    }
}
