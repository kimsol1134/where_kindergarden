import Domain
import Foundation
import Models
import Observation
import Services

@Observable
@MainActor
public final class CompareViewModel {
    private let shares: ShareTracker
    struct ShareRequest: Identifiable {
        let url: URL
        let attempt: ShareTracker.Attempt
        var id: UUID { attempt.id }
    }

    let comparisonActions: ComparisonActions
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
        reviewPrompt: ReviewPromptCoordinator? = nil,
        shareTracker: ShareTracker? = nil
    ) {
        self.compareRepo = compareRepo
        self.comparisonActions = ComparisonActions(compare: compareRepo, catalog: kindergartenRepo,
                                                   analytics: analytics, router: router)
        self.kindergartenRepo = kindergartenRepo
        self.reviewRepo = reviewRepo
        self.vacancyRepo = vacancyRepo
        self.compareUseCase = compareUseCase
        self.analytics = analytics
        self.router = router
        self.configuration = configuration
        self.reviewPrompt = reviewPrompt
        self.shares = shareTracker ?? ShareTracker(analytics: analytics)
    }

    // MARK: - Computed Properties

    public var comparedKindergartens: [Kindergarten] {
        let lookup = kindergartenRepo.lookup
        return compareRepo.selection.ids.compactMap { id in
            lookup[id].map { Kindergarten(raw: $0, distance: -1) }
        }
    }

    var isCompareTabActive: Bool { router.activeTab == .compare }
    var hasStoredSelection: Bool { !compareRepo.selection.ids.isEmpty }
    var isCatalogLoading: Bool { kindergartenRepo.isLoading }
    var catalogFailed: Bool { kindergartenRepo.error != nil }
    var hasKakaoKey: Bool { configuration.kakaoAppKey != nil }

    func reloadCatalog() async { await kindergartenRepo.load() }

    var unresolvableIDs: [String] {
        guard !kindergartenRepo.kindergartens.isEmpty else { return [] }
        let lookup = kindergartenRepo.lookup
        return compareRepo.selection.ids.filter { lookup[$0] == nil }
    }

    var alternatives: [ComparisonCandidate] {
        guard compareRepo.selection.ids.count == 1, let first = comparedKindergartens.first else { return [] }
        return compareUseCase.alternatives(to: first, catalog: kindergartenRepo.kindergartens)
    }

    func addAlternative(_ candidate: ComparisonCandidate) {
        guard compareRepo.selection.ids.count == 1, !compareRepo.contains(candidate.id),
              kindergartenRepo.lookup[candidate.id] != nil else { return }
        comparisonActions.toggle(candidate.school, source: "recommended")
    }

    func removeMissing(_ code: String) {
        guard unresolvableIDs.contains(code), let index = compareRepo.selection.ids.firstIndex(of: code) else { return }
        remove(at: index)
    }

    public var scores: [Int] {
        compareUseCase.calculateScores(for: comparedKindergartens)
    }

    public var winnerSummary: String? {
        compareUseCase.winnerSummary(items: comparedKindergartens, scores: scores)
    }

    func openQuestions() { router.openConsultations(from: .compare) }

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
        let ids = comparedKindergartens.map(\.kindercode)
        guard ids.count >= 2, ids.count == compareRepo.selection.ids.count else { return nil }
        return compareUseCase.shareURL(ids: ids, baseURL: configuration.compareShareBaseURL)
    }

    public func trackCompareViewed() {
        let count = comparedKindergartens.count
        guard count >= 2 else { return }
        analytics?.track(event: .compareViewed, properties: [
            "compare_count": .int(count),
        ])
    }

    func beginShare(_ method: ShareTracker.Method) -> ShareRequest? {
        guard let url = shareURL() else { return nil }
        return ShareRequest(url: url, attempt: shares.begin(method, count: compareRepo.selection.ids.count))
    }

    @discardableResult
    func finishShare(_ request: ShareRequest, _ outcome: ShareTracker.Outcome) -> Bool {
        guard shares.finish(request.attempt, outcome) else { return false }
        if outcome == .completed || outcome == .handoffSucceeded {
            reviewPrompt?.requestReviewIfEligible(trigger: .compareShared, count: request.attempt.count)
        }
        return true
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
