import Foundation
import Domain
import Models
import Services
import SwiftUI
#if canImport(UIKit)
import UIKit
#endif

public struct SearchHomeView: View {
    @Environment(\.scenePhase) private var scenePhase
    @Environment(\.accessibilityVoiceOverEnabled) private var voiceOver
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.dynamicTypeSize) private var typeSize
    @Environment(ConsultationStore.self) private var consultations
    @State private var listOverride: Bool?

    private var listOnly: Bool {
        listOverride ?? (typeSize.isAccessibilitySize || voiceOver)
    }
    var viewModel: SearchViewModel
    @State private var mapRuntimeMessage: String?
    @State private var isSearchPanelPresented = false
    @State private var resultsSheetAvailableHeight: CGFloat = 800
    @State private var selectedResultsDetent: SearchResultsSheetDetentKind = .peek
    @State private var liveSheetHeight: CGFloat = 0

    public init(viewModel: SearchViewModel) {
        self.viewModel = viewModel
    }

    private var sheetSelection: Binding<Kindergarten?> {
        Binding(
            get: { viewModel.selectedKindergarten },
            set: { selection in
                if selection == nil {
                    viewModel.dismissDetail()
                }
            }
        )
    }

    private var mapMarkers: [SearchMapMarker] {
        viewModel.results.map { kindergarten in
            SearchMapMarker(
                id: kindergarten.kindercode,
                title: kindergarten.name,
                coordinates: kindergarten.location,
                compareOrder: viewModel.compareOrder(for: kindergarten.kindercode)
            )
        }
    }

    private var trimmedSearchQuery: String {
        viewModel.resultQuery
    }

    private var hasSearchContext: Bool {
        viewModel.isCurrentLocationSearchActive
            || !viewModel.recentSearches.isEmpty
            || !trimmedSearchQuery.isEmpty
            || viewModel.hasActiveAdvancedFilters
    }

    private var isResultsSheetPresented: Bool {
        SearchResultsSheetPolicy.shouldPresentResultsSheet(
            isSearchPanelPresented: isSearchPanelPresented,
            isSearchTabSelected: viewModel.isSearchTabActive
        )
    }

    private func updateResultsDetent(_ detent: SearchResultsSheetDetentKind) {
        guard selectedResultsDetent != detent else {
            return
        }
        selectedResultsDetent = detent
    }

    private func preferredResultsDetentAfterSuggestionDismiss() -> SearchResultsSheetDetentKind {
        SearchResultsSheetPolicy.preferredDetentAfterSuggestionPanelDismiss(
            resultsCount: viewModel.results.count,
            hasSearchContext: hasSearchContext
        )
    }

    private var currentLocationFABVerticalOffset: CGFloat {
        guard isResultsSheetPresented else { return 0 }

        return detentHeights[selectedResultsDetent]
            ?? SearchResultsSheetPolicy.height(
                for: selectedResultsDetent,
                maximumDetentValue: resultsSheetAvailableHeight
            )
    }

    private var resultDegradedMessage: String? {
        if viewModel.reviewsError != nil {
            return "후기 정보를 불러오지 못했어요. 일부 정보가 비어 보일 수 있어요."
        }
        return nil
    }

    private var detentHeights: [SearchResultsSheetDetentKind: CGFloat] {
        Dictionary(uniqueKeysWithValues: SearchResultsSheetDetentKind.allCases.map { kind in
            (kind, SearchResultsSheetPolicy.height(for: kind, maximumDetentValue: resultsSheetAvailableHeight))
        })
    }

    private var resultSummaryText: String {
        if viewModel.isCatalogLoading && viewModel.results.isEmpty {
            return "유치원 알리미 공개 데이터를 불러오는 중이에요"
        }

        if viewModel.catalogError != nil {
            return "유치원 데이터를 다시 확인해 주세요"
        }

        if viewModel.results.isEmpty {
            if trimmedSearchQuery.isEmpty,
               !viewModel.isCurrentLocationSearchActive,
               viewModel.recentSearches.isEmpty,
               viewModel.locationError == nil {
                return "현재 위치나 주소를 확인하면 주변 유치원이 보여요"
            }

            return [
                "주변 유치원",
                "반경 \(Int(viewModel.filters.radiusKM))km",
                viewModel.filters.sort.label,
            ].joined(separator: " · ")
        }

        return [
            "반경 \(Int(viewModel.filters.radiusKM))km",
            viewModel.filters.sort.label,
        ].joined(separator: " · ")
    }

    private var currentLocationRecenterRequestID: Int {
        viewModel.currentLocationRecenterRequestID
    }

    private func primeCurrentDeviceLocationIfNeeded() async {
        guard viewModel.isSearchTabActive else { return }
        await viewModel.primeCurrentDeviceLocationIfAuthorized()
    }

    private func scheduleCurrentDeviceLocationPrimingIfNeeded() {
        Task { await primeCurrentDeviceLocationIfNeeded() }
    }

    private var searchChrome: some View {
        SearchChrome(
            viewModel: viewModel,
            isSuggestionPanelPresented: $isSearchPanelPresented,
            listOnly: listOnly,
            switchLayout: { listOverride = !listOnly }
        )
    }

    // A UIHostingController created by NativeBottomSheet has a separate
    // environment. Pass the existing store explicitly across that boundary.
    private var resultsContent: some View {
        SearchResultsSheetContainer(
            viewModel: viewModel, consultations: consultations, inline: listOnly,
            summaryText: resultSummaryText, degradedMessage: resultDegradedMessage,
            trimmedSearchQuery: trimmedSearchQuery
        )
    }

    @ViewBuilder private var searchSurface: some View {
        if listOnly {
            // One continuous scroll surface. Nothing requires dragging the map sheet.
            ScrollView {
                VStack(alignment: .leading, spacing: 12) {
                    searchChrome
                    if isResultsSheetPresented {
                        Button {
                            Task { await viewModel.recenterMapToCurrentLocation() }
                        } label: {
                            Label(viewModel.isLocatingCurrentPosition ? "위치 확인 중" : "현재 위치로 찾기",
                                  systemImage: "location.fill").frame(minHeight: 44)
                        }
                        .disabled(viewModel.isLocatingCurrentPosition)
                        .accessibilityIdentifier("search.locateInList")
                        .padding(.horizontal, 20)
                        resultsContent
                    }
                }
            }
            .background(mistWhite)
        } else {
            ZStack(alignment: .top) {
                KakaoSearchMapSurface(
                    appKey: viewModel.configuration.kakaoAppKey,
                    center: viewModel.userLocation,
                    currentLocation: viewModel.currentDeviceLocation,
                    markers: mapMarkers,
                    selectedKindergartenID: viewModel.selectedKindergarten?.kindercode ?? viewModel.highlightedMarkerID,
                    currentLocationRecenterRequestID: currentLocationRecenterRequestID,
                    runtimeMessage: $mapRuntimeMessage,
                    onAreaMoved: viewModel.mapDidMove(to:)
                ) { kindercode in
                    viewModel.highlightMarker(id: kindercode)
                    updateResultsDetent(.mid)
                }
                .ignoresSafeArea()

                if isSearchPanelPresented {
                    Color.black.opacity(0.08)
                        .ignoresSafeArea()
                        .contentShape(Rectangle())
                        .onTapGesture {
                            isSearchPanelPresented = false
                        }
                        .transition(.opacity)
                }
            }
            .overlay(alignment: .top) {
                VStack(spacing: 16) {
                    searchChrome
                    Spacer()
                }
            }
        }
    }

    public var body: some View {
        NavigationStack {
            searchSurface
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
            .background(
                GeometryReader { proxy in
                    mistWhite.ignoresSafeArea()
                        .onAppear { resultsSheetAvailableHeight = proxy.size.height }
                        .onChange(of: proxy.size.height) { _, height in
                            resultsSheetAvailableHeight = height
                        }
                }
            )
            .animation(reduceMotion ? nil : .spring(duration: 0.3, bounce: 0.12), value: isSearchPanelPresented)
            .task {
                viewModel.refreshLocationPermissionState()
                async let bootstrap: Void = viewModel.bootstrapIfNeeded()
                await primeCurrentDeviceLocationIfNeeded()
                updateResultsDetent(preferredResultsDetentAfterSuggestionDismiss())
                await bootstrap
            }
            .onChange(of: voiceOver) { _, enabled in
                if enabled { listOverride = nil }
            }
            .onChange(of: typeSize.isAccessibilitySize) { _, enabled in
                if enabled { listOverride = nil }
            }
            .onChange(of: scenePhase) { _, nextPhase in
                guard nextPhase == .active else { return }
                viewModel.refreshLocationPermissionState()
                scheduleCurrentDeviceLocationPrimingIfNeeded()
            }
            .onChange(of: viewModel.isSearchTabActive) { _, isActive in
                guard isActive else { return }
                scheduleCurrentDeviceLocationPrimingIfNeeded()
            }
            .onChange(of: isSearchPanelPresented) { _, presented in
                guard !presented else { return }
                updateResultsDetent(preferredResultsDetentAfterSuggestionDismiss())
            }
            .overlay(alignment: .bottom) {
                if !listOnly && isResultsSheetPresented {
                    NativeBottomSheet(
                        detents: detentHeights,
                        selectedDetent: $selectedResultsDetent,
                        currentHeight: $liveSheetHeight,
                        cornerRadius: SearchResultsSheetPolicy.cornerRadius
                    ) {
                        resultsContent
                    }
                    .transition(.move(edge: .bottom).combined(with: .opacity))
                }
            }
            .overlay(alignment: .bottom) {
                if !listOnly && !isSearchPanelPresented && viewModel.pendingMapCenter != nil && selectedResultsDetent != .expanded {
                    Button {
                        viewModel.searchThisArea()
                        updateResultsDetent(.mid)
                    } label: {
                        Label("이 지역 검색", systemImage: "magnifyingglass")
                            .font(.subheadline.bold()).frame(minHeight: 44).padding(.horizontal, 16)
                            .foregroundStyle(.white).background(jadeDeep, in: Capsule())
                    }
                    .shadow(color: .black.opacity(0.13), radius: 6, y: 2)
                    .accessibilityIdentifier("search.mapArea")
                    .padding(.bottom, 14).offset(y: -liveSheetHeight)
                }
            }
            .overlay(alignment: .bottomTrailing) {
                if !listOnly && !isSearchPanelPresented {
                    SearchCurrentLocationFAB(isLoading: viewModel.isLocatingCurrentPosition && viewModel.currentDeviceLocation == nil) {
                        Task { await viewModel.recenterMapToCurrentLocation() }
                    }
                    .padding(.trailing, 16)
                    .padding(.bottom, 16)
                    .offset(y: -liveSheetHeight)
                }
            }
            .comparisonControls(viewModel.comparisonActions, active: viewModel.selectedKindergarten == nil)
            .fullScreenCover(item: sheetSelection, onDismiss: viewModel.detailDidDismiss) { kindergarten in
                NavigationStack {
                    viewModel.makeDetailSheet(for: kindergarten)
                        .comparisonControls(viewModel.comparisonActions)
                        .toast(
                            isPresented: Binding(get: { viewModel.toast != nil }, set: { if !$0 { viewModel.dismissToast() } }),
                            message: viewModel.toast?.message ?? "",
                            icon: viewModel.toast?.icon ?? "checkmark.circle.fill"
                        )
                }
            }
        }
        .navigationTitle("탐색")
        .toolbar(.hidden, for: .navigationBar)
    }
}

private struct SearchCurrentLocationFAB: View {
    let isLoading: Bool
    let action: () -> Void
    private let visualDiameter: CGFloat = 42
    private let tapTargetDiameter: CGFloat = 48

    var body: some View {
        Button(action: action) {
            ZStack {
                Circle()
                    .fill(.white)
                    .overlay(
                        Circle()
                            .stroke(Color.gray.opacity(0.15), lineWidth: 0.5)
                    )

                if isLoading {
                    ProgressView()
                        .progressViewStyle(.circular)
                        .tint(jadeDeep)
                        .controlSize(.small)
                } else {
                    NaverStyleCurrentLocationGlyph(color: jadeDeep)
                        .frame(width: 16, height: 16)
                }
            }
            .frame(width: visualDiameter, height: visualDiameter)
            .shadow(color: inkBlack.opacity(0.18), radius: 6, y: 3)
            .frame(width: tapTargetDiameter, height: tapTargetDiameter)
            .contentShape(Circle())
        }
        .buttonStyle(.plain)
        .accessibilityIdentifier("search.currentLocationFAB")
        .accessibilityLabel("현재 위치로 지도 이동")
    }
}

private struct NaverStyleCurrentLocationGlyph: View {
    let color: Color

    var body: some View {
        GeometryReader { proxy in
            let size = min(proxy.size.width, proxy.size.height)
            let center = CGPoint(x: size / 2, y: size / 2)
            let outerRadius = size * 0.46
            let ringRadius = size * 0.29
            let innerRadius = size * 0.34
            let lineWidth = max(1.5, size * 0.095)

            ZStack {
                Path { path in
                    path.move(to: CGPoint(x: center.x, y: center.y - outerRadius))
                    path.addLine(to: CGPoint(x: center.x, y: center.y - innerRadius))

                    path.move(to: CGPoint(x: center.x + innerRadius, y: center.y))
                    path.addLine(to: CGPoint(x: center.x + outerRadius, y: center.y))

                    path.move(to: CGPoint(x: center.x, y: center.y + innerRadius))
                    path.addLine(to: CGPoint(x: center.x, y: center.y + outerRadius))

                    path.move(to: CGPoint(x: center.x - outerRadius, y: center.y))
                    path.addLine(to: CGPoint(x: center.x - innerRadius, y: center.y))
                }
                .stroke(
                    color,
                    style: StrokeStyle(lineWidth: lineWidth, lineCap: .round)
                )

                Circle()
                    .stroke(color, lineWidth: lineWidth)
                    .frame(width: ringRadius * 2, height: ringRadius * 2)
            }
            .frame(width: proxy.size.width, height: proxy.size.height)
        }
    }
}

private struct BottomFadeMask: View {
    var body: some View {
        VStack(spacing: 0) {
            Color.black
            LinearGradient(colors: [.black, .clear], startPoint: .top, endPoint: .bottom)
                .frame(height: 32)
        }
    }
}

/// Only the map sheet owns a vertical scroll view. List mode uses the parent scroll view.
private struct SearchContentScroll<Content: View>: View {
    let inline: Bool
    @ViewBuilder let content: () -> Content
    @ViewBuilder var body: some View {
        if inline { content() }
        else { ScrollView { content() } }
    }
}

private struct SearchChrome: View {
    var viewModel: SearchViewModel
    @Binding var isSuggestionPanelPresented: Bool
    let listOnly: Bool
    let switchLayout: () -> Void
    @FocusState private var isSearchFieldFocused: Bool
    @State private var isAdvancedFilterPresented = false

    private var trimmedSearchText: String {
        viewModel.searchText.trimmingCharacters(in: .whitespacesAndNewlines)
    }

    private var searchPlaceholder: String {
        viewModel.configuration.hasKakaoRESTAPIKey
            ? "유치원 이름, 동네, 장소로 검색"
            : "유치원 이름이나 동네 이름으로 검색"
    }

    private var shouldShowSuggestionPanel: Bool {
        isSearchFieldFocused
    }

    private var hasSuggestionContent: Bool {
        isSearchFieldFocused
            || !viewModel.recentSearchSuggestions.isEmpty
            || !viewModel.localSearchSuggestions.isEmpty
            || !viewModel.remoteSearchSuggestions.isEmpty
            || viewModel.isSearchSuggestionsLoading
    }

    private var advancedFilterChipLabel: String {
        let count = viewModel.activeAdvancedFilterCount
        return count > 0 ? "필터 +\(count)" : "필터"
    }

    private var activeLens: SearchLens? {
        viewModel.activeSearchLens
    }

    private var primaryLenses: [SearchLens] {
        [.vacancy, .publicOnly, .privateOnly, .bus, .afterSchool]
    }



    var body: some View {
        VStack(spacing: 10) {
            VStack(spacing: 0) {
                HStack(spacing: 6) {
                    Image(systemName: "magnifyingglass")
                        .font(.system(size: 15, weight: .medium))
                        .foregroundStyle(slateSoft)

                    TextField(
                        searchPlaceholder,
                        text: Binding(
                            get: { viewModel.searchText },
                            set: { text in
                                if isSearchFieldFocused { viewModel.updateSearchText(text) }
                            }
                        )
                    )
                    .accessibilityIdentifier("search.queryField")
                    .focused($isSearchFieldFocused)
                    .textFieldStyle(.plain)
                    .font(.body)
                    .foregroundStyle(inkBlack)
                    .submitLabel(.search)
                    .onSubmit {
                        isSearchFieldFocused = false
                        isSuggestionPanelPresented = false
                        viewModel.submitSearch()
                    }

                    if !isSearchFieldFocused {
                        Button(action: switchLayout) {
                            Image(systemName: listOnly ? "map" : "list.bullet").frame(width: 44, height: 44)
                        }
                        .accessibilityIdentifier("search.switchLayout")
                        .accessibilityLabel(listOnly ? "지도와 목록 함께 보기" : "목록만 보기")
                    } else if listOnly {
                        Button("닫기") { isSearchFieldFocused = false }.frame(minWidth: 44, minHeight: 44)
                    }
                    if !viewModel.searchText.isEmpty {
                        Button {
                            viewModel.clearSearchText()
                        } label: {
                            Image(systemName: "xmark.circle.fill")
                                .font(.body)
                                .foregroundStyle(slateBlue.opacity(0.5))
                                .frame(width: 44, height: 44)
                                .contentShape(Circle())
                        }
                        .accessibilityIdentifier("search.clearQuery")
                        .accessibilityLabel("검색어 지우기")
                    }
                }
                .padding(.horizontal, 12)
                .padding(.vertical, 10)

                if shouldShowSuggestionPanel && hasSuggestionContent {
                    Divider()
                        .overlay(lineSoft)
                        .padding(.horizontal, 18)
                        .padding(.top, 14)

                    SearchContentScroll(inline: listOnly) {
                        SearchSuggestionPanel(
                            searchText: trimmedSearchText,
                            recentSuggestions: viewModel.recentSearchSuggestions,
                            localSuggestions: viewModel.localSearchSuggestions,
                            remoteSuggestions: viewModel.remoteSearchSuggestions,
                            isLoading: viewModel.isSearchSuggestionsLoading,
                            message: viewModel.searchSuggestionMessage,
                            onClearRecentSearches: viewModel.clearRecentSearches
                        ) { suggestion in
                            isSearchFieldFocused = false
                            viewModel.selectSearchSuggestion(suggestion)
                        }
                        .padding(.horizontal, 18)
                        .padding(.vertical, 18)
                    }
                    .mask { if listOnly { Color.black } else { BottomFadeMask() } }
                    .frame(maxHeight: .infinity)
                }
            }
            .padding(.horizontal, 12)
            .padding(.vertical, 6)
            .solidPanel(cornerRadius: CornerRadius.xlarge, tint: paperWhite.opacity(0.98))
            .shadow(color: inkBlack.opacity(0.04), radius: 4, y: 2)
            .onChange(of: isSearchFieldFocused) { _, isFocused in
                if isFocused { viewModel.searchFieldDidFocus() }
                isSuggestionPanelPresented = isFocused
            }
            .onChange(of: isSuggestionPanelPresented) { _, isPresented in
                if !isPresented, isSearchFieldFocused {
                    isSearchFieldFocused = false
                }
            }
            .onChange(of: viewModel.shouldFocusSearchField, initial: true) { _, shouldFocus in
                if shouldFocus {
                    isSearchFieldFocused = true
                    viewModel.shouldFocusSearchField = false
                }
            }

            if !shouldShowSuggestionPanel {
                let areaLayout = listOnly ? AnyLayout(VStackLayout(alignment: .leading, spacing: 4))
                    : AnyLayout(HStackLayout(spacing: 8))
                areaLayout {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(viewModel.displayArea)
                            .font(viewModel.emphasizeArea ? Font.subheadline.bold() : Font.caption)
                            .lineLimit(listOnly ? nil : 1)
                        let count = viewModel.isCatalogLoading ? "확인 중" : "\(viewModel.results.count)곳"
                        let expansion = viewModel.areaWasExpanded ? " · 자동 확대" : ""
                        Text("반경 \(Int(viewModel.filters.radiusKM))km · \(count)\(expansion)")
                            .font(.caption).foregroundStyle(slateBlue)
                    }
                    .accessibilityElement(children: .combine)
                    .accessibilityIdentifier("search.areaSummary")
                    .onAppear(perform: viewModel.areaWasPresented)
                    if !listOnly { Spacer(minLength: 0) }
                    Button(action: viewModel.chooseDifferentArea) {
                        Label("다른 동네 찾기", systemImage: "location.magnifyingglass")
                            .font(.subheadline.weight(.semibold)).frame(minHeight: 44)
                    }.foregroundStyle(jadeDeep).accessibilityIdentifier("search.chooseArea")
                }
                .padding(.horizontal, 14).padding(.vertical, 3)
                .solidPanel(cornerRadius: CornerRadius.medium)

                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 10) {
                        Button {
                            viewModel.startScheduleSearch()
                        } label: {
                            Label("우리 집 시간으로 찾기", systemImage: "clock")
                                .onAppear(perform: viewModel.trackScheduleEntry)
                                .font(.subheadline.weight(.semibold))
                                .padding(.horizontal, 12).padding(.vertical, 9)
                                .background(paperWhite, in: Capsule())
                        }
                        .tint(jadeDeep)
                        .accessibilityIdentifier("schedule.open")
                        Button { isAdvancedFilterPresented = true } label: {
                            FilterChip(label: advancedFilterChipLabel, isActive: viewModel.activeAdvancedFilterCount > 0)
                        }.buttonStyle(.plain)
                        Menu {
                            ForEach(SortOption.allCases, id: \.self) { option in
                                Button(option.label) {
                                    viewModel.updateSort(to: option)
                                }
                            }
                        } label: {
                            FilterChip(label: viewModel.filters.sort.label, isActive: true, variant: .selector)
                        }
                        .sensoryFeedback(.selection, trigger: viewModel.filters.sort)

                        ForEach(primaryLenses, id: \.self) { lens in
                            SearchLensChip(
                                lens: lens,
                                isActive: activeLens == lens
                            ) {
                                viewModel.applySearchLens(lens)
                            }
                        }

                        Menu {
                            ForEach(SearchViewModel.radiusOptions, id: \.self) { radius in
                                Button("반경 \(Int(radius))km") {
                                    viewModel.updateRadius(to: radius)
                                }
                            }
                        } label: {
                            FilterChip(label: "반경 \(Int(viewModel.filters.radiusKM))km", isActive: true, variant: .selector)
                        }
                        .sensoryFeedback(.selection, trigger: viewModel.filters.radiusKM)

                    }
                    .padding(.horizontal, 2)
                }
            }
        }
        .padding(.horizontal, 20)
        .fullScreenCover(isPresented: Binding(get: { viewModel.showsSchedulePlanner }, set: { viewModel.showsSchedulePlanner = $0 })) { SchedulePlanner(viewModel: viewModel) }
        .sheet(isPresented: Binding(get: { viewModel.showsAreaPicker }, set: { viewModel.showsAreaPicker = $0 })) {
            SchedulePlacePicker(viewModel: viewModel, center: viewModel.userLocation,
                                allowsCorrection: viewModel.canReportAreaCorrection, onSelect: viewModel.changeAreaKeepingQuery)
        }
        .sheet(isPresented: $isAdvancedFilterPresented) {
            AdvancedFilterSheet(viewModel: viewModel)
                .presentationDetents([.medium, .large])
        }
    }
}

private struct SearchSuggestionPanel: View {
    let searchText: String
    let recentSuggestions: [SearchSuggestion]
    let localSuggestions: [SearchSuggestion]
    let remoteSuggestions: [SearchSuggestion]
    let isLoading: Bool
    let message: String?
    let onClearRecentSearches: () -> Void
    let onSelect: (SearchSuggestion) -> Void

    private var shouldShowEmptyState: Bool {
        !searchText.isEmpty
            && localSuggestions.isEmpty
            && remoteSuggestions.isEmpty
            && !isLoading
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            if searchText.isEmpty {
                if recentSuggestions.isEmpty {
                    VStack(alignment: .leading, spacing: 10) {
                        Text("이렇게 검색해 보세요")
                            .font(.caption.weight(.heavy))
                            .foregroundStyle(slateSoft)
                            .textCase(.uppercase)

                        VStack(alignment: .leading, spacing: 8) {
                            SearchHintRow(icon: "mappin.and.ellipse", text: "강남구, 분당 등 동네 이름")
                            SearchHintRow(icon: "teddybear.fill", text: "유치원 이름 (예: 해나루유치원)")
                            SearchHintRow(icon: "sparkle.magnifyingglass", text: "장소 이름 (예: 코엑스 근처)")
                        }
                    }
                } else {
                    VStack(alignment: .leading, spacing: 10) {
                        HStack {
                            Text("최근 검색")
                                .font(.caption.weight(.semibold))
                                .foregroundStyle(.secondary)
                            Spacer()
                            Button("전체 삭제", role: .destructive, action: onClearRecentSearches)
                                .font(.caption.weight(.semibold))
                                .buttonStyle(.plain)
                        }

                        VStack(spacing: 10) {
                            ForEach(recentSuggestions) { suggestion in
                                Button {
                                    onSelect(suggestion)
                                } label: {
                                    SearchSuggestionRow(suggestion: suggestion)
                                }
                                .buttonStyle(.plain)
                            }
                        }
                    }
                }
            } else {
                if !localSuggestions.isEmpty {
                    SearchSuggestionSection(
                        title: "유치원 이름·주소 \(localSuggestions.count)건",
                        suggestions: localSuggestions,
                        onSelect: onSelect
                    )
                }

                if !remoteSuggestions.isEmpty {
                    SearchSuggestionSection(
                        title: "주소·장소 \(remoteSuggestions.count)건",
                        suggestions: remoteSuggestions,
                        onSelect: onSelect
                    )
                }

                if isLoading {
                    HStack(spacing: 8) {
                        ProgressView()
                            .controlSize(.small)
                        Text("추천 결과를 찾는 중")
                            .font(.footnote)
                            .foregroundStyle(.secondary)
                    }
                }

                if shouldShowEmptyState {
                    Text(searchText.count < 2 ? "두 글자 이상 입력해 주세요." : message ?? "입력한 내용과 맞는 결과가 없어요.")
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                }
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

private struct SearchSuggestionSection: View {
    let title: String
    let suggestions: [SearchSuggestion]
    let onSelect: (SearchSuggestion) -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(title)
                .font(.caption.weight(.heavy))
                .foregroundStyle(slateSoft)
                .textCase(.uppercase)

            VStack(spacing: 10) {
                ForEach(suggestions) { suggestion in
                    Button {
                        onSelect(suggestion)
                    } label: {
                        SearchSuggestionRow(suggestion: suggestion)
                    }
                    .buttonStyle(.plain)
                }
            }
        }
    }
}

private struct SearchSuggestionRow: View {
    let suggestion: SearchSuggestion

    private var badgeLabel: String {
        switch suggestion.kind {
        case .recent:
            return "최근"
        case .kindergarten:
            return "유치원"
        case .address:
            return "주소"
        case .place:
            return "장소"
        }
    }

    var body: some View {
        HStack(spacing: 12) {
            VStack(alignment: .leading, spacing: 4) {
                Text(suggestion.title)
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(inkBlack)
                    .lineLimit(1)

                if let subtitle = suggestion.subtitle, !subtitle.isEmpty {
                    Text(subtitle)
                        .font(.caption)
                        .foregroundStyle(slateBlue)
                        .lineLimit(2)
                }
                if let distance = suggestion.distanceKM {
                    let label = String(format: "%.1fkm", distance)
                    Text(suggestion.outsideRadius
                         ? "현재 반경 밖 · 직선 \(label) · 선택하면 기준 위치가 바뀌어요"
                         : "기준 위치에서 직선 \(label)")
                        .font(.caption.weight(.medium)).foregroundStyle(jadeDeep)
                        .fixedSize(horizontal: false, vertical: true)
                }
            }

            Spacer(minLength: 12)

            NativeBadge(badgeLabel, tone: suggestion.kind == .place ? .sun : .jade)
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .solidPanel(cornerRadius: CornerRadius.medium, tint: paperWhite.opacity(0.88))
    }
}

private struct SearchHintRow: View {
    let icon: String
    let text: String

    var body: some View {
        HStack(spacing: 10) {
            Image(systemName: icon)
                .font(.caption.weight(.bold))
                .foregroundStyle(jadeDeep)
                .frame(width: 20)
            Text(text)
                .font(.subheadline)
                .foregroundStyle(slateBlue)
        }
    }
}

private struct SearchResultsSheetContainer: View {
    var viewModel: SearchViewModel
    let consultations: ConsultationStore
    let inline: Bool
    let summaryText: String
    let degradedMessage: String?
    let trimmedSearchQuery: String

    private var topContentInset: CGFloat {
        viewModel.compareSelectionIDs.isEmpty ? 18 : 10
    }

    var body: some View {
        VStack(spacing: 0) {
            CompareFloatingBar(viewModel: viewModel, consultations: consultations)

            ResultSheet(
                viewModel: viewModel, inline: inline,
                summaryText: summaryText,
                degradedMessage: degradedMessage,
                trimmedSearchQuery: trimmedSearchQuery
            )
        }
        .padding(.top, topContentInset)
    }
}

private struct ResultSheet: View {
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    var viewModel: SearchViewModel
    let inline: Bool
    let summaryText: String
    let degradedMessage: String?
    let trimmedSearchQuery: String

    private var results: [Kindergarten] { viewModel.results }
    private var isLoading: Bool { viewModel.isCatalogLoading }
    private var comparedIDs: Set<String> { Set(viewModel.compareSelectionIDs) }
    private var favoriteIDs: Set<String> { Set(viewModel.favorites.map(\.kindercode)) }
    private var recentSearchPreview: [RecentSearch] { Array(viewModel.recentSearches.prefix(3)) }

    private var sectionTitle: String {
        guard !results.isEmpty else {
            switch viewModel.searchHomePresentationState {
            case .firstVisit:
                return "내 위치나 동네 이름으로 시작해 보세요"
            case .permissionRecovery:
                return "검색 시작하기"
            case .normal:
                return "검색 결과"
            }
        }
        if let lens = viewModel.activeSearchLens {
            return "\(viewModel.displayArea) 근처 \(lens.label) \(results.count)곳"
        }
        return "\(viewModel.displayArea) 근처 \(results.count)곳"
    }

    @ViewBuilder
    private var emptyContent: some View {
        if isLoading && results.isEmpty {
            VStack(spacing: 12) {
                SkeletonCard()
                SkeletonCard()
                SkeletonCard()
            }
        } else if viewModel.catalogError != nil {
            EmptyStateView(
                icon: "exclamationmark.triangle",
                title: "정보를 불러오지 못했어요",
                message: "잠시 후 다시 시도해 주세요.",
                ctaLabel: "다시 불러오기",
                ctaAction: { Task { await viewModel.loadCatalog() } }
            )
        } else if results.isEmpty && trimmedSearchQuery.isEmpty && !viewModel.hasActiveAdvancedFilters && viewModel.catalogError == nil {
            if viewModel.searchHomePresentationState == .firstVisit {
                EmptyStateView(
                    icon: "sparkles",
                    title: "내 위치나 동네 이름으로 시작해 보세요",
                    message: "위에서 현재 위치를 선택하거나 기관명으로 검색할 수 있어요.",
                    ctaLabel: "내 위치로 찾기",
                    ctaAction: { Task { await viewModel.centerOnCurrentLocation() } },
                    secondaryCTALabel: "동네 이름으로 검색",
                    secondaryCTAAction: { viewModel.focusSearchField() }
                )
            } else if viewModel.searchHomePresentationState == .permissionRecovery && viewModel.recentSearches.isEmpty {
                EmptyStateView(
                    icon: "location.slash",
                    title: "위치 없이도 검색할 수 있어요",
                    message: "동네 이름이나 기관명으로 원하는 유치원을 찾아보세요.",
                    ctaLabel: "동네 직접 선택",
                    ctaAction: { viewModel.focusSearchField() },
                    secondaryCTALabel: viewModel.shouldShowLocationSettingsCTA ? "위치 권한 설정 열기" : nil,
                    secondaryCTAAction: {
                        #if canImport(UIKit)
                        if let settingsURL = URL(string: UIApplication.openSettingsURLString) {
                            UIApplication.shared.open(settingsURL)
                        }
                        #endif
                    }
                )
            } else if viewModel.isCurrentLocationSearchActive || !viewModel.recentSearches.isEmpty {
                let canExpand = viewModel.nextRadius > viewModel.filters.radiusKM
                EmptyStateView(
                    icon: "map",
                    title: "이 근처에서는 찾지 못했어요",
                    message: viewModel.nextRadiusResultCount > 0
                        ? "반경 \(Int(viewModel.nextRadius))km로 넓히면 \(viewModel.nextRadiusResultCount)곳이 있어요."
                        : (canExpand ? "범위를 넓혀서 다시 찾아보세요." : "다른 동네에서 찾아보세요."),
                    ctaLabel: canExpand ? "범위 넓히기" : "동네 직접 선택",
                    ctaAction: {
                        if canExpand { viewModel.updateRadius(to: viewModel.nextRadius) }
                        else { viewModel.focusSearchField() }
                    }
                )
            } else {
                EmptyStateView(
                    icon: "magnifyingglass",
                    title: "유치원을 찾아보세요",
                    message: "현재 위치나 동네 이름으로 바로 찾을 수 있어요.",
                    ctaLabel: "내 위치로 찾기",
                    ctaAction: { Task { await viewModel.centerOnCurrentLocation() } }
                )
            }
        } else if results.isEmpty {
            VStack(alignment: .leading, spacing: 14) {
                Text(trimmedSearchQuery.isEmpty
                     ? "선택한 조건을 모두 만족하는 곳이 없어요."
                     : "이 근처에 ‘\(trimmedSearchQuery)’ 검색 결과가 없어요.")
                    .font(.headline).fixedSize(horizontal: false, vertical: true)
                filterRecovery
                let count = viewModel.nextRadiusResultCount
                if count > 0 {
                    Button("반경 \(Int(viewModel.nextRadius))km로 넓히면 \(count)곳") {
                        viewModel.updateRadius(to: viewModel.nextRadius)
                    }
                    .buttonStyle(.bordered)
                }
                if !viewModel.outsideMatches.isEmpty {
                    Text("전국 이름·주소 일치 · 선택한 필터는 그대로 유지돼요.")
                        .font(.footnote).foregroundStyle(slateBlue)
                    ForEach(viewModel.outsideMatches) { suggestion in
                        Button {
                            viewModel.selectSearchSuggestion(suggestion)
                        } label: {
                            SearchSuggestionRow(suggestion: suggestion)
                        }
                        .buttonStyle(.plain)
                    }
                }
                Button("조건을 유지하고 다른 동네 찾기", action: viewModel.chooseDifferentArea)
                    .frame(minHeight: 44)
                if !trimmedSearchQuery.isEmpty {
                    Button("검색어 수정", action: viewModel.focusSearchField).frame(minHeight: 44)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading).padding(.top, 8)
        }
    }

    @ViewBuilder
    private var filterRecovery: some View {
        if !viewModel.filterRelaxations.isEmpty || viewModel.canUndoFilterChange {
            ScrollView(.horizontal, showsIndicators: false) {
                HStack {
                    if viewModel.canUndoFilterChange {
                        Button(action: viewModel.undoFilterChange) {
                            Label("조건 되돌리기", systemImage: "arrow.uturn.backward")
                        }
                        .accessibilityIdentifier("search.undoFilter")
                    }
                    ForEach(viewModel.filterRelaxations) { choice in
                        Button("\(choice.label) 해제 시 \(choice.count)곳") {
                            viewModel.relaxFilter(choice)
                        }
                        .accessibilityIdentifier("search.relax.\(choice.id)")
                    }
                }
                .font(.subheadline).buttonStyle(.bordered).tint(jadeDeep)
            }
        }
    }

    var body: some View {
        VStack(spacing: 12) {
            HStack(alignment: .top) {
                VStack(alignment: .leading, spacing: 4) {
                    Text(sectionTitle)
                        .font(.title3.weight(.bold)).lineLimit(inline ? nil : 2)
                        .accessibilityAddTraits(.isHeader)
                        .foregroundStyle(inkBlack)
                    Text(summaryText)
                        .font(.footnote)
                        .foregroundStyle(slateBlue)
                        .accessibilityIdentifier("search.resultCountLabel")
                        .onChange(of: viewModel.canPresentResults && viewModel.isSearchTabActive, initial: true) { _, ready in
                            if ready { viewModel.resultsPresented() }
                        }
                }
                Spacer()
            }
            .fixedSize(horizontal: false, vertical: true)
            .layoutPriority(2)

            if viewModel.locationError != nil && !results.isEmpty {
                InlineNotice(message: "현재 위치를 확인할 수 없어 \(viewModel.locationLabel) 기준으로 표시해요.",
                             actionLabel: "동네 선택", action: viewModel.focusSearchField)
            }
            if let degradedMessage {
                InlineNotice(message: degradedMessage)
                    .layoutPriority(1)
            }

            if results.isEmpty {
                SearchContentScroll(inline: inline) {
                    if trimmedSearchQuery.isEmpty && !viewModel.hasActiveAdvancedFilters { filterRecovery }
                    emptyContent
                }
                .frame(maxHeight: .infinity, alignment: .top)
            } else {
                ScrollViewReader { proxy in
                    SearchContentScroll(inline: inline) {
                        VStack(alignment: .leading, spacing: 12) {
                            filterRecovery
                            if viewModel.catalogRefreshFailed || viewModel.catalogNeedsUpdate {
                                let last = PublicDataManifest.dateLabel(viewModel.manifest?.catalog?.checkedAt)
                                Text("유치원알리미 · \(last) 확인 · 이전 자료 포함. 더보기에서 다시 확인할 수 있어요.")
                                    .font(.footnote).foregroundStyle(slateBlue)
                            }
                            if !recentSearchPreview.isEmpty {
                                RecentSearchSummaryStrip(searches: recentSearchPreview) { search in
                                    viewModel.restoreRecentSearch(search)
                                }
                            }

                            LazyVStack(spacing: 12) {
                                ForEach(Array(results.enumerated()), id: \.element.kindercode) { index, kindergarten in
                                    SearchResultCard(
                                        kindergarten: kindergarten,
                                        isHighlighted: viewModel.highlightedMarkerID == kindergarten.kindercode,
                                        isCompared: comparedIDs.contains(kindergarten.kindercode),
                                        isFavorite: favoriteIDs.contains(kindergarten.kindercode),
                                        vacancyCount: viewModel.vacancyCount(for: kindergarten.kindercode),
                                        reviewCount: viewModel.reviews(for: kindergarten.kindercode).count,
                                        onTap: {
                                            viewModel.select(
                                                kindergarten: kindergarten,
                                                source: viewModel.highlightedMarkerID == kindergarten.kindercode ? "map_marker" : "result_card",
                                                rankPosition: index + 1
                                            )
                                        },
                                        onToggleCompare: { viewModel.toggleCompare(for: kindergarten, source: "result_card") },
                                        onToggleFavorite: { viewModel.toggleFavorite(for: kindergarten, source: "result_card") }
                                    )
                                    .id(kindergarten.kindercode)
                                }
                            }
                        }
                        .padding(.bottom, 8)
                    }
                    .onChange(of: viewModel.highlightedMarkerID, initial: true) { _, id in
                        guard !inline, let id else { return }
                        withAnimation(reduceMotion ? nil : .default) { proxy.scrollTo(id, anchor: .top) }
                    }
                }
                .frame(maxHeight: .infinity, alignment: .top)
            }
        }
        .padding(.horizontal, 20)
        .padding(.bottom, 12)
    }
}

private struct SearchResultCard: View {
    @Environment(\.dynamicTypeSize) private var typeSize
    let kindergarten: Kindergarten
    let isHighlighted: Bool
    let isCompared: Bool
    let isFavorite: Bool
    let vacancyCount: Int
    let reviewCount: Int
    let onTap: () -> Void
    let onToggleCompare: () -> Void
    let onToggleFavorite: () -> Void

    @ScaledMetric(relativeTo: .body) private var cardPadding: CGFloat = 16

    private var closeTimeText: String {
        guard let hours = SchoolHours(disclosed: kindergarten.operationHours) else { return "종료 시각 확인 필요" }
        return "공시 종료 " + SchoolHours.clock(hours.end)
    }

    private var busText: String {
        "통학차량 " + kindergarten.busLabel
    }

    private var distanceText: String {
        kindergarten.distance >= 0 ? String(format: "%.1fkm", kindergarten.distance) : "거리 확인 전"
    }

    var body: some View {
        let layout = typeSize.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 6))
            : AnyLayout(HStackLayout(alignment: .top, spacing: 8))
        layout {
            Button(action: onTap) {
                VStack(alignment: .leading, spacing: 7) {
                    if isHighlighted {
                        Label("지도에서 선택", systemImage: "mappin.circle.fill").font(.caption.bold()).foregroundStyle(jadeDeep)
                    }
                    Text(kindergarten.name).font(.headline).foregroundStyle(inkBlack)
                    Text("\(kindergarten.type.label) · 직선 \(distanceText)")
                        .font(.subheadline).foregroundStyle(slateBlue)
                    Label(closeTimeText, systemImage: "clock")
                        .font(.subheadline).monospacedDigit().foregroundStyle(inkBlack)
                    Label(busText, systemImage: "bus")
                        .font(.subheadline).foregroundStyle(inkBlack)
                    if reviewCount > 0 || vacancyCount > 0 {
                        Text([reviewCount > 0 ? "후기 \(reviewCount)건" : nil,
                              vacancyCount > 0 ? "공식 결원 \(vacancyCount)명" : nil]
                            .compactMap { $0 }.joined(separator: " · "))
                            .font(.caption).foregroundStyle(slateSoft)
                    }
                }
                .frame(maxWidth: .infinity, minHeight: 66, alignment: .leading)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel("\(kindergarten.name), \(kindergarten.type.label), 직선거리 \(distanceText), \(closeTimeText), \(busText). 상세 보기")
            .accessibilityIdentifier("search.school.\(kindergarten.kindercode)")
            VStack(alignment: .trailing, spacing: 2) {
                Button(action: onToggleFavorite) {
                    Image(systemName: isFavorite ? "heart.fill" : "heart")
                        .frame(width: 44, height: 44)
                }
                .accessibilityLabel("\(kindergarten.name) \(isFavorite ? "찜 취소" : "찜하기")")
                .accessibilityValue(isFavorite ? "찜한 원" : "찜하지 않은 원")
                Button(action: onToggleCompare) {
                    Label(isCompared ? "담김" : "비교 담기", systemImage: isCompared ? "checkmark" : "plus")
                        .font(.caption.bold()).padding(.horizontal, 9).padding(.vertical, 6)
                        .background(mistWhite, in: Capsule()).frame(minHeight: 44)
                }
                .accessibilityIdentifier("search.compareToggle.\(kindergarten.kindercode)")
                .accessibilityLabel("\(kindergarten.name) \(isCompared ? "비교에서 빼기" : "비교에 담기")")
                .accessibilityValue(isCompared ? "비교에 담김" : "비교에 없음")
            }.buttonStyle(.plain).foregroundStyle(jadeDeep)
        }.padding(min(cardPadding, 24)).solidPanel()
        .accessibilityElement(children: .contain)
        .overlay {
            if isHighlighted {
                RoundedRectangle(cornerRadius: CornerRadius.large).stroke(jadeDeep, lineWidth: 2)
                    .allowsHitTesting(false)
            }
        }
    }
}

private struct RecentSearchSummaryStrip: View {
    let searches: [RecentSearch]
    let onSelect: (RecentSearch) -> Void

    private func iconName(for search: RecentSearch) -> String {
        switch search.searchType {
        case .currentLocation:
            return "location.fill"
        case .kindergarten:
            return "teddybear.fill"
        case .address:
            return "mappin.and.ellipse"
        case .place:
            return "sparkle.magnifyingglass"
        case nil:
            return "clock.arrow.circlepath"
        }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("최근 본 동네/기관")
                .font(.subheadline.weight(.heavy))
                .foregroundStyle(slateSoft)
                .textCase(.uppercase)

            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 10) {
                    ForEach(searches) { search in
                        Button {
                            onSelect(search)
                        } label: {
                            HStack(spacing: 8) {
                                Image(systemName: iconName(for: search))
                                    .font(.caption.weight(.bold))
                                    .foregroundStyle(jadeDeep)
                                Text(search.label)
                                    .font(.footnote.weight(.semibold))
                                    .foregroundStyle(inkBlack)
                                    .lineLimit(1)
                            }
                            .padding(.horizontal, 14)
                            .padding(.vertical, 10)
                            .background(jadeGreen.opacity(0.10), in: RoundedRectangle(cornerRadius: CornerRadius.medium, style: .continuous))
                            .overlay(
                                RoundedRectangle(cornerRadius: CornerRadius.medium, style: .continuous)
                                    .stroke(jadeGreen.opacity(0.25), lineWidth: 1)
                            )
                        }
                        .buttonStyle(.plain)
                    }
                }
            }
        }
    }
}

private struct SearchLensChip: View {
    let lens: SearchLens
    let isActive: Bool
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            HStack(spacing: 6) {
                Image(systemName: lens.iconName)
                    .font(.caption.weight(.bold))
                Text(lens.label)
                    .font(.subheadline.weight(.semibold))
                    .lineLimit(1)
            }
            .padding(.horizontal, 12)
            .padding(.vertical, 10)
            .foregroundStyle(isActive ? inkBlack : slateBlue)
            .background(
                Capsule()
                    .fill(isActive ? jadeGreen.opacity(0.82) : paperWhite.opacity(0.92))
            )
            .overlay(
                Capsule()
                    .stroke(isActive ? jadeDeep.opacity(0.22) : lineSoft, lineWidth: 1)
            )
        }
        .buttonStyle(.plain)
        .frame(minHeight: 44)
        .accessibilityValue(isActive ? "적용됨" : "해제됨")
        .accessibilityAddTraits(isActive ? .isSelected : [])
    }
}

private struct AdvancedFilterSheet: View {
    let viewModel: SearchViewModel
    @Environment(\.dismiss) private var dismiss
    @State private var draft: SearchFilters

    init(viewModel: SearchViewModel) {
        self.viewModel = viewModel
        _draft = State(initialValue: viewModel.filters)
    }

    var body: some View {
        NavigationStack {
            List {
                Section("기관 유형") {
                    Picker("유치원 유형", selection: $draft.type) {
                        ForEach(InstitutionFilter.allCases, id: \.self) { Text($0.label).tag($0) }
                    }.pickerStyle(.segmented)
                }
                Section("검색 반경") {
                    Picker("검색 반경", selection: $draft.radiusKM) {
                        ForEach(Array(Set(SearchViewModel.radiusOptions + [draft.radiusKM])).sorted(), id: \.self) {
                            Text("\(Int($0))km").tag($0)
                        }
                    }.pickerStyle(.menu)
                }
                Section("원하는 조건") {
                    option("방과후 운영", \.hasAfterSchool)
                    option("통학차량 운영", \.hasBus)
                    option("공시 현원이 정원보다 적은 원", \.hasVacancy)
                    Text(Kindergarten.capacityRule + " 현재 모집 여부는 각 원에 확인하세요.")
                        .font(.footnote).foregroundStyle(slateBlue)
                    option("정원 1인당 교실 5㎡ 이상", \.hasLargeSpace)
                    option("실내체육장", \.hasIndoorPlayground)
                    option("2010년 이후 지어진 건물", \.hasModernBuilding)
                }
                Button("필터 초기화") { draft = SearchFilters() }
            }
            .scrollContentBackground(.hidden).background { NativeScreenBackground() }
            .navigationTitle("상세 필터")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("취소") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("조건 적용") {
                        if viewModel.filters != draft {
                            viewModel.completeFirstLaunch()
                            viewModel.filters = draft
                        }
                        dismiss()
                    }
                }
            }
        }
    }

    private func option(_ label: String, _ key: WritableKeyPath<SearchFilters, Bool?>) -> some View {
        Toggle(label, isOn: Binding(get: { draft[keyPath: key] == true },
                                    set: { draft[keyPath: key] = $0 ? true : nil }))
    }
}

private struct FilterChip: View {
    enum Variant {
        case selector
        case activeFilter
    }

    let label: String
    let isActive: Bool
    var variant: Variant = .activeFilter

    var body: some View {
        HStack(spacing: 6) {
            Text(label)
                .font(.footnote.weight(.semibold))

            if variant == .selector {
                Image(systemName: "chevron.down")
                    .font(.caption2.weight(.bold))
            }
        }
        .padding(.horizontal, 14)
        .padding(.vertical, 10)
        .background(backgroundColor, in: Capsule())
        .foregroundStyle(foregroundColor)
        .overlay(
            Capsule()
                .stroke(borderColor, lineWidth: 1)
        )
        .frame(minHeight: 44)
    }

    private var foregroundColor: Color {
        switch variant {
        case .selector:
            return inkBlack
        case .activeFilter:
            return isActive ? jadeDeep : inkBlack
        }
    }

    private var backgroundColor: Color {
        switch variant {
        case .selector:
            return paperWhite.opacity(0.92)
        case .activeFilter:
            return isActive ? jadeGreen.opacity(0.16) : paperWhite.opacity(0.82)
        }
    }

    private var borderColor: Color {
        switch variant {
        case .selector:
            return warmSand.opacity(0.28)
        case .activeFilter:
            return isActive ? jadeGreen.opacity(0.26) : warmSand.opacity(0.28)
        }
    }
}

private struct InlineNotice: View {
    let message: String
    var actionLabel: String? = nil
    var action: (() -> Void)? = nil

    var body: some View {
        HStack(spacing: 8) {
            Image(systemName: "info.circle.fill")
                .foregroundStyle(sunYellow)
            Text(message)
                .font(.caption)
                .foregroundStyle(slateBlue)
            Spacer()
            if let actionLabel, let action {
                Button(actionLabel, action: action)
                    .font(.caption.weight(.semibold))
                    .buttonStyle(.plain)
                    .foregroundStyle(jadeDeep)
            }
        }
        .padding(.horizontal, 12)
        .padding(.vertical, 10)
        .solidPanel(cornerRadius: CornerRadius.medium, tint: paperWhite.opacity(0.88))
    }
}

public enum NativePreviewFixtures {
    public static let kindergartens: [KindergartenRaw] = [
        KindergartenRaw(
            kindercode: "A001",
            name: "역삼유치원",
            address: "서울 강남구 역삼로 123",
            lat: 37.4981,
            lng: 127.0276,
            type: .public,
            phone: "02-1234-5678",
            homepage: "https://example.com",
            operationHours: "09:00-17:00",
            sidoCode: "11",
            sigunguCode: "11680",
            capacity: 40,
            currentCount: 32,
            classCountAge3: 1,
            classCountAge4: 1,
            classCountAge5: 1,
            capacityAge3: 12,
            capacityAge4: 14,
            capacityAge5: 14,
            currentAge3: 10,
            currentAge4: 10,
            currentAge5: 12,
            classCountMix: 0,
            capacityMix: 0,
            currentMix: 0,
            capacitySpecial: 0,
            currentSpecial: 0,
            establishDate: "20160302",
            hasBus: true,
            busCount: 1,
            mealType: .direct,
            hasAfterSchool: true,
            areaPerChild: 4.9,
            hasPlayground: true,
            buildingYear: 2016,
            floorInfo: "지상 3층",
            classroomArea: 180,
            indoorPlaygroundArea: 36,
            outdoorPlaygroundArea: 82,
            teacherCount: 8,
            seniorTeacherCount: 2,
            cctvCount: 12
        ),
        KindergartenRaw(
            kindercode: "A002",
            name: "해맑은유치원",
            address: "서울 강남구 도곡로 47",
            lat: 37.4922,
            lng: 127.0411,
            type: .private,
            phone: "02-9876-5432",
            homepage: nil,
            operationHours: "09:00-18:00",
            sidoCode: "11",
            sigunguCode: "11680",
            capacity: 48,
            currentCount: 41,
            classCountAge3: 1,
            classCountAge4: 1,
            classCountAge5: 2,
            capacityAge3: 10,
            capacityAge4: 12,
            capacityAge5: 20,
            currentAge3: 9,
            currentAge4: 11,
            currentAge5: 18,
            classCountMix: 0,
            capacityMix: 0,
            currentMix: 0,
            capacitySpecial: 0,
            currentSpecial: 0,
            establishDate: "20110302",
            hasBus: true,
            busCount: 2,
            mealType: .outsourced,
            hasAfterSchool: true,
            areaPerChild: 5.8,
            hasPlayground: true,
            buildingYear: 2012,
            floorInfo: "지상 4층",
            classroomArea: 210,
            indoorPlaygroundArea: 44,
            outdoorPlaygroundArea: 66,
            teacherCount: 10,
            seniorTeacherCount: 3,
            cctvCount: 16
        ),
        KindergartenRaw(
            kindercode: "A003",
            name: "도담유치원",
            address: "서울 서초구 서운로 31",
            lat: 37.4915,
            lng: 127.0177,
            type: .public,
            phone: "02-5555-1111",
            homepage: "https://example.com/dodam",
            operationHours: "09:00-17:00",
            sidoCode: "11",
            sigunguCode: "11650",
            capacity: 36,
            currentCount: 24,
            classCountAge3: 1,
            classCountAge4: 1,
            classCountAge5: 1,
            capacityAge3: 12,
            capacityAge4: 12,
            capacityAge5: 12,
            currentAge3: 8,
            currentAge4: 8,
            currentAge5: 8,
            classCountMix: 0,
            capacityMix: 0,
            currentMix: 0,
            capacitySpecial: 0,
            currentSpecial: 0,
            establishDate: "20190304",
            hasBus: false,
            busCount: 0,
            mealType: .direct,
            hasAfterSchool: false,
            areaPerChild: 6.2,
            hasPlayground: true,
            buildingYear: 2019,
            floorInfo: "지상 2층",
            classroomArea: 190,
            indoorPlaygroundArea: 28,
            outdoorPlaygroundArea: 74,
            teacherCount: 7,
            seniorTeacherCount: 2,
            cctvCount: 10
        ),
    ]
}
