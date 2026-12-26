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
        router.showsConsultations = false
        router.activeTab = .search
        router.showsSchedulePlanner = true
    }

    func phoneURL(for schoolID: String) -> URL? {
        guard let phone = kindergartenRepo.kindergartens.first(where: { $0.kindercode == schoolID })?.phone,
              !phone.filter(\.isNumber).isEmpty else { return nil }
        return URL(string: "tel:\(phone.filter(\.isNumber))")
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
            onToggleCompare: { [weak self] in self?.toggleCompare(for: kindergarten) },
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
            onSubmitReviewTapped: { [weak self] in
                self?.trackReviewSubmitOpened(for: kindergarten)
            }
        )
    }

    // MARK: - Review Engagement

    private func trackDetailPresented(for kindergarten: Kindergarten) {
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
            "source": .string(review.source),
            "source_name": .string(review.sourceName ?? review.source),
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

    public var favoriteKindergartens: [Kindergarten] {
        let lookup = kindergartenRepo.lookup
        return favoriteRepo.favorites.compactMap { item in
            lookup[item.kindercode].map { Kindergarten(raw: $0, distance: -1) }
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
            analytics?.track(event: .favoriteAdded, properties: properties)
        }
    }

    // MARK: - Compare Actions

    public func toggleCompare(for kindergarten: Kindergarten) {
        let result = compareRepo.toggle(id: kindergarten.kindercode)
        switch result {
        case .added:
            let compareCount = compareRepo.selection.ids.count
            analytics?.track(event: .comparisonAdded, properties: [
                "kindergarten_id": .string(kindergarten.kindercode),
                "kindercode": .string(kindergarten.kindercode),
                "source": .string("saved"),
                "compare_count": .int(compareCount),
            ])
            router.showToast(.success("비교할 원 \(compareCount)곳을 담았어요"))
        case .removed:
            analytics?.track(event: .comparisonRemoved, properties: [
                "kindergarten_id": .string(kindergarten.kindercode),
                "kindercode": .string(kindergarten.kindercode),
                "source": .string("saved"),
                "compare_count": .int(compareRepo.selection.ids.count),
            ])
            router.showToast(.success("비교에서 뺐어요"))
        case .limitReached:
            router.showToast(.warning("비교는 최대 3곳까지 가능해요"))
        }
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
