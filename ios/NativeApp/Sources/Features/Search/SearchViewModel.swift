import Domain
import Foundation
import Models
import MapKit
import Observation
import Services
import SwiftUI

@Observable
@MainActor
public final class SearchViewModel {
    public static let defaultCenter = Coordinates(lat: 37.5665, lng: 126.9780)
    public static let defaultLocationLabel = "서울 시청"
    static let radiusOptions: [Double] = [1, 2, 3, 5, 10]
    private static let searchSuggestionMinimumLength = 2
    private static let searchLocale = Locale(identifier: "ko_KR")

    // MARK: - Published State

    public private(set) var searchText: String
    public private(set) var activeSearchType: SearchType?
    public private(set) var isLocatingCurrentPosition = false
    public private(set) var currentLocationRecenterRequestID = 0
    private var locationIntent = 0
    private(set) var pendingMapCenter: Coordinates?
    private(set) var highlightedMarkerID: String?
    private(set) var areaWasExpanded = false
    private var neighborhoodHint: String?

    public var filters: SearchFilters {
        didSet {
            guard !isAutomaticallyExpandingRadius, oldValue != filters else { return }
            undoFilters = oldValue
            hasExplicitFilters = true
            refresh(trigger: .filter)
            scheduleFilterAppliedTracking()
        }
    }

    public private(set) var userLocation: Coordinates
    public private(set) var currentDeviceLocation: Coordinates?
    public private(set) var locationLabel: String
    public private(set) var results: [Kindergarten]
    public private(set) var localSearchSuggestions: [SearchSuggestion]
    public private(set) var remoteSearchSuggestions: [SearchSuggestion]
    public private(set) var isSearchSuggestionsLoading = false
    public private(set) var searchSuggestionMessage: String?

    public private(set) var selectedKindergarten: Kindergarten?
    public private(set) var isCatalogLoading = false
    public private(set) var isReviewsLoading = false
    public private(set) var isVacancyLoading = false
    public private(set) var catalogError: String?
    public private(set) var reviewsError: String?
    public private(set) var vacancyError: String?
    public private(set) var nextVacancyCheck: Date?
    public private(set) var locationError: String?

    public private(set) var locationPermissionState: LocationPermissionState
    public private(set) var isFirstLaunch: Bool
    public var shouldFocusSearchField: Bool = false
    var showsAreaPicker = false

    public let configuration: NativeAppConfiguration

    // MARK: - Dependencies

    private let kindergartenRepo: any KindergartenProviding
    private let reviewRepo: any ReviewProviding
    private let vacancyRepo: any VacancyProviding
    let comparisonActions: ComparisonActions
    private let compareRepo: any CompareStoring
    private let favoriteRepo: any FavoriteStoring
    private let recentSearchRepo: any RecentSearchStoring
    private let searchUseCase: SearchUseCase
    private let fitReasonBuilder: FitReasonBuilder
    private let deepLinkUseCase: DeepLinkUseCase
    private let locationProvider: CurrentLocationProviding
    private let remoteSearchService: any RemoteLocationSuggesting
    private let analytics: AnalyticsTracking?
    private let router: AppRouter
    private let persistence: NativeAppPersistence
    private let searchDebounceDuration: Duration
    private let searchAnalyticsDebounce: Duration
    private let reviewPrompt: ReviewPromptCoordinator?

    // MARK: - Internal State

    private var hasBootstrapped: Bool
    private var kindergartenLookup: [String: KindergartenRaw] { kindergartenRepo.lookup }
    private var pendingSearchDeepLinkQuery: String?
    private var pendingSchool: (id: String, source: String)?
    @ObservationIgnored nonisolated(unsafe) private var searchDeepLinkTask: Task<Void, Never>?
    @ObservationIgnored nonisolated(unsafe) private var searchSuggestionTask: Task<Void, Never>?
    @ObservationIgnored nonisolated(unsafe) private var filterAppliedTask: Task<Void, Never>?
    @ObservationIgnored nonisolated(unsafe) private var searchAnalyticsTask: Task<Void, Never>?
    /// 직전에 계측으로 보고한 검색이 결과를 가지고 있었는지. 빈 결과 화면 "전환"을 판정하는 데 쓴다.
    private var lastReportedSearchHadResults = false
    private let startedAt = ProcessInfo.processInfo.systemUptime
    private var didPresentFirstResults = false
    private var pendingMeasurement: SearchMeasurement?
    private var currentSearchID: String?
    private var deferredTrigger: SearchTrigger?
    var canPresentResults: Bool { !kindergartenRepo.kindergartens.isEmpty && !isCatalogLoading }

    func resultsPresented() {
        guard !didPresentFirstResults, canPresentResults, isSearchTabActive else { return }
        didPresentFirstResults = true
        analytics?.track(event: .firstResultsPresented, properties: [
            "result_count": .int(results.count),
            "elapsed_ms": .int(Int((ProcessInfo.processInfo.systemUptime - startedAt) * 1_000))
        ])
    }
    /// 빈 결과를 피하려고 반경을 코드가 넓히는 중이면 필터 적용 이벤트를 남기지 않는다.
    private var isAutomaticallyExpandingRadius = false
    private var hasExplicitFilters = false
    private var undoFilters: SearchFilters?
    private(set) var filterRelaxations: [FilterRelaxation] = []
    private(set) var outsideMatches: [SearchSuggestion] = []
    private var keywordMatches: [SearchSuggestion] = []
    private var includedComposition = false
    var canUndoFilterChange: Bool { undoFilters != nil }
    private(set) var resultQuery: String
    private var pendingDetailAnalyticsProperties: AnalyticsProperties?
    private var currentDeviceLocationTask: Task<Coordinates, Error>?
    private var currentDeviceLocationTaskID = 0

    // MARK: - Init

    public init(
        kindergartenRepo: any KindergartenProviding,
        reviewRepo: any ReviewProviding,
        vacancyRepo: any VacancyProviding,
        compareRepo: any CompareStoring,
        favoriteRepo: any FavoriteStoring,
        recentSearchRepo: any RecentSearchStoring,
        searchUseCase: SearchUseCase = SearchUseCase(),
        fitReasonBuilder: FitReasonBuilder = FitReasonBuilder(),
        deepLinkUseCase: DeepLinkUseCase = DeepLinkUseCase(),
        locationProvider: CurrentLocationProviding,
        remoteSearchService: any RemoteLocationSuggesting,
        analytics: AnalyticsTracking? = nil,
        router: AppRouter,
        persistence: NativeAppPersistence,
        configuration: NativeAppConfiguration,
        searchText: String = "",
        filters: SearchFilters = SearchFilters(),
        searchDebounceDuration: Duration = .milliseconds(300),
        searchAnalyticsDebounce: Duration = .milliseconds(600),
        reviewPrompt: ReviewPromptCoordinator? = nil
    ) {
        self.kindergartenRepo = kindergartenRepo
        self.reviewRepo = reviewRepo
        self.vacancyRepo = vacancyRepo
        self.compareRepo = compareRepo
        self.comparisonActions = ComparisonActions(compare: compareRepo, catalog: kindergartenRepo,
                                                   analytics: analytics, router: router)
        self.favoriteRepo = favoriteRepo
        self.recentSearchRepo = recentSearchRepo
        self.searchUseCase = searchUseCase
        self.fitReasonBuilder = fitReasonBuilder
        self.deepLinkUseCase = deepLinkUseCase
        self.locationProvider = locationProvider
        self.remoteSearchService = remoteSearchService
        self.analytics = analytics
        self.router = router
        self.persistence = persistence
        self.configuration = configuration
        self.searchDebounceDuration = searchDebounceDuration
        self.searchAnalyticsDebounce = searchAnalyticsDebounce
        self.reviewPrompt = reviewPrompt

        self.hasBootstrapped = false
        self.searchText = searchText
        self.resultQuery = SearchQueryPolicy.normalizedQuery(searchText)
        self.pendingDetailAnalyticsProperties = nil
        self.filters = filters
        self.localSearchSuggestions = []
        self.remoteSearchSuggestions = []
        self.locationPermissionState = locationProvider.permissionState()
        self.isFirstLaunch = !persistence.hasLaunched()

        let recentSearches = recentSearchRepo.recentSearches
        if let restoredSearch = recentSearches.first, let coordinates = restoredSearch.coordinates {
            self.userLocation = coordinates
            self.locationLabel = restoredSearch.label
            self.activeSearchType = restoredSearch.searchType
        } else {
            self.userLocation = Self.defaultCenter
            self.locationLabel = Self.defaultLocationLabel
            self.activeSearchType = nil
        }
        self.currentDeviceLocation = nil
        self.results = []

        refresh()
        refreshSearchSuggestions()
    }

    deinit {
        searchDeepLinkTask?.cancel()
        searchSuggestionTask?.cancel()
        filterAppliedTask?.cancel()
        searchAnalyticsTask?.cancel()
    }

    // MARK: - Exposed Repo/Router State

    var manifest: PublicDataManifest? { kindergartenRepo.manifest }
    var catalogOrigin: SnapshotOrigin { kindergartenRepo.origin }
    var catalogRefreshFailed: Bool { kindergartenRepo.refreshFailed }
    var catalogNeedsUpdate: Bool { manifest?.catalog?.needsUpdate() != false || manifest?.regionCodes?.needsUpdate() != false }
    var vacancyVersion: String? { vacancyRepo.vacancyData?.version }
    var vacancyAvailability: VacancyAvailability? { vacancyRepo.vacancyData?.availability }
    private(set) var isRefreshingCatalog = false
    public var reviewsData: ReviewsData? { reviewRepo.reviewsData }
    public var compareSelectionIDs: [String] { compareRepo.selection.ids }
    public var favorites: [FavoriteItem] { favoriteRepo.favorites }
    public var recentSearches: [RecentSearch] { recentSearchRepo.recentSearches }
    public var isSearchTabActive: Bool { router.activeTab == .search }
    public var toast: CompareToast? { router.toast }

    var showsSchedulePlanner: Bool {
        get { router.showsSchedulePlanner }
        set { router.showsSchedulePlanner = newValue }
    }

    var scheduleAnchor: Kindergarten? { router.scheduleAnchor }
    func startScheduleSearch() { router.openSchedule(from: .search) }
    func detailDidDismiss() { router.finishDetail() }

    func trackScheduleEntry() {
        analytics?.track(event: .scheduleEntryShown, properties: ["source": .string("search")])
    }

    func trackSchedulePlanner(flowID: String) {
        analytics?.track(event: .schedulePlannerViewed, properties: [
            "flow_id": .string(flowID), "source": .string(router.scheduleEntry.rawValue)
        ])
    }

    func previewScheduleChanges(near center: Coordinates, radius: Double, hours: SchoolHours) -> ScheduleRecovery {
        searchUseCase.scheduleRecovery(catalog: kindergartenRepo.kindergartens, near: center, radius: radius, hours: hours)
    }

    func openSavedConsultations() {
        router.openConsultations(from: .afterSave)
    }

    enum ScheduleAction: String { case submit, adjust, expand }

    func nearbySchedules(center: Coordinates, radius: Double, hours: SchoolHours,
                         flowID: String, action: ScheduleAction = .submit) -> [ScheduleCandidate] {
        analytics?.track(event: .scheduleSearchSubmitted, properties: [
            "flow_id": .string(flowID), "source": .string(router.scheduleEntry.rawValue),
            "trigger": .string(action.rawValue)
        ])
        return searchUseCase.scheduleCandidates(catalog: kindergartenRepo.kindergartens, near: center, radius: radius, hours: hours)
    }

    var canReportAreaCorrection: Bool { analytics?.experiment?.stage == .area }
    var emphasizeArea: Bool { analytics?.experiment?.isControl(.area) != true }

    var consultationActionTitle: String {
        analytics?.experiment == ParentExperiment(stage: .consultation, arm: .candidate)
            ? "원에 물어볼 질문 고르기" : "확인할 항목 고르기"
    }

    func areaWasPresented() {
        analytics?.recordExposure(to: .area)
    }

    func reportAreaCorrection() {
        guard canReportAreaCorrection else { return }
        flushSearchAnalytics()
        // A user must tick the option AND pick a replacement. Do not infer a mistake from a move.
        analytics?.track(event: .areaCorrectionReported)
    }

    func trackScheduleResults(count: Int, flowID: String) {
        if count > 0 { analytics?.recordExposure(to: .consultation) }
        analytics?.track(event: .scheduleResultsViewed, properties: ["flow_id": .string(flowID), "result_count": .int(count)])
    }

    func scheduleLocalPlaces(query: String, near center: Coordinates) -> [SearchSuggestion] {
        searchUseCase.localSuggestions(query: query, catalog: kindergartenRepo.kindergartens, userLocation: center,
                                       index: kindergartenRepo.searchIndex)
    }

    func placeSuggestions(query: String, near center: Coordinates) async -> RemoteLocationSearchResult {
        if remoteSearchService.isConfigured {
            let result = await remoteSearchService.suggestions(for: query, near: center)
            if !result.suggestions.isEmpty || Task.isCancelled { return result }
        }
        // Address search remains available when Kakao is unconfigured. The
        // catalog suggestions in the picker also work completely offline.
        let request = MKLocalSearch.Request()
        request.naturalLanguageQuery = query
        request.resultTypes = [.address, .pointOfInterest]
        request.region = MKCoordinateRegion(center: .init(latitude: center.lat, longitude: center.lng),
                                            latitudinalMeters: 60_000, longitudinalMeters: 60_000)
        let search = MKLocalSearch(request: request)
        let response = try? await withTaskCancellationHandler {
            try await search.start()
        } onCancel: {
            Task { @MainActor in search.cancel() }
        }
        var seen = Set<String>()
        let places: [SearchSuggestion] = (response?.mapItems ?? []).compactMap { item in
            let place = item.placemark
            guard place.isoCountryCode == "KR", let title = item.name ?? place.locality else { return nil }
            // MapKit can return the whole country as a match for an unknown district.
            guard title != place.country, place.locality != nil || place.subLocality != nil || place.thoroughfare != nil || item.pointOfInterestCategory != nil else { return nil }
            let coordinates = Coordinates(lat: place.coordinate.latitude, lng: place.coordinate.longitude)
            let id = "map:\(coordinates.lat),\(coordinates.lng):\(title)"
            guard seen.insert(id).inserted else { return nil }
            return SearchSuggestion(id: id, kind: item.pointOfInterestCategory == nil ? .address : .place,
                                    title: title, subtitle: place.title, coordinates: coordinates)
        }
        return RemoteLocationSearchResult(suggestions: places, message: response == nil ? "동네 검색에 연결할 수 없어요. 유치원 이름으로도 찾을 수 있어요." : nil)
    }

    var hasScheduleCatalog: Bool { !kindergartenRepo.kindergartens.isEmpty }
    public func dismissToast() { router.dismissToast() }
    public func navigateToSearch() { router.activeTab = .search }
    public func navigateToCompare() {
        selectedKindergarten = nil
        router.activeTab = .compare
    }
    func resumeQuestions() { router.openConsultations(from: .resume) }

    func resumeFavorites() {
        router.showsConsultations = false
        router.activeTab = .saved
    }

    func clearSavedChoices() {
        router.comparisonHistory.clear()
        comparisonActions.discardUndo()
        compareRepo.replace(with: CompareSelection())
        _ = favoriteRepo.delete(atOffsets: IndexSet(integersIn: favoriteRepo.favorites.indices))
    }

    public func clearRecentSearches() { _ = recentSearchRepo.deleteAll() }

    // MARK: - Computed Properties

    public var recentSearchSuggestions: [SearchSuggestion] {
        recentSearchRepo.recentSearches.compactMap { search in
            guard let coordinates = search.coordinates else { return nil }
            return SearchSuggestion(
                id: "recent:\(search.id.uuidString)",
                kind: .recent,
                title: search.label,
                subtitle: search.resolvedDisplayName,
                coordinates: coordinates
            )
        }
    }

    public var searchHomePresentationState: SearchHomePresentationState {
        if isFirstLaunch { return .firstVisit }
        switch locationPermissionState {
        case .denied, .restricted, .servicesDisabled:
            return .permissionRecovery
        case .notDetermined, .granted, .transientFailure:
            return .normal
        }
    }

    public var locationPermissionStatusText: String {
        switch locationPermissionState {
        case .granted: return "사용 중"
        case .denied, .restricted: return "꺼짐"
        case .servicesDisabled: return "서비스 꺼짐"
        case .transientFailure: return "다시 확인 필요"
        case .notDetermined: return "설정 전"
        }
    }

    public var locationPermissionMessage: String? {
        switch locationPermissionState {
        case .denied:
            return "위치 권한 없이도 검색할 수 있어요. 필요하면 설정에서 켤 수 있어요."
        case .restricted:
            return "이 기기에서는 위치 사용이 제한되어 있어요. 동네 이름으로도 찾을 수 있어요."
        case .servicesDisabled:
            return "위치 서비스가 꺼져 있어요. 동네 이름이나 기관명으로도 찾을 수 있어요."
        case .transientFailure:
            return locationError ?? "현재 위치를 다시 확인해 주세요."
        case .notDetermined, .granted:
            return nil
        }
    }

    public var shouldShowLocationSettingsCTA: Bool {
        switch locationPermissionState {
        case .denied, .restricted: return true
        case .notDetermined, .granted, .servicesDisabled, .transientFailure: return false
        }
    }

    public var shouldShowLocationRetryCTA: Bool {
        locationPermissionState == .transientFailure
    }

    public var isCurrentLocationSearchActive: Bool {
        activeSearchType == .currentLocation
    }

    var activeSearchLens: SearchLens? {
        SearchLens.activeLens(in: filters)
    }

    public var hasActiveAdvancedFilters: Bool {
        activeAdvancedFilterCount > 0
    }

    public var nextRadius: Double {
        Self.radiusOptions.first { $0 > filters.radiusKM } ?? filters.radiusKM
    }

    /// 한 단계 넓은 반경에서 나올 결과 수. 빈 결과 CTA에 쓴다.
    public var nextRadiusResultCount: Int {
        guard nextRadius > filters.radiusKM, !kindergartenRepo.kindergartens.isEmpty else { return 0 }
        return searchUseCase.previewCount(
            catalog: kindergartenRepo.kindergartens,
            location: userLocation,
            filters: filters,
            query: resultQuery,
            radiusKM: nextRadius
        )
    }

    public var activeAdvancedFilterCount: Int {
        var count = 0
        if filters.hasBus == true { count += 1 }
        if filters.hasAfterSchool == true { count += 1 }
        if filters.hasVacancy == true { count += 1 }
        if filters.hasLargeSpace == true { count += 1 }
        if filters.hasIndoorPlayground == true { count += 1 }
        if filters.hasModernBuilding == true { count += 1 }
        if filters.type != .all { count += 1 }
        return count
    }

    func relaxFilter(_ choice: FilterRelaxation) {
        guard filters == choice.original, filterRelaxations.contains(choice) else { return }
        filters = choice.updated
    }

    func undoFilterChange() {
        guard let previous = undoFilters else { return }
        filters = previous
        undoFilters = nil
    }

    // MARK: - Bootstrap & Data Loading

    public func bootstrapIfNeeded() async {
        guard !hasBootstrapped else { return }
        hasBootstrapped = true

        async let catalogTask: Void = loadCatalog()
        async let reviewsTask: Void = loadReviews()
        async let vacancyTask: Void = loadVacancy()
        _ = await (catalogTask, reviewsTask, vacancyTask)
    }

    public func loadCatalog() async {
        guard !isRefreshingCatalog else { return }
        isRefreshingCatalog = true
        isCatalogLoading = kindergartenRepo.kindergartens.isEmpty
        catalogError = nil
        defer {
            isCatalogLoading = false
            isRefreshingCatalog = false
            resolvePendingSchool()
        }
        let start = ProcessInfo.processInfo.systemUptime
        if isCatalogLoading {
            await kindergartenRepo.loadInitial()
            if !kindergartenRepo.kindergartens.isEmpty {
                applyCatalog()
                isCatalogLoading = false
                trackCatalogLoad(since: start)
            }
        }
        let previous = kindergartenRepo.kindergartens
        await kindergartenRepo.load()
        if previous.isEmpty { trackCatalogLoad(since: start) }
        if kindergartenRepo.kindergartens.isEmpty {
            catalogError = kindergartenRepo.error ?? "기관 자료가 비어 있어요."
        } else if previous != kindergartenRepo.kindergartens || deferredTrigger != nil {
            applyCatalog()
        }
    }

    private func trackCatalogLoad(since start: TimeInterval) {
        analytics?.track(event: .catalogLoadFinished, properties: [
            "success": .bool(!kindergartenRepo.kindergartens.isEmpty),
            "source": .string(catalogOrigin.rawValue),
            "result_count": .int(kindergartenRepo.kindergartens.count),
            "elapsed_ms": .int(Int((ProcessInfo.processInfo.systemUptime - start) * 1_000))
        ])
    }

    private func applyCatalog() {
        updateNeighborhoodHint()
        refresh(trigger: deferredTrigger ?? .automatic)
        deferredTrigger = nil
        refreshSearchSuggestions()
        resolvePendingSchool()
        if let pendingSearchDeepLinkQuery {
            self.pendingSearchDeepLinkQuery = nil
            applySearchDeepLink(query: pendingSearchDeepLinkQuery)
        }
    }

    public func loadReviews() async {
        guard !isReviewsLoading else { return }
        isReviewsLoading = true
        reviewsError = nil
        defer { isReviewsLoading = false }

        await reviewRepo.load()

        if let error = reviewRepo.error {
            reviewsError = error
        }
    }

    public func loadVacancy() async {
        guard !isVacancyLoading else { return }
        isVacancyLoading = true
        vacancyError = nil
        defer { isVacancyLoading = false }

        await vacancyRepo.load()

        if let error = vacancyRepo.error {
            vacancyError = error
        }
        nextVacancyCheck = VacancyDataset.nextCheck(for: vacancyRepo.vacancyData, checkedAt: Date(),
                                                    failed: vacancyRepo.error != nil)
    }

    // MARK: - Search Text

    public func updateSearchText(_ text: String) {
        guard text != searchText else { return }
        beginManualSearch()
        if let last = trimmedSearchText(text).last, SearchQueryPolicy.isIncompleteHangulJamo(last) {
            includedComposition = true
        }
        if !trimmedSearchText(text).isEmpty {
            dismissFirstLaunchIfNeeded()
        }
        setSearchText(text, refreshSuggestions: true, applyAsResultQuery: true,
                      trigger: trimmedSearchText(text).isEmpty ? .clear : .typing)
    }

    func submitSearch() {
        clearSearchSuggestions()
        guard !resultQuery.isEmpty else { return }
        refresh(trigger: .submit)
    }

    public func clearSearchText() {
        beginManualSearch()
        setSearchText("", refreshSuggestions: false, applyAsResultQuery: true, trigger: .clear)
    }

    public func selectSearchSuggestion(_ suggestion: SearchSuggestion, trigger: SearchTrigger? = nil) {
        if suggestion.kind == .recent,
           let recent = recentSearches.first(where: { "recent:\($0.id.uuidString)" == suggestion.id }) {
            restoreRecentSearch(recent)
            return
        }
        dismissFirstLaunchIfNeeded()
        let mappedType: SearchType? = {
            switch suggestion.kind {
            case .address: return .address
            case .place: return .place
            case .kindergarten: return .kindergarten
            case .recent: return nil
            }
        }()
        includedComposition = false
        searchText = suggestion.kind == .kindergarten ? suggestion.title : ""
        resultQuery = SearchQueryPolicy.normalizedQuery(searchText)
        clearSearchSuggestions()
        let source: SearchTrigger = suggestion.kind == .kindergarten ? .school : (suggestion.kind == .recent ? .recent : .area)
        setLocation(suggestion.coordinates, label: suggestion.title, searchType: mappedType, trigger: trigger ?? source)
        router.activeTab = .search
    }

    // MARK: - Location

    public func setLocation(
        _ coordinates: Coordinates,
        label: String,
        recordRecents: Bool = true,
        searchType: SearchType? = nil,
        trigger: SearchTrigger = .area
    ) {
        dismissFirstLaunchIfNeeded()
        beginManualSearch()
        userLocation = coordinates
        locationLabel = label
        activeSearchType = searchType
        updateNeighborhoodHint()
        locationError = nil

        guard recordRecents else {
            refresh(trigger: trigger)
            return
        }

        let nextSearch = RecentSearch(
            label: label,
            coordinates: coordinates,
            displayName: label,
            searchType: searchType,
            createdAt: Date()
        )
        recentSearchRepo.record(nextSearch)
        refresh(trigger: trigger)
    }

    /// Also invalidates pending GPS and URL resolutions without losing the chosen area.
    private func beginManualSearch() {
        locationIntent &+= 1
        searchDeepLinkTask?.cancel()
        pendingSearchDeepLinkQuery = nil
        pendingSchool = nil
        pendingMapCenter = nil
        highlightedMarkerID = nil
    }

    func mapDidMove(to next: Coordinates) {
        guard (-90...90).contains(next.lat), (-180...180).contains(next.lng) else { return }
        beginManualSearch()
        guard DistanceCalculator().kilometers(from: userLocation, to: next) >= 0.1 else { return }
        pendingMapCenter = next
    }

    func searchThisArea() {
        guard let center = pendingMapCenter else { return }
        clearSearchSuggestions()
        setLocation(center, label: "지도에서 선택한 곳", recordRecents: false, trigger: .mapArea)
    }

    func highlightMarker(id: String) {
        guard results.contains(where: { $0.kindercode == id }) else { return }
        beginManualSearch()
        highlightedMarkerID = id
    }

    private func updateNeighborhoodHint() {
        let approximate = activeSearchType == .currentLocation || locationLabel == "지도에서 선택한 곳"
        neighborhoodHint = approximate ? NeighborhoodHint.nearby(userLocation, schools: kindergartenRepo.kindergartens) : nil
    }

    var displayArea: String {
        if let neighborhoodHint {
            return (activeSearchType == .currentLocation ? "현재 위치" : "지도") + " · " + neighborhoodHint
        }
        if activeSearchType == nil && locationLabel == Self.defaultLocationLabel {
            return "기본 지역 · " + locationLabel
        }
        return locationLabel
    }

    public func primeCurrentDeviceLocationIfAuthorized() async {
        refreshLocationPermissionState()

        guard locationPermissionState == .granted else {
            currentDeviceLocation = nil
            return
        }

        do {
            let coordinates = try await resolveCurrentDeviceLocation()
            currentDeviceLocation = coordinates
            locationPermissionState = .granted
            locationError = nil
        } catch {
            let nextPermissionState = resolvedPermissionState(for: error)
            locationPermissionState = nextPermissionState
            if nextPermissionState != .granted {
                currentDeviceLocation = nil
            }
        }
    }

    public func centerOnCurrentLocation() async {
        dismissFirstLaunchIfNeeded()
        beginManualSearch()
        let intent = locationIntent
        refreshLocationPermissionState()
        guard !shouldShowLocationSettingsCTA, locationPermissionState != .servicesDisabled else {
            locationError = locationPermissionMessage
            return
        }
        if kindergartenRepo.kindergartens.isEmpty && !isRefreshingCatalog {
            Task { await loadCatalog() }
        }
        do {
            let coordinates = try await resolveCurrentDeviceLocation()
            guard !Task.isCancelled, locationIntent == intent else { return }
            applyCurrentLocationSearch(using: coordinates, requestMapRecenter: true)
        } catch {
            guard !Task.isCancelled, locationIntent == intent else { return }
            let nextPermissionState = resolvedPermissionState(for: error)
            locationPermissionState = nextPermissionState
            if nextPermissionState != .granted { currentDeviceLocation = nil }
            locationError = error.localizedDescription
            shouldFocusSearchField = false
        }
    }

    public func recenterMapToCurrentLocation() async {
        dismissFirstLaunchIfNeeded()
        refreshLocationPermissionState()

        if let currentDeviceLocation, locationPermissionState == .granted {
            applyCurrentLocationSearch(using: currentDeviceLocation, requestMapRecenter: true)
            return
        }

        await centerOnCurrentLocation()
    }

    public func refreshLocationPermissionState() {
        locationPermissionState = locationProvider.permissionState()
        if shouldShowLocationSettingsCTA || locationPermissionState == .servicesDisabled { currentDeviceLocation = nil }
    }

    func chooseDifferentArea() {
        searchFieldDidFocus()
        showsAreaPicker = true
    }

    func changeAreaKeepingQuery(_ place: SearchSuggestion) {
        clearSearchSuggestions()
        setLocation(place.coordinates, label: place.title,
                    searchType: place.kind == .address ? .address : .place, trigger: .area)
    }

    func searchFieldDidFocus() {
        dismissFirstLaunchIfNeeded()
        beginManualSearch()
    }

    public func focusSearchField() {
        searchFieldDidFocus()
        shouldFocusSearchField = true
    }

    // MARK: - Selection & Detail

    public func select(
        kindergarten: Kindergarten,
        source: String = "result",
        rankPosition: Int? = nil
    ) {
        beginManualSearch()
        flushSearchAnalytics()
        let properties = kindergartenAnalyticsProperties(
            for: kindergarten,
            source: source,
            rankPosition: rankPosition
        )
        analytics?.track(event: .resultTapped, properties: properties)
        pendingDetailAnalyticsProperties = properties
        selectedKindergarten = kindergarten
    }

    public func trackTabChanged(from previous: NativeTab, to next: NativeTab) {
        guard previous != next else { return }
        analytics?.track(event: .tabChanged, properties: [
            "from_tab": .string(previous.analyticsName),
            "to_tab": .string(next.analyticsName),
        ])
    }

    public func dismissDetail() {
        selectedKindergarten = nil
    }

    func makeDetailSheet(for kindergarten: Kindergarten) -> KindergartenDetailSheet {
        KindergartenDetailSheet(
            kindergarten: kindergarten,
            reviews: reviews(for: kindergarten.kindercode),
            isReviewsLoading: isReviewsLoading,
            reviewError: reviewsError,
            reviewsVersion: reviewRepo.reviewsData?.version,
            catalogCheckedAt: kindergartenRepo.manifest?.catalog?.checkedAt,
            catalogIsStale: kindergartenRepo.manifest?.catalog?.needsUpdate() != false,
            vacancyIsExpired: vacancyRepo.isExpired,
            vacancySummary: vacancy(for: kindergarten.kindercode),
            vacancyAvailability: vacancyRepo.vacancyData?.availability,
            isVacancyLoading: isVacancyLoading,
            vacancyError: vacancyError,
            isCompared: isCompared(kindergarten),
            isFavorite: isFavorite(kindergarten),
            compareCount: compareRepo.selection.ids.count,
            fitReasons: fitReasons(for: kindergarten),
            reviewSubmissionURL: ReviewSubmissionLink.url(
                kindergartenName: kindergarten.name,
                kindercode: kindergarten.kindercode
            ),
            emphasizeComparison: analytics?.experiment?.isControl(.comparison) != true,
            onComparisonPresented: { [weak self] in self?.analytics?.recordExposure(to: .comparison) },
            onToggleCompare: { [weak self] in self?.toggleCompare(for: kindergarten, source: "detail") },
            onScheduleEntry: { [weak self] in
                self?.analytics?.track(event: .scheduleEntryShown, properties: ["source": .string("detail")])
            },
            onFindBySchedule: { [weak self] in self?.router.afterDetailSchedule(kindergarten) },
            onOpenQuestions: { [weak self] in self?.router.afterDetailQuestions() },
            onToggleFavorite: { [weak self] in self?.toggleFavorite(for: kindergarten, source: "detail") },
            onNavigateToCompare: { [weak self] in self?.navigateFromDetailToCompare() },
            onDetailPresented: { [weak self] in
                self?.trackDetailPresented(for: kindergarten)
            },
            onVacancyViewed: { [weak self] in
                self?.trackVacancyViewed(for: kindergarten, source: "search_detail")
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

    private func trackDetailPresented(for kindergarten: Kindergarten) {
        router.noteDetail(kindergarten.kindercode)
        let properties: AnalyticsProperties
        if case .string(let pendingID) = pendingDetailAnalyticsProperties?["kindercode"],
           pendingID == kindergarten.kindercode {
            properties = pendingDetailAnalyticsProperties ?? [:]
        } else {
            properties = kindergartenAnalyticsProperties(
                for: kindergarten,
                source: "detail",
                rankPosition: nil
            )
        }
        pendingDetailAnalyticsProperties = nil
        analytics?.track(event: .detailOpened, properties: properties)
    }

    private func trackVacancyViewed(for kindergarten: Kindergarten, source: String) {
        var properties = vacancyRepo.observationProperties(for: kindergarten.kindercode)
        properties["kindergarten_id"] = .string(kindergarten.kindercode)
        properties["kindercode"] = .string(kindergarten.kindercode)
        properties["source"] = .string(source)
        analytics?.track(event: .vacancyViewed, properties: properties)
    }

    // MARK: - Compare & Favorite

    public func toggleCompare(for kindergarten: Kindergarten, source: String = "search") {
        comparisonActions.toggle(kindergarten, source: source)
        refreshSelectedKindergarten()
    }

    public func toggleFavorite(for kindergarten: Kindergarten, source: String = "search") {
        let wasFavorite = favoriteRepo.isFavorite(kindergarten.kindercode)
        favoriteRepo.toggle(for: kindergarten)

        let properties: AnalyticsProperties = [
            "kindergarten_id": .string(kindergarten.kindercode),
            "kindercode": .string(kindergarten.kindercode),
            "source": .string(source),
            "favorite_count": .int(favoriteRepo.favorites.count),
        ]
        if wasFavorite {
            analytics?.track(event: .favoriteRemoved, properties: properties)
        } else {
            let match = router.comparisonHistory.match([kindergarten.kindercode])
            analytics?.track(event: .favoriteAdded, properties: properties.merging(match) { _, new in new })
            // 후보를 2곳 이상 모은 시점 = 앱이 실제로 쓸모 있었던 순간. 비교까지 가지 않는
            // 사용자를 담기 위한 보조 경로다.
            reviewPrompt?.requestReviewIfEligible(
                trigger: .favoriteMilestone,
                count: favoriteRepo.favorites.count
            )
        }
    }

    public func isCompared(_ kindergarten: Kindergarten) -> Bool {
        compareRepo.contains(kindergarten.kindercode)
    }

    public func isFavorite(_ kindergarten: Kindergarten) -> Bool {
        favoriteRepo.isFavorite(kindergarten.kindercode)
    }

    public func compareOrder(for kindercode: String) -> Int? {
        compareRepo.order(for: kindercode)
    }

    private func navigateFromDetailToCompare() {
        selectedKindergarten = nil
        router.activeTab = .compare
    }

    // MARK: - Data Accessors

    public func reviews(for kindercode: String) -> [ReviewLink] {
        reviewRepo.reviews(for: kindercode)
    }

    // MARK: - Review Engagement

    /// 외부 후기 링크를 눌러 앱 밖으로 나가는 시점을 기록한다.
    ///
    /// 후기는 이 앱의 차별점이지만 지금까지 열람 여부를 측정한 적이 없어,
    /// 후기가 실제로 의사결정에 쓰이는지 판단할 근거가 없었다.
    public func trackReviewLinkTapped(_ review: ReviewLink, for kindergarten: Kindergarten) {
        analytics?.track(event: .reviewLinkTapped, properties: [
            "kindergarten_id": .string(kindergarten.kindercode),
            "kindercode": .string(kindergarten.kindercode),
            "source": .string(review.analyticsSource),
            "access_mode": .string(review.access.rawValue),
            "review_count": .int(reviews(for: kindergarten.kindercode).count),
        ])
    }

    /// 더보기 탭의 앱스토어 리뷰 링크를 누른 시점을 기록한다.
    public func trackAppStoreReviewTapped() {
        analytics?.track(event: .appStoreReviewTapped, properties: [
            "source": .string("more_tab"),
        ])
    }

    /// 후기 제보 폼으로 이동하는 시점을 기록한다.
    public func trackReviewSubmitOpened(for kindergarten: Kindergarten) {
        analytics?.track(event: .reviewSubmitOpened, properties: [
            "kindergarten_id": .string(kindergarten.kindercode),
            "kindercode": .string(kindergarten.kindercode),
            "review_count": .int(reviews(for: kindergarten.kindercode).count),
        ])
    }

    func fitReasons(for kindergarten: Kindergarten) -> [KindergartenFitReason] {
        fitReasonBuilder.reasons(
            for: kindergarten,
            filters: filters,
            reviewCount: reviews(for: kindergarten.kindercode).count,
            vacancyCount: vacancyCount(for: kindergarten.kindercode)
        )
    }

    public func vacancy(for kindercode: String) -> VacancySummary? {
        vacancyRepo.vacancy(for: kindercode)
    }

    public func vacancyCount(for kindercode: String) -> Int {
        vacancyRepo.vacancyCount(for: kindercode)
    }

    // MARK: - Deep Link

    @discardableResult
    public func applyDeepLink(_ url: URL) -> Bool {
        guard let destination = deepLinkUseCase.resolve(url) else { return false }

        beginManualSearch()
        router.prepareForExternalLink()
        selectedKindergarten = nil
        pendingDetailAnalyticsProperties = nil
        showsAreaPicker = false
        switch destination {
        case let .school(id):
            dismissFirstLaunchIfNeeded()
            clearSearchSuggestions()
            router.activeTab = .search
            pendingSchool = (id, url.scheme == "wherekindergarten" ? "school_web_button" : "school_universal")
            resolvePendingSchool()
        case let .compare(ids):
            router.sharedComparison = ids.isEmpty ? nil : CompareSelection(ids: ids)
            router.activeTab = .compare
        case let .search(query):
            router.activeTab = .search
            applySearchDeepLink(query: query)
        }
        return true
    }

    /// A newly published school may be absent from the bundled copy but present after refresh.
    /// Keep a failed load retryable. A later user choice always supersedes the incoming URL.
    private func resolvePendingSchool() {
        guard let pendingSchool else { return }
        guard kindergartenLookup[pendingSchool.id] != nil else {
            guard !kindergartenRepo.kindergartens.isEmpty, !isRefreshingCatalog else { return }
            self.pendingSchool = nil
            router.showToast(.warning("현재 자료에 없는 유치원이에요. 이름으로 다시 찾아보세요."))
            return
        }
        openKindergartenDetail(kindercode: pendingSchool.id)
        if let school = selectedKindergarten {
            pendingDetailAnalyticsProperties = kindergartenAnalyticsProperties(
                for: school, source: pendingSchool.source, rankPosition: nil
            )
        }
    }

    public func applyUniversalLink(_ userActivity: NSUserActivity) {
        guard let url = userActivity.webpageURL else { return }
        applyDeepLink(url)
    }

    // MARK: - Recent Search

    public func restoreRecentSearch(_ search: RecentSearch) {
        let label = trimmedSearchText(search.label)
        guard !label.isEmpty, search.searchType != .currentLocation else { return }
        dismissFirstLaunchIfNeeded()
        includedComposition = false
        shouldFocusSearchField = false
        clearSearchSuggestions()
        router.activeTab = .search
        guard let coordinates = search.coordinates, (-90...90).contains(coordinates.lat),
              (-180...180).contains(coordinates.lng) else {
            // Older records can contain a label only. Do a local keyword search
            // without moving the map to an inferred location.
            beginManualSearch()
            setSearchText(label, refreshSuggestions: false, applyAsResultQuery: true, trigger: .recent)
            return
        }
        searchText = search.searchType == .kindergarten ? label : ""
        resultQuery = SearchQueryPolicy.normalizedQuery(searchText)
        setLocation(coordinates, label: label, searchType: search.searchType, trigger: .recent)
    }

    public func openKindergartenDetail(kindercode: String, recordRecents: Bool = false) {
        guard let raw = kindergartenLookup[kindercode] else { return }
        let kindergarten = makeKindergarten(from: raw)
        searchText = kindergarten.name
        resultQuery = SearchQueryPolicy.normalizedQuery(searchText)
        clearSearchSuggestions()
        setLocation(kindergarten.location, label: kindergarten.name, recordRecents: recordRecents,
                    searchType: .kindergarten, trigger: .deepLink)
        router.activeTab = .search
        selectedKindergarten = kindergartenLookup[kindercode].map(makeKindergarten(from:))
    }

    // MARK: - Filters

    public func updateRadius(to radius: Double) {
        dismissFirstLaunchIfNeeded()
        filters.radiusKM = radius
    }

    public func updateSort(to sort: SortOption) {
        dismissFirstLaunchIfNeeded()
        filters.sort = sort
    }

    public func resetFilters() {
        dismissFirstLaunchIfNeeded()
        filters = SearchFilters()
    }

    public func toggleBusFilter() {
        dismissFirstLaunchIfNeeded()
        filters.hasBus = filters.hasBus == true ? nil : true
    }

    public func toggleLargeSpaceFilter() {
        dismissFirstLaunchIfNeeded()
        filters.hasLargeSpace = filters.hasLargeSpace == true ? nil : true
    }

    func applySearchLens(_ lens: SearchLens) {
        dismissFirstLaunchIfNeeded()
        filters = SearchLens.toggledFilters(from: filters, lens: lens)
    }

    // MARK: - First Launch

    public func completeFirstLaunch() {
        isFirstLaunch = false
        persistence.markAsLaunched()
    }

    // MARK: - Private Helpers

    private func scheduleFilterAppliedTracking() {
        filterAppliedTask?.cancel()
        let radius = Int(filters.radiusKM)
        let sort = filters.sort.rawValue
        let bus = filters.hasBus == true
        let count = activeAdvancedFilterCount
        filterAppliedTask = Task { [weak self] in
            do {
                try await Task.sleep(for: .milliseconds(500))
            } catch {
                return
            }
            guard !Task.isCancelled else { return }
            await MainActor.run {
                guard let self else { return }
                self.analytics?.track(event: .filterApplied, properties: [
                    "radius": .int(radius),
                    "sort": .string(sort),
                    "filter_count": .int(count),
                    "bus_filter": .bool(bus),
                ])
            }
        }
    }

    private func refresh(trigger: SearchTrigger = .automatic) {
        let start = ProcessInfo.processInfo.systemUptime
        if trigger == .filter { pendingMapCenter = nil }
        let catalog = kindergartenRepo.kindergartens
        guard !catalog.isEmpty else {
            deferredTrigger = trigger
            results = []
            refreshSelectedKindergarten()
            return
        }

        let requestedRadius = filters.radiusKM
        var workingFilters = filters
        var workingResults = searchUseCase.search(
            catalog: catalog,
            location: userLocation,
            filters: workingFilters,
            query: resultQuery
        )

        if !isAutomaticallyExpandingRadius && !hasExplicitFilters && resultQuery.isEmpty {
            while let expandedRadius = searchUseCase.expandedRadiusIfNeeded(
                currentRadius: workingFilters.radiusKM,
                results: workingResults
            ) {
                workingFilters.radiusKM = expandedRadius
                workingResults = searchUseCase.search(
                    catalog: catalog,
                    location: userLocation,
                    filters: workingFilters,
                    query: resultQuery
                )
            }

            if workingFilters.radiusKM != filters.radiusKM {
                isAutomaticallyExpandingRadius = true
                filters.radiusKM = workingFilters.radiusKM
                isAutomaticallyExpandingRadius = false
            }
        }

        areaWasExpanded = requestedRadius != filters.radiusKM
        if let highlightedMarkerID, !workingResults.contains(where: { $0.kindercode == highlightedMarkerID }) {
            self.highlightedMarkerID = nil
        }
        results = workingResults
        filterRelaxations = searchUseCase.relaxations(catalog: catalog, location: userLocation,
                                                      filters: filters, query: resultQuery)
        keywordMatches = resultQuery.count >= Self.searchSuggestionMinimumLength ? searchUseCase.localSuggestions(
            query: resultQuery, catalog: catalog, userLocation: userLocation,
            index: kindergartenRepo.searchIndex, radius: filters.radiusKM
        ) : []
        outsideMatches = results.isEmpty ? Array(keywordMatches.filter(\.outsideRadius).prefix(3)) : []
        scheduleSearchAnalytics(trigger: trigger, start: start, expanded: requestedRadius != filters.radiusKM)
        refreshSelectedKindergarten()
    }

    private func scheduleSearchAnalytics(trigger: SearchTrigger, start: TimeInterval, expanded: Bool) {
        guard analytics != nil else { return }
        searchAnalyticsTask?.cancel()
        pendingMeasurement = nil
        currentSearchID = nil
        if trigger == .typing, let last = trimmedSearchText(searchText).last,
           SearchQueryPolicy.isIncompleteHangulJamo(last) { return }

        let snapshot = SearchMeasurement(
            trigger: trigger, length: resultQuery.count, resultCount: results.count, filters: filters,
            filterCount: activeAdvancedFilterCount, district: results.first?.sigunguCode,
            elapsed: ProcessInfo.processInfo.systemUptime - start, expanded: expanded,
            includedComposition: (trigger == .typing || trigger == .submit) && includedComposition
        )
        currentSearchID = snapshot.id
        pendingMeasurement = snapshot
        if trigger.isDirect || trigger == .deepLink {
            flushSearchAnalytics()
            return
        }
        let delay = searchAnalyticsDebounce
        searchAnalyticsTask = Task { [weak self] in
            do { try await Task.sleep(for: delay) } catch { return }
            guard !Task.isCancelled, self?.pendingMeasurement?.id == snapshot.id else { return }
            self?.flushSearchAnalytics()
        }
    }

    /// A tap before the debounce must never precede or orphan its search.
    private func flushSearchAnalytics() {
        guard let snapshot = pendingMeasurement else { return }
        pendingMeasurement = nil
        searchAnalyticsTask?.cancel()
        analytics?.track(event: .searchExecuted, properties: snapshot.fields)
        if snapshot.resultCount == 0 && lastReportedSearchHadResults {
            analytics?.track(event: .emptyStateShown, properties: snapshot.fields)
        }
        lastReportedSearchHadResults = snapshot.resultCount > 0
    }

    private func kindergartenAnalyticsProperties(
        for kindergarten: Kindergarten,
        source: String,
        rankPosition: Int?
    ) -> AnalyticsProperties {
        var properties: AnalyticsProperties = [
            "kindergarten_id": .string(kindergarten.kindercode),
            "kindercode": .string(kindergarten.kindercode),
            "kindergarten_type": .string(kindergarten.type.rawValue),
            "source": .string(source),
            "result_count": .int(results.count),
            "has_reviews": .bool(!reviews(for: kindergarten.kindercode).isEmpty),
            // 후기 1건과 10건은 사용자 경험이 전혀 다르다. 유무만으로는 구분되지 않아 건수를 함께 보낸다.
            "review_count": .int(reviews(for: kindergarten.kindercode).count),
        ]

        if let currentSearchID { properties["search_id"] = .string(currentSearchID) }
        if let record = vacancy(for: kindergarten.kindercode) {
            properties["has_vacancy"] = .bool(record.vacancyCount > 0)
        }
        let resolvedRank = rankPosition
            ?? results.firstIndex(where: { $0.kindercode == kindergarten.kindercode }).map { $0 + 1 }
        if let resolvedRank {
            properties["rank_position"] = .int(resolvedRank)
        }

        return properties
    }

    private func refreshSelectedKindergarten() {
        guard let selectedID = selectedKindergarten?.kindercode else { return }
        selectedKindergarten = results.first(where: { $0.kindercode == selectedID })
            ?? kindergartenLookup[selectedID].map(makeKindergarten(from:))
    }

    private func makeKindergarten(from raw: KindergartenRaw) -> Kindergarten {
        searchUseCase.makeKindergarten(from: raw, relativeTo: userLocation)
    }

    private func setSearchText(_ text: String, refreshSuggestions: Bool, applyAsResultQuery: Bool, trigger: SearchTrigger = .deepLink) {
        if trigger == .clear { includedComposition = false }
        searchText = text
        // 조합 중인 한글 자모(`강ㄴ`의 끝 `ㄴ`)를 떼고 검색한다. 떼지 않으면 타이핑 도중
        // 결과가 0건이 되어 빈 결과 화면이 깜빡인다.
        resultQuery = applyAsResultQuery ? SearchQueryPolicy.normalizedQuery(text) : ""
        refresh(trigger: trigger)

        if refreshSuggestions {
            refreshSearchSuggestions()
        } else {
            clearSearchSuggestions()
        }
    }

    private func applyCurrentLocationSearch(using coordinates: Coordinates, requestMapRecenter: Bool) {
        currentDeviceLocation = coordinates
        locationPermissionState = .granted
        locationError = nil
        shouldFocusSearchField = false

        if requestMapRecenter {
            currentLocationRecenterRequestID &+= 1
        }

        searchText = ""
        resultQuery = ""
        clearSearchSuggestions()
        setLocation(coordinates, label: "현재 위치", recordRecents: false, searchType: .currentLocation, trigger: .currentLocation)
    }

    private func resolveCurrentDeviceLocation() async throws -> Coordinates {
        try await sharedCurrentDeviceLocationTask().value
    }

    private func sharedCurrentDeviceLocationTask() -> Task<Coordinates, Error> {
        if let currentDeviceLocationTask {
            return currentDeviceLocationTask
        }

        currentDeviceLocationTaskID &+= 1
        let requestID = currentDeviceLocationTaskID
        isLocatingCurrentPosition = true

        let task = Task { @MainActor [weak self] in
            guard let self else { throw CancellationError() }
            return try await self.locationProvider.requestCurrentLocation()
        }

        currentDeviceLocationTask = task

        Task { @MainActor [weak self] in
            do {
                _ = try await task.value
            } catch {
                _ = error
            }

            guard let self, self.currentDeviceLocationTaskID == requestID else { return }
            self.currentDeviceLocationTask = nil
            self.isLocatingCurrentPosition = false
        }

        return task
    }

    private func refreshSearchSuggestions() {
        searchSuggestionTask?.cancel()

        let trimmedQuery = trimmedSearchText(searchText)
        guard trimmedQuery.count >= Self.searchSuggestionMinimumLength else {
            clearSearchSuggestions()
            return
        }

        // Never send partial IME text to the geocoder.
        if let last = trimmedQuery.last, SearchQueryPolicy.isIncompleteHangulJamo(last) {
            clearSearchSuggestions()
            localSearchSuggestions = keywordMatches
            return
        }
        localSearchSuggestions = keywordMatches
        remoteSearchSuggestions = []
        searchSuggestionMessage = nil

        isSearchSuggestionsLoading = true
        let origin = userLocation
        let querySnapshot = trimmedQuery

        searchSuggestionTask = Task { [weak self] in
            guard let self else { return }

            do {
                try await Task.sleep(for: self.searchDebounceDuration)
            } catch {
                return
            }

            let result = await self.placeSuggestions(query: querySnapshot, near: origin)
            guard !Task.isCancelled else { return }
            self.applyRemoteSearchSuggestions(result, for: querySnapshot)
        }
    }

    private func applyRemoteSearchSuggestions(
        _ result: RemoteLocationSearchResult,
        for query: String
    ) {
        guard trimmedSearchText(searchText) == query else { return }
        remoteSearchSuggestions = result.suggestions
        searchSuggestionMessage = result.message
        isSearchSuggestionsLoading = false
    }

    private func clearSearchSuggestions() {
        searchSuggestionTask?.cancel()
        searchSuggestionTask = nil
        localSearchSuggestions = []
        remoteSearchSuggestions = []
        searchSuggestionMessage = nil
        isSearchSuggestionsLoading = false
    }

    private func applySearchDeepLink(query: String?) {
        dismissFirstLaunchIfNeeded()
        searchDeepLinkTask?.cancel()
        searchDeepLinkTask = nil
        selectedKindergarten = nil

        let trimmedQuery = trimmedSearchText(query ?? "")
        guard !trimmedQuery.isEmpty else {
            pendingSearchDeepLinkQuery = nil
            clearSearchText()
            return
        }

        guard !kindergartenRepo.kindergartens.isEmpty else {
            pendingSearchDeepLinkQuery = trimmedQuery
            setSearchText(trimmedQuery, refreshSuggestions: false, applyAsResultQuery: false)
            return
        }

        let localResults = searchUseCase.localSuggestions(
            query: trimmedQuery,
            catalog: kindergartenRepo.kindergartens,
            userLocation: userLocation, index: kindergartenRepo.searchIndex
        )
        if let matchingKindercode = localResults.first?.kindercode {
            openKindergartenDetail(kindercode: matchingKindercode, recordRecents: false)
            return
        }

        guard remoteSearchService.isConfigured else {
            setSearchText(trimmedQuery, refreshSuggestions: false, applyAsResultQuery: true)
            return
        }

        setSearchText(trimmedQuery, refreshSuggestions: false, applyAsResultQuery: false)
        let origin = userLocation

        searchDeepLinkTask = Task { @MainActor [weak self] in
            guard let self else { return }

            let result = await self.remoteSearchService.suggestions(for: trimmedQuery, near: origin)
            guard !Task.isCancelled else { return }

            if let suggestion = result.suggestions.first {
                self.selectSearchSuggestion(suggestion, trigger: .deepLink)
            } else {
                self.setSearchText(trimmedQuery, refreshSuggestions: false, applyAsResultQuery: true)
                self.searchSuggestionMessage = result.message
            }
        }
    }

    private func trimmedSearchText(_ text: String) -> String {
        text.trimmingCharacters(in: .whitespacesAndNewlines)
    }

    private func dismissFirstLaunchIfNeeded() {
        guard isFirstLaunch else { return }
        completeFirstLaunch()
    }

    private func resolvedPermissionState(for error: Error) -> LocationPermissionState {
        if let error = error as? LocationServiceError {
            switch error {
            case .servicesDisabled: return .servicesDisabled
            case .authorizationDenied: return .denied
            case .authorizationRestricted: return .restricted
            case .unavailable, .unknown: break
            }
        }

        let providerState = locationProvider.permissionState()
        return providerState == .granted ? .transientFailure : providerState
    }
}
