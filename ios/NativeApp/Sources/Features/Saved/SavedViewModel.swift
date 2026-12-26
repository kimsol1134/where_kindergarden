import Domain
import Foundation
import Models
import Observation
import Services
import SwiftUI

@Observable
@MainActor
public final class SavedViewModel {
    private let favoriteRepo: any FavoriteStoring
    private let recentSearchRepo: any RecentSearchStoring
    private let kindergartenRepo: any KindergartenProviding
    let comparisonActions: ComparisonActions
    private let compareRepo: any CompareStoring
    private let reviewRepo: any ReviewProviding
    private let vacancyRepo: (any VacancyProviding)?
    private let analytics: AnalyticsTracking?
    private let router: AppRouter

    // Undo state (local to this ViewModel)
    public var favoriteUndoItems: [IndexedFavoriteItem]?
    public var recentSearchUndoItems: [IndexedRecentSearch]?

    public init(
        favoriteRepo: any FavoriteStoring,
        recentSearchRepo: any RecentSearchStoring,
        kindergartenRepo: any KindergartenProviding,
        compareRepo: any CompareStoring,
        reviewRepo: any ReviewProviding,
        vacancyRepo: (any VacancyProviding)? = nil,
        analytics: AnalyticsTracking? = nil,
        router: AppRouter
    ) {
        self.favoriteRepo = favoriteRepo
        self.recentSearchRepo = recentSearchRepo
        self.kindergartenRepo = kindergartenRepo
        self.compareRepo = compareRepo
        self.comparisonActions = ComparisonActions(compare: compareRepo, catalog: kindergartenRepo,
                                                   analytics: analytics, router: router)
        self.reviewRepo = reviewRepo
        self.vacancyRepo = vacancyRepo
        self.analytics = analytics
        self.router = router
    }

    // MARK: - Exposed Repo/Router State

    var consultationEntry: ConsultationStore.Entry { router.consultationEntry }
    func openConsultations() { router.openConsultations(from: .saved) }

    var showsConsultations: Bool {
        get { router.showsConsultations }
        set { router.showsConsultations = newValue }
    }

    public var favorites: [FavoriteItem] { favoriteRepo.favorites }
    public var recentSearches: [RecentSearch] { recentSearchRepo.recentSearches }
    public var toast: CompareToast? { router.toast }

    public func dismissToast() { router.dismissToast() }
    func startScheduleSearch() {
        router.openSchedule(from: .saved)
    }

    func detailDidDismiss() { router.finishDetail() }

    func phone(for schoolID: String) -> String? {
        guard phoneURL(for: schoolID) != nil else { return nil }
        return kindergartenRepo.lookup[schoolID]?.phone
    }

    func phoneURL(for schoolID: String) -> URL? {
        SchoolContact.phone(kindergartenRepo.lookup[schoolID]?.phone)
    }

    func registryURL(for schoolID: String) -> URL? {
        guard let school = kindergartenRepo.lookup[schoolID] else { return nil }
        return SchoolContact.registry(name: school.name, province: school.sidoCode, district: school.sigunguCode)
    }

    public func navigateToSearch() { router.activeTab = .search }

    public func isCompared(_ kindergarten: Kindergarten) -> Bool {
        compareRepo.contains(kindergarten.kindercode)
    }

    public func reviews(for kindercode: String) -> [ReviewLink] {
        reviewRepo.reviews(for: kindercode)
    }

    // MARK: - Detail Sheet

    func makeDetailSheet(for kindergarten: Kindergarten) -> KindergartenDetailSheet {
        KindergartenDetailSheet(
            kindergarten: kindergarten,
            reviews: reviewRepo.reviews(for: kindergarten.kindercode),
            isReviewsLoading: reviewRepo.isLoading,
            reviewError: reviewRepo.error,
            reviewsVersion: reviewRepo.reviewsData?.version,
            catalogCheckedAt: kindergartenRepo.manifest?.catalog?.checkedAt,
            catalogIsStale: kindergartenRepo.manifest?.catalog?.needsUpdate() != false,
            vacancyIsExpired: vacancyRepo?.isExpired ?? false,
            vacancySummary: vacancyRepo?.vacancy(for: kindergarten.kindercode),
            vacancyAvailability: vacancyRepo?.vacancyData?.availability,
            isVacancyLoading: vacancyRepo?.isLoading ?? false,
            vacancyError: vacancyRepo?.error,
            isCompared: compareRepo.contains(kindergarten.kindercode),
            isFavorite: favoriteRepo.isFavorite(kindergarten.kindercode),
            compareCount: compareRepo.selection.ids.count,
            fitReasons: [],
            reviewSubmissionURL: ReviewSubmissionLink.url(
                kindergartenName: kindergarten.name,
                kindercode: kindergarten.kindercode
            ),
            emphasizeComparison: analytics?.experiment?.isControl(.comparison) != true,
            onComparisonPresented: { [weak self] in self?.analytics?.recordExposure(to: .comparison) },
            onToggleCompare: { [weak self] in self?.toggleCompare(for: kindergarten) },
            onScheduleEntry: { [weak self] in
                self?.analytics?.track(event: .scheduleEntryShown, properties: ["source": .string("detail")])
            },
            onFindBySchedule: { [weak self] in self?.router.afterDetailSchedule(kindergarten) },
            onOpenQuestions: { [weak self] in self?.router.afterDetailQuestions() },
            onToggleFavorite: { [weak self] in self?.toggleFavorite(for: kindergarten) },
            onNavigateToCompare: { [weak self] in self?.navigateFromDetailToCompare() },
            onDetailPresented: { [weak self] in
                self?.trackDetailPresented(for: kindergarten)
            },
            onVacancyViewed: { [weak self] in
                self?.trackVacancyViewed(for: kindergarten)
            },
            onReviewLinkTapped: { [weak self] review in
                self?.trackReviewLinkTapped(review, for: kindergarten)
            },
            onReviewViewerClosed: { [weak self] in
                self?.analytics?.track(event: .reviewViewerClosed, properties: [
                    "kindercode": .string(kindergarten.kindercode)
                ])
            },
            onSubmitReviewTapped: { [weak self] in
                self?.trackReviewSubmitOpened(for: kindergarten)
            }
        )
    }

    // MARK: - Review Engagement

    private func trackDetailPresented(for kindergarten: Kindergarten) {
        router.noteDetail(kindergarten.kindercode)
        var properties: AnalyticsProperties = [
            "kindergarten_id": .string(kindergarten.kindercode),
            "kindercode": .string(kindergarten.kindercode),
            "kindergarten_type": .string(kindergarten.type.rawValue),
            "source": .string("saved"),
            "has_reviews": .bool(!reviewRepo.reviews(for: kindergarten.kindercode).isEmpty),
            "review_count": .int(reviewRepo.reviews(for: kindergarten.kindercode).count),
        ]
        if let record = vacancyRepo?.vacancy(for: kindergarten.kindercode) {
            properties["has_vacancy"] = .bool(record.vacancyCount > 0)
        }
        analytics?.track(event: .detailOpened, properties: properties)
    }

    private func trackVacancyViewed(for kindergarten: Kindergarten) {
        var properties = (vacancyRepo?.observationProperties(for: kindergarten.kindercode) ?? ["load_state": .string("unavailable")])
        properties["kindergarten_id"] = .string(kindergarten.kindercode)
        properties["kindercode"] = .string(kindergarten.kindercode)
        properties["source"] = .string("saved_detail")
        analytics?.track(event: .vacancyViewed, properties: properties)
    }

    func trackReviewLinkTapped(_ review: ReviewLink, for kindergarten: Kindergarten) {
        analytics?.track(event: .reviewLinkTapped, properties: [
            "kindergarten_id": .string(kindergarten.kindercode),
            "kindercode": .string(kindergarten.kindercode),
            "source": .string(review.analyticsSource),
            "access_mode": .string(review.access.rawValue),
            "review_count": .int(reviewRepo.reviews(for: kindergarten.kindercode).count),
        ])
    }

    func trackReviewSubmitOpened(for kindergarten: Kindergarten) {
        analytics?.track(event: .reviewSubmitOpened, properties: [
            "kindergarten_id": .string(kindergarten.kindercode),
            "kindercode": .string(kindergarten.kindercode),
            "review_count": .int(reviewRepo.reviews(for: kindergarten.kindercode).count),
        ])
    }

    // MARK: - Computed Properties

    public var favoriteKindergartens: [Kindergarten] { favoriteKindergartens(relativeTo: nil) }
    var compareCount: Int { compareRepo.selection.ids.count }
    func viewComparison() { router.activeTab = .compare }

    func favoriteKindergartens(relativeTo origin: Coordinates?) -> [Kindergarten] {
        let lookup = kindergartenRepo.lookup
        return favoriteRepo.favorites.compactMap { item in
            lookup[item.kindercode].map { row in
                guard let origin else { return Kindergarten(raw: row, distance: -1) }
                return SearchUseCase().makeKindergarten(from: row, relativeTo: origin)
            }
        }
    }

    private func navigateFromDetailToCompare() {
        router.activeTab = .compare
    }

    // MARK: - Favorite Actions

    public func deleteFavorite(atOffsets offsets: IndexSet) {
        let removed = favoriteRepo.delete(atOffsets: offsets)
        guard !removed.isEmpty else { return }
        favoriteUndoItems = removed
    }

    public func undoFavoriteDelete() {
        guard let items = favoriteUndoItems else { return }
        favoriteRepo.restore(items)
        favoriteUndoItems = nil
    }

    public func toggleFavorite(for kindergarten: Kindergarten) {
        let wasFavorite = favoriteRepo.isFavorite(kindergarten.kindercode)
        favoriteRepo.toggle(for: kindergarten)

        let properties: AnalyticsProperties = [
            "kindergarten_id": .string(kindergarten.kindercode),
            "kindercode": .string(kindergarten.kindercode),
            "source": .string("saved"),
            "favorite_count": .int(favoriteRepo.favorites.count),
        ]
        if wasFavorite {
            analytics?.track(event: .favoriteRemoved, properties: properties)
        } else {
            let match = router.comparisonHistory.match([kindergarten.kindercode])
            analytics?.track(event: .favoriteAdded, properties: properties.merging(match) { _, new in new })
        }
    }

    // MARK: - Compare Actions

    public func toggleCompare(for kindergarten: Kindergarten) {
        comparisonActions.toggle(kindergarten, source: "saved")
    }

    public func takeFavorite(kindercode: String) -> IndexedFavoriteItem? {
        guard let index = favoriteRepo.favorites.firstIndex(where: { $0.kindercode == kindercode }) else {
            return nil
        }
        return favoriteRepo.delete(atOffsets: IndexSet(integer: index)).first
    }

    public func restoreFavorites(_ items: [IndexedFavoriteItem]) {
        favoriteRepo.restore(items)
    }

    public func restoreRecentSearches(_ items: [IndexedRecentSearch]) {
        recentSearchRepo.restore(items)
    }

    public func takeRecentSearch(_ search: RecentSearch) -> IndexedRecentSearch? {
        guard let index = recentSearchRepo.recentSearches.firstIndex(where: {
            $0.id == search.id || ($0.label == search.label && $0.coordinates == search.coordinates)
        }) else {
            return nil
        }
        return recentSearchRepo.delete(atOffsets: IndexSet(integer: index)).first
    }

    public func takeAllRecentSearches() -> [IndexedRecentSearch] {
        recentSearchRepo.deleteAll()
    }

    // MARK: - Recent Search Actions

    public func deleteRecentSearch(_ search: RecentSearch) {
        guard let index = recentSearchRepo.recentSearches.firstIndex(where: {
            $0.id == search.id || ($0.label == search.label && $0.coordinates == search.coordinates)
        }) else { return }
        let removed = recentSearchRepo.delete(atOffsets: IndexSet(integer: index))
        guard !removed.isEmpty else { return }
        recentSearchUndoItems = removed
    }

    public func restoreRecentSearch(_ search: RecentSearch) {
        guard let items = recentSearchUndoItems else { return }
        recentSearchRepo.restore(items)
        recentSearchUndoItems = nil
    }
}
