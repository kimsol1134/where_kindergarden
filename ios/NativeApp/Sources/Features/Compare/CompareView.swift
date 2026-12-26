import Domain
import Models
import Services
import SwiftUI
#if canImport(UIKit)
import UIKit
#endif

public struct CompareView: View {
    var viewModel: CompareViewModel
    @State private var showsSharePreview = false
    @State private var systemShareItem: SystemShareItem?

    let origin: Coordinates?
    let originLabel: String?

    public init(viewModel: CompareViewModel, origin: Coordinates? = nil, originLabel: String? = nil) {
        self.origin = origin
        self.originLabel = originLabel
        self.viewModel = viewModel
    }

    private var items: [Kindergarten] {
        viewModel.comparedKindergartens
    }

    public var body: some View {
        NavigationStack {
            VStack(spacing: 0) {
                if items.count >= 2 {
                    CompareNameBar(
                        items: items,
                        onRemove: { item in viewModel.removeKindergarten(item) }
                    )
                }

                ScrollView {
                    VStack(alignment: .leading, spacing: 18) {
                        if items.isEmpty && viewModel.hasStoredSelection && viewModel.isCatalogLoading {
                            ProgressView("담은 유치원을 불러오는 중")
                        } else if items.isEmpty && viewModel.hasStoredSelection && viewModel.catalogFailed {
                            EmptyStateView(icon: "arrow.clockwise", title: "담은 원을 불러오지 못했어요",
                                           message: "저장한 비교 목록을 다시 불러올 수 있어요.", ctaLabel: "다시 불러오기",
                                           ctaAction: { Task { await viewModel.reloadCatalog() } })
                        } else if items.isEmpty {
                            EmptyStateView(
                                icon: "square.split.2x2",
                                title: "아직 비교할 곳이 없어요",
                                message: "주변 유치원 2곳을 담으면 한눈에 비교할 수 있어요.",
                                ctaLabel: "유치원 담으러 가기",
                                ctaAction: { viewModel.navigateToSearch() }
                            )
                            .accessibilityIdentifier("compare.emptyState")
                        } else if items.count == 1 {
                            HStack(spacing: 8) {
                                CompareHeaderCard(item: items[0]) {
                                    viewModel.removeKindergarten(items[0])
                                }

                                Button {
                                    viewModel.navigateToSearch()
                                } label: {
                                    VStack(spacing: 6) {
                                        Image(systemName: "plus.circle")
                                            .font(.body)
                                            .foregroundStyle(slateSoft)
                                        Text("한 곳 더 담기")
                                            .font(.caption2.weight(.medium))
                                            .foregroundStyle(slateSoft)
                                    }
                                    .frame(maxWidth: .infinity, minHeight: 72)
                                    .overlay(
                                        RoundedRectangle(cornerRadius: CornerRadius.medium, style: .continuous)
                                            .strokeBorder(style: StrokeStyle(lineWidth: 2, dash: [8, 6]))
                                            .foregroundStyle(slateSoft.opacity(0.3))
                                    )
                                }
                                .buttonStyle(.plain)
                            }
                        } else {
                            CompareMatrixView(
                                items: items,
                                distanceLabels: items.map { school in
                                    guard let origin else { return "위치 확인 필요" }
                                    return String(format: "%.1fkm", DistanceCalculator().kilometers(from: origin, to: school.location))
                                },
                                distanceOrigin: originLabel,
                                reviewLabels: items.map { viewModel.reviewLabel(for: $0.kindercode) },
                                vacancyLabels: items.map { viewModel.vacancyLabel(for: $0.kindercode) }
                            )
                        }

                    }
                    .padding(.horizontal, 20)
                    .padding(.top, 12)
                    .padding(.bottom, 20)
                }
            }
            .background { NativeScreenBackground() }
            .navigationTitle("유치원 비교")
            .navigationBarTitleDisplayMode(.inline)
            .safeAreaInset(edge: .bottom) {
                if items.count >= 2 {
                    Button { showsSharePreview = true } label: {
                        Label("가족에게 비교표 보내기", systemImage: "square.and.arrow.up")
                            .font(.headline).frame(maxWidth: .infinity, minHeight: 48)
                            .foregroundStyle(.white).background(jadeDeep, in: RoundedRectangle(cornerRadius: 16))
                    }
                    .disabled(viewModel.shareURL() == nil)
                    .accessibilityIdentifier("compare.shareButton")
                    .padding(.horizontal, 20).padding(.vertical, 8).background(.regularMaterial)
                }
            }
            .onAppear {
                viewModel.trackCompareViewed()
            }
            .sheet(isPresented: $showsSharePreview) {
                NavigationStack {
                    ScrollView {
                        VStack(alignment: .leading, spacing: 16) {
                            Text("함께 보낼 유치원 \(items.count)곳").font(.headline)
                            VStack(alignment: .leading, spacing: 12) {
                                ForEach(items) { school in
                                    Label(school.name, systemImage: "building.2")
                                }
                            }
                            .frame(maxWidth: .infinity, alignment: .leading).nativeSectionPanel()
                            shareActions
                        }.padding(20)
                    }
                    .background { NativeScreenBackground() }
                    .navigationTitle("비교표 보내기").navigationBarTitleDisplayMode(.inline)
                    .toolbar { ToolbarItem(placement: .cancellationAction) { Button("닫기") { showsSharePreview = false } } }
                }
                .presentationDetents([.medium, .large])
                .sheet(item: $systemShareItem) { item in
                    SystemShareSheet(activityItems: [item.url, NativeAppConfiguration.shareDescription]) { result in
                        viewModel.trackShareResult(method: "system", result: result)
                    }
                }
            }
        }
    }

    private var offersKakaoShare: Bool {
        #if canImport(KakaoSDKShare)
        viewModel.hasKakaoKey && KakaoShareService.isKakaoTalkAvailable
        #else
        false
        #endif
    }

    @ViewBuilder
    private var shareActions: some View {
        if viewModel.shareURL() != nil {
            VStack(spacing: 12) {
                #if canImport(KakaoSDKShare)
                if offersKakaoShare {
                    Button {
                        if let url = viewModel.shareKakao(names: items.map(\.name)) {
                            KakaoShareService.shareCompare(
                                names: items.map(\.name),
                                shareURL: url
                            ) { didOpenKakao in
                                Task { @MainActor in
                                    if didOpenKakao {
                                        viewModel.trackShareResult(
                                            method: "kakao",
                                            result: .handoffSucceeded
                                        )
                                    } else {
                                        viewModel.trackShareResult(
                                            method: "kakao",
                                            result: .failed,
                                            failureReason: "kakao_open_failed"
                                        )
                                        viewModel.trackSystemShareInitiated()
                                        systemShareItem = SystemShareItem(url: url)
                                    }
                                }
                            }
                        }
                    } label: {
                        Label("카카오톡으로 보내기", systemImage: "message.fill")
                            .frame(maxWidth: .infinity)
                            .foregroundStyle(inkBlack)
                            .padding(.horizontal, 18)
                            .padding(.vertical, 14)
                            .background(sunYellow, in: RoundedRectangle(cornerRadius: CornerRadius.medium, style: .continuous))
                    }
                    .accessibilityIdentifier("compare.kakaoShareButton")
                    .buttonStyle(.plain)
                }
                #endif

                Button {
                    if let shareURL = viewModel.shareSystem() {
                        systemShareItem = SystemShareItem(url: shareURL)
                    }
                } label: {
                    Label(offersKakaoShare ? "다른 방법으로 공유" : "공유하기", systemImage: "square.and.arrow.up.fill")
                        .frame(maxWidth: .infinity)
                        .foregroundStyle(.white)
                        .padding(.horizontal, 18)
                        .padding(.vertical, 14)
                        .background(jadeDeep, in: RoundedRectangle(cornerRadius: CornerRadius.medium, style: .continuous))
                }
                .accessibilityIdentifier("compare.systemShareButton")
                .buttonStyle(.plain)
            }
        } else {
            Label(offersKakaoShare ? "다른 방법으로 공유" : "공유하기", systemImage: "square.and.arrow.up.fill")
                .frame(maxWidth: .infinity)
                .padding(.vertical, 14)
                .foregroundStyle(slateSoft)
        }
    }

// MARK: - CompareHeaderCard

private struct SystemShareItem: Identifiable {
    let id = UUID()
    let url: URL
}

#if canImport(UIKit)
private struct SystemShareSheet: UIViewControllerRepresentable {
    let activityItems: [Any]
    let onResult: (CompareViewModel.ShareResult) -> Void

    func makeUIViewController(context: Context) -> UIActivityViewController {
        let controller = UIActivityViewController(activityItems: activityItems, applicationActivities: nil)
        controller.completionWithItemsHandler = { _, completed, _, error in
            if error != nil {
                onResult(.failed)
            } else {
                onResult(completed ? .completed : .cancelled)
            }
        }
        return controller
    }

    func updateUIViewController(_ uiViewController: UIActivityViewController, context: Context) {}
}
#else
private struct SystemShareSheet: View {
    let activityItems: [Any]
    let onResult: (CompareViewModel.ShareResult) -> Void

    var body: some View {
        EmptyView()
    }
}
#endif

private struct CompareHeaderCard: View {
    let item: Kindergarten
    let onRemove: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(alignment: .top) {
                Text(shortenKindergartenName(item.name))
                    .font(.subheadline.weight(.bold))
                    .foregroundStyle(inkBlack)
                    .lineLimit(1)
                    .minimumScaleFactor(0.8)
                Spacer(minLength: 4)
                Button(action: onRemove) {
                    Image(systemName: "minus.circle.fill")
                        .font(.footnote)
                        .foregroundStyle(slateSoft)
                        .frame(width: 44, height: 44)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel("\(item.name) 비교에서 빼기")
            }

            Text("\(item.type.label) \(item.distance >= 0 ? String(format: "%.1fkm", item.distance) : "")")
                .font(.caption2.weight(.medium))
                .foregroundStyle(slateSoft)
        }
        .padding(10)
        .frame(maxWidth: .infinity, alignment: .leading)
        .solidPanel(cornerRadius: CornerRadius.medium, tint: paperWhite.opacity(0.94))
        .accessibilityIdentifier("compare.card.\(item.kindercode)")
        .accessibilityElement(children: .combine)
    }

}

}

private let nameBarDotColors: [Color] = [jadeDeep, amberOrange, slateBlue]

private struct CompareNameBar: View {
    let items: [Kindergarten]
    let onRemove: (Kindergarten) -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                Text("선택한 \(items.count)곳").font(.subheadline.bold())
                Spacer()
                Menu("원 편집", systemImage: "ellipsis.circle") {
                    ForEach(items) { school in
                        Button("\(school.name) 빼기") { onRemove(school) }
                    }
                }.frame(minHeight: 44)
            }
            HStack(alignment: .top, spacing: 8) {
                ForEach(Array(items.enumerated()), id: \.element.id) { index, item in
                    VStack(alignment: .leading, spacing: 4) {
                        Capsule().fill(nameBarDotColors[index]).frame(width: 18, height: 3)
                        Text(shortenKindergartenName(item.name)).font(.subheadline.bold())
                            .fixedSize(horizontal: false, vertical: true)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .accessibilityLabel(item.name)
                }
            }
        }
        .padding(.horizontal, 32).padding(.bottom, 8)
        .background { NativeScreenBackground() }
    }
}

func shortenKindergartenName(_ name: String) -> String {
    name.replacingOccurrences(of: "유치원", with: "")
        .replacingOccurrences(of: "어린이집", with: "")
}
