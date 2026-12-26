import Services
import Models
import SwiftUI
#if canImport(UIKit)
import UIKit
#endif

public struct MoreView: View {
    var viewModel: SearchViewModel
    @AppStorage(MixpanelAnalytics.enabledKey) private var analyticsEnabled = true
    @State private var confirmClearRecent = false
    @Environment(ConsultationStore.self) private var consultations
    @AppStorage("native.showResume") private var showResume = true
    @State private var confirmClearChoices = false
    #if DEBUG
    @AppStorage("native.debugMode") private var isDebugModeActive = false
    #endif

    public init(viewModel: SearchViewModel) {
        self.viewModel = viewModel
    }

    private var reviewVersionText: String {
        viewModel.reviewsData?.version ?? "확인 중"
    }

    private var appVersionText: String {
        let version = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "1.0"
        let build = Bundle.main.object(forInfoDictionaryKey: "CFBundleVersion") as? String ?? "1"
        return "버전 \(version) (\(build))"
    }

    public var body: some View {
        NavigationStack {
            List {
                Section {
                    SettingsRow(
                        title: "문의하기",
                        systemImage: "paperplane",
                        tint: jadeGreen,
                        url: URL(string: "mailto:kimsol1134@naver.com")!
                    )
                    SettingsRow(
                        title: "자주 묻는 질문",
                        systemImage: "questionmark.circle",
                        tint: sunYellow,
                        url: URL(string: "https://where-kindergarden.vercel.app/#faq")!
                    )
                    SettingsRow(
                        title: "개인정보처리방침",
                        systemImage: "lock.shield",
                        tint: slateBlue,
                        url: URL(string: "https://where-kindergarden.vercel.app/privacy")!
                    )
                } header: {
                    MoreSectionHeader(title: "지원")
                }

                Section {
                    SettingsRow(
                        title: "앱스토어 보기",
                        systemImage: "apple.logo",
                        tint: inkBlack,
                        url: URL(string: "itms-apps://apps.apple.com/app/id6758149645")!
                    )
                    StatRow(title: "앱 버전", value: appVersionText)
                    StatRow(title: "위치 권한", value: viewModel.locationPermissionStatusText)
                    #if canImport(UIKit)
                    if viewModel.shouldShowLocationSettingsCTA, let settingsURL = URL(string: UIApplication.openSettingsURLString) {
                        SettingsRow(
                            title: "위치 권한 설정 열기",
                            systemImage: "location.slash",
                            tint: amberOrange,
                            url: settingsURL
                        )
                    }
                    #endif
                    DisclosureGroup("데이터 출처와 확인일") {
                        StatRow(title: "표시 중인 기관 자료", value: viewModel.catalogOrigin.label)
                        StatRow(title: "유치원알리미 공시", value: viewModel.manifest?.catalog?.sourceLabel ?? "확인 필요")
                        if viewModel.manifest?.catalog?.latestMissingCodes?.isEmpty == false {
                            Text("최근 공시에 빠진 항목이 있어 이전 회차 전체 자료를 사용합니다.")
                                .font(.footnote).foregroundStyle(slateBlue)
                        }
                        StatRow(title: "기관 확인", value: PublicDataManifest.dateLabel(viewModel.manifest?.catalog?.checkedAt))
                        StatRow(title: "교육부 지역 코드", value: PublicDataManifest.dateLabel(viewModel.manifest?.regionCodes?.checkedAt))
                        StatRow(title: "후기 목록 대조", value: PublicDataManifest.dateLabel(viewModel.manifest?.reviews?.catalogReconciledAt))
                        StatRow(title: "후기 목록 버전", value: reviewVersionText)
                        StatRow(title: "유보통합포털 결원 수집", value: PublicDataManifest.dateLabel(viewModel.vacancyVersion))
                        if let period = viewModel.vacancyAvailability {
                            StatRow(title: "결원 공개", value: period.announcement())
                        }
                        StatRow(title: "지도", value: "카카오맵 · Apple 지도")
                        if viewModel.catalogRefreshFailed || viewModel.catalogNeedsUpdate {
                            Text("이전 자료가 포함되어 있어요. 실제 운영과 모집 조건은 원에 확인해 주세요.")
                                .font(.footnote).foregroundStyle(slateBlue)
                        }
                        if let error = viewModel.reviewsError {
                            Text(error).font(.footnote).foregroundStyle(slateBlue)
                        }
                        if let error = viewModel.vacancyError {
                            Text(error).font(.footnote).foregroundStyle(slateBlue)
                        }
                        Button("자료 다시 확인") {
                            Task {
                                async let catalog: Void = viewModel.loadCatalog()
                                async let vacancies: Void = viewModel.loadVacancy()
                                async let reviews: Void = viewModel.loadReviews()
                                _ = await (catalog, vacancies, reviews)
                            }
                        }.disabled(viewModel.isRefreshingCatalog || viewModel.isVacancyLoading || viewModel.isReviewsLoading)
                    }
                } header: {
                    MoreSectionHeader(title: "권한 및 정보")
                }

                Section {
                    NavigationLink("기기 안정성 기록") { StabilitySettings() }
                } header: {
                    MoreSectionHeader(title: "기기 진단")
                }

                Section {
                    if viewModel.configuration.mixpanelToken != nil {
                        Toggle("앱 사용 분석 허용", isOn: Binding(
                            get: { analyticsEnabled },
                            set: { MixpanelAnalytics.shared.setTrackingEnabled($0) }
                        ))
                        .accessibilityIdentifier("more.analytics")
                    }
                    Toggle("탐색에 이어보기 표시", isOn: $showResume)
                        .accessibilityIdentifier("more.resume")
                    Button("찜·비교·상담 질문 지우기", role: .destructive) { confirmClearChoices = true }
                        .disabled(viewModel.favorites.isEmpty && viewModel.compareSelectionIDs.isEmpty && consultations.questions.isEmpty)
                        .confirmationDialog("이 기기에 저장한 찜·비교·질문을 모두 지울까요?",
                                            isPresented: $confirmClearChoices, titleVisibility: .visible) {
                            Button("모두 지우기", role: .destructive) {
                                viewModel.clearSavedChoices()
                                consultations.deleteAll()
                            }
                            Button("취소", role: .cancel) {}
                        } message: {
                            Text("이 작업은 되돌릴 수 없어요. 최근 검색과 캘린더에 추가한 일정은 그대로 남아요.")
                        }
                    Button("최근 검색 지우기", role: .destructive) { confirmClearRecent = true }
                        .disabled(viewModel.recentSearches.isEmpty)
                        .confirmationDialog("기기에 저장한 최근 검색을 모두 지울까요?", isPresented: $confirmClearRecent,
                                            titleVisibility: .visible) {
                            Button("모두 지우기", role: .destructive) { viewModel.clearRecentSearches() }
                        }
                } header: {
                    MoreSectionHeader(title: "개인정보 관리")
                } footer: {
                    Text("사용 분석에는 검색어 원문, 정확한 위치, 질문 내용을 보내지 않아요. 동네 검색에는 카카오 또는 Apple 지도 서비스가 사용돼요. 찜과 상담 질문은 찜한곳에서 삭제할 수 있어요.")
                }

                Section {
                    Link(destination: URL(string: "itms-apps://apps.apple.com/app/id6758149645?action=write-review")!) {
                        HStack(spacing: 12) {
                            Image(systemName: "star.fill")
                                .font(.body.weight(.medium))
                                .foregroundStyle(.white)
                                .frame(width: 28, height: 28)
                                .background(sunYellow, in: RoundedRectangle(cornerRadius: 6, style: .continuous))

                            VStack(alignment: .leading, spacing: 2) {
                                Text("앱스토어에 리뷰 남기기")
                                    .font(.subheadline.weight(.medium))
                                    .foregroundStyle(inkBlack)
                            }
                        }
                    }
                    .simultaneousGesture(TapGesture().onEnded {
                        viewModel.trackAppStoreReviewTapped()
                    })
                    .accessibilityElement(children: .combine)
                }

                #if DEBUG
                if isDebugModeActive {
                    Section {
                        StatRow(title: "검색 기준 위치", value: viewModel.locationLabel)
                        StatRow(title: "실제 기기 위치", value: {
                            if let loc = viewModel.currentDeviceLocation {
                                return String(format: "%.4f, %.4f", loc.lat, loc.lng)
                            }
                            return "아직 요청되지 않음"
                        }())
                        StatRow(title: "Kakao 지도 키", value: viewModel.configuration.hasKakaoMapKey ? "설정됨" : "키 없음")
                        StatRow(title: "Kakao Local 키", value: viewModel.configuration.hasKakaoRESTAPIKey ? "설정됨" : "키 없음")
                        StatRow(title: "Kakao 키 소스", value: viewModel.configuration.kakaoConfigurationSourceDescription)
                        StatRow(title: "딥링크", value: "wherekindergarten://compare?ids=...")
                        StatRow(title: "찜한 기관", value: "\(viewModel.favorites.count)곳")
                        StatRow(title: "최근 검색", value: "\(viewModel.recentSearches.count)건")
                        StatRow(title: "비교 목록", value: "\(viewModel.compareSelectionIDs.count)곳")
                    } header: {
                        MoreSectionHeader(title: "디버그")
                    }
                }
                #endif
            }
            .listStyle(.insetGrouped)
            .scrollContentBackground(.hidden)
            .background { NativeScreenBackground(topTintOpacity: 0.16) }
            .navigationTitle("더보기")
            .navigationBarTitleDisplayMode(.inline)
            .task {
                viewModel.refreshLocationPermissionState()
            }
        }
    }
}

private struct MoreSectionHeader: View {
    let title: String

    var body: some View {
        Text(title)
            .font(.footnote.weight(.semibold))
            .foregroundStyle(slateSoft)
            .textCase(.uppercase)
    }
}

private struct StatRow: View {
    let title: String
    let value: String

    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            Text(title)
                .font(.subheadline)
                .foregroundStyle(inkBlack)
            Spacer(minLength: 12)
            Text(value)
                .font(.subheadline)
                .foregroundStyle(slateSoft)
                .multilineTextAlignment(.trailing)
                .fixedSize(horizontal: false, vertical: true)
        }
        .accessibilityElement(children: .combine)
    }
}

private struct SettingsRow: View {
    let title: String
    let systemImage: String
    let tint: Color
    let url: URL

    var body: some View {
        Link(destination: url) {
            HStack(spacing: 12) {
                Image(systemName: systemImage)
                    .font(.body.weight(.medium))
                    .foregroundStyle(.white)
                    .frame(width: 28, height: 28)
                    .background(tint, in: RoundedRectangle(cornerRadius: 6, style: .continuous))

                Text(title)
                    .font(.subheadline)
                    .foregroundStyle(inkBlack)
            }
        }
        .accessibilityElement(children: .combine)
    }
}

private struct StabilitySettings: View {
    private let health = DeviceStability.shared

    var body: some View {
        List {
            Section {
                Toggle("이 기기에 진단 건수 보관", isOn: Binding(
                    get: { health.enabled }, set: health.setEnabled
                ))
                .accessibilityIdentifier("more.localDiagnostics")
            } footer: {
                Text("켜 둔 기간에 iOS가 제공한 앱 종료와 멈춤 건수만 이 기기에서 정리합니다. 원본 보고서와 호출 기록은 저장하지 않으며 사용 분석으로 보내지 않습니다. 끄면 기록을 지웁니다.")
            }
            if health.enabled {
                Section {
                    if health.totals.isEmpty {
                        Text("아직 받은 진단이 없습니다. iOS에서 진단을 늦게 보내거나 보내지 않을 수 있어요.")
                    }
                    ForEach(health.totals) { item in
                        VStack(alignment: .leading, spacing: 6) {
                            Text("버전 \(item.version) · 빌드 \(item.build)").font(.headline)
                            Text("충돌 \(item.crashes)건 · 멈춤 \(item.hangs)건").font(.subheadline)
                        }.accessibilityElement(children: .combine)
                    }
                } header: {
                    Text("최근 14일 · 최대 100개 구간")
                } footer: {
                    Text("앱 사용 횟수나 전체 사용자의 충돌 비율을 나타내는 수치는 아닙니다.")
                }
            }
        }
        .navigationTitle("기기 안정성 기록")
        .navigationBarTitleDisplayMode(.inline)
        .onAppear { health.resume() }
    }
}
