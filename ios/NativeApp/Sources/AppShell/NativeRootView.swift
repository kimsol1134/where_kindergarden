import Foundation
import Domain
import Features
import Models
import Services
import SwiftUI

@MainActor
public struct NativeRootView: View {
    private static let shareProcess = UUID()
    @Environment(\.scenePhase) private var scenePhase
    @State private var router: AppRouter
    @State private var searchVM: SearchViewModel
    @State private var compareVM: CompareViewModel
    @State private var consultations: ConsultationStore
    @State private var savedVM: SavedViewModel
    @AppStorage("native.hasSeenOnboarding") private var hasSeenOnboarding = false

    private let configuration: NativeAppConfiguration

    public init(configuration config: NativeAppConfiguration = .live(bundle: .main),
                remoteSession: URLSession = .shared) {
        // The simulator harness can use the shipping view hierarchy and bundled data without network requests.
        let persistence = NativeAppPersistence(store: UserDefaults.standard)
        let bundledLoader = BundledJSONResourceLoader(bundle: .main)
        let remoteLoader = RemoteJSONLoader(session: remoteSession)

        // Repositories (shared instances)
        let kindergartenRepo = KindergartenRepository(
            remoteLoader: { try await remoteLoader.data(from: config.kindergartensRemoteURL) },
            localLoader: { try bundledLoader.data(named: config.kindergartensResourceName) },
            localManifest: { try bundledLoader.data(named: "freshness") },
            remoteManifest: {
                let root = config.kindergartensRemoteURL.deletingLastPathComponent()
                return try await remoteLoader.data(from: root.appendingPathComponent("freshness.json"))
            },
            cacheURL: FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)
                .first?.appendingPathComponent("catalog-v1.json")
        )
        let reviewRepo = ReviewRepository(
            cacheURL: FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)
                .first?.appendingPathComponent("reviews-v1.json"),
            remoteLoader: { try await remoteLoader.data(from: config.reviewsRemoteURL) },
            localLoader: { try bundledLoader.data(named: config.reviewsResourceName) }
        )
        let vacancyRepo = VacancyRepository(
            cacheURL: FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)
                .first?.appendingPathComponent("vacancy-v1.json"),
            remoteLoader: { try await remoteLoader.data(from: config.vacancyRemoteURL) },
            localLoader: { try bundledLoader.data(named: config.vacancyResourceName) }
        )
        let compareRepo = CompareRepository(persistence: persistence)
        let favoriteRepo = FavoriteRepository(persistence: persistence)
        let recentSearchRepo = RecentSearchRepository(persistence: persistence)

        // UseCases
        let searchUseCase = SearchUseCase()
        let compareUseCase = CompareUseCase()
        let fitReasonBuilder = FitReasonBuilder()

        // Services
        let locationProvider = CurrentLocationService()
        let remoteSearch = KakaoLocalSuggestionService(
            client: KakaoLocalAPIClient(apiKey: config.kakaoRESTAPIKey, session: remoteSession)
        )
        let analytics: any AnalyticsTracking = config.mixpanelToken != nil
            ? MixpanelAnalytics.shared
            : OSLogAnalytics()
        let history = ComparisonAttribution(defaults: config.mixpanelToken == nil ? nil : .standard)
        let router = AppRouter(comparisonHistory: history)
        // 검색·비교 두 경로가 같은 이력을 공유해야 세션당 한 번만 요청된다.
        let reviewPrompt = ReviewPromptCoordinator(
            prompter: StoreKitReviewPrompter(),
            store: persistence,
            analytics: analytics
        )

        // Store config for service init
        self.configuration = config

        // ViewModels
        _consultations = State(initialValue: ConsultationStore(analytics: analytics, comparisonHistory: history))
        _router = State(initialValue: router)
        _searchVM = State(initialValue: SearchViewModel(
            kindergartenRepo: kindergartenRepo,
            reviewRepo: reviewRepo,
            vacancyRepo: vacancyRepo,
            compareRepo: compareRepo,
            favoriteRepo: favoriteRepo,
            recentSearchRepo: recentSearchRepo,
            searchUseCase: searchUseCase,
            fitReasonBuilder: fitReasonBuilder,
            locationProvider: locationProvider,
            remoteSearchService: remoteSearch,
            analytics: analytics,
            router: router,
            persistence: persistence,
            configuration: config,
            reviewPrompt: reviewPrompt
        ))
        _compareVM = State(initialValue: CompareViewModel(
            compareRepo: compareRepo,
            kindergartenRepo: kindergartenRepo,
            reviewRepo: reviewRepo,
            vacancyRepo: vacancyRepo,
            compareUseCase: compareUseCase,
            analytics: analytics,
            router: router,
            configuration: config,
            reviewPrompt: reviewPrompt,
            shareTracker: ShareTracker(analytics: analytics, store: UserDefaults.standard, process: Self.shareProcess)
        ))
        _savedVM = State(initialValue: SavedViewModel(
            favoriteRepo: favoriteRepo,
            recentSearchRepo: recentSearchRepo,
            kindergartenRepo: kindergartenRepo,
            compareRepo: compareRepo,
            reviewRepo: reviewRepo,
            vacancyRepo: vacancyRepo,
            analytics: analytics,
            router: router
        ))
    }

    public var body: some View {
        ZStack {
            mistWhite
                .ignoresSafeArea()

            if hasSeenOnboarding {
                mainTabs
            } else {
                OnboardingOverlay {
                    hasSeenOnboarding = true
                    Task { await searchVM.centerOnCurrentLocation() }
                } onChooseArea: {
                    searchVM.focusSearchField()
                    hasSeenOnboarding = true
                } onSkip: {
                    searchVM.completeFirstLaunch()
                    hasSeenOnboarding = true
                }
            }
        }
        .task {
            async let services: Void = initializeServices()
            async let bootstrap: Void = searchVM.bootstrapIfNeeded()
            _ = await (services, bootstrap)
        }
        .task(id: scenePhase == .active ? searchVM.nextVacancyCheck : nil) {
            guard scenePhase == .active, let due = searchVM.nextVacancyCheck else { return }
            do { try await Task.sleep(for: .seconds(max(0, due.timeIntervalSinceNow))) }
            catch { return }
            guard !Task.isCancelled else { return }
            await searchVM.loadVacancy()
        }
        .onAppear {
            DeviceStability.shared.resume()
            #if canImport(UIKit)
            configureNativeTabBarAppearance()
            #endif
        }
        .onOpenURL { url in
            #if canImport(KakaoSDKShare)
            if url.scheme?.hasPrefix("kakao") == true {
                return
            }
            #endif
            if searchVM.applyDeepLink(url) { hasSeenOnboarding = true }
        }
        .onContinueUserActivity(NSUserActivityTypeBrowsingWeb) { userActivity in
            if let url = userActivity.webpageURL, searchVM.applyDeepLink(url) { hasSeenOnboarding = true }
        }
        .environment(consultations)
        .onReceive(NotificationCenter.default.publisher(for: .NSCalendarDayChanged)) { _ in
            router.comparisonHistory.prune()
            DeviceStability.shared.resume()
        }
        .tint(jadeDeep)
        .preferredColorScheme(.light)
        .toast(
            isPresented: Binding(
                get: { router.toast != nil },
                set: { if !$0 { router.dismissToast() } }
            ),
            message: router.toast?.message ?? "",
            icon: router.toast?.icon ?? "checkmark.circle.fill"
        )
        .sensoryFeedback(
            router.toast?.isWarning == true ? .warning : .success,
            trigger: router.toast?.id
        )
        .onChange(of: router.activeTab) { oldTab, newTab in
            searchVM.trackTabChanged(from: oldTab, to: newTab)
        }
    }

    private var mainTabs: some View {
        TabView(selection: $router.activeTab) {
            SearchHomeView(viewModel: searchVM)
                .tabItem {
                    Label("탐색", systemImage: "magnifyingglass")
                }
                .tag(NativeTab.search)

            CompareView(viewModel: compareVM, origin: searchVM.userLocation, originLabel: searchVM.locationLabel)
                .tabItem {
                    Label("비교", systemImage: "square.split.2x2")
                }
                .tag(NativeTab.compare)

            SavedView(viewModel: savedVM, origin: searchVM.userLocation) { recent in
                searchVM.restoreRecentSearch(recent)
            }
                .tabItem {
                    Label("찜한곳", systemImage: "heart")
                }
                .tag(NativeTab.saved)

            MoreView(viewModel: searchVM)
                .tabItem {
                    Label("더보기", systemImage: "ellipsis.circle")
                }
                .tag(NativeTab.more)
        }
    }

    private func initializeServices() async {
        #if canImport(KakaoSDKShare)
        if let appKey = configuration.kakaoAppKey {
            KakaoShareService.initializeSDK(appKey: appKey)
        }
        #endif
    }
}
