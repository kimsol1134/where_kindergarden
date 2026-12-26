import Domain
import Models
import Services
import SwiftUI
#if canImport(UIKit)
import UIKit
#endif

public struct CompareView: View {
    @Environment(\.dynamicTypeSize) private var typeSize
    var viewModel: CompareViewModel
    @State private var confirmImport = false
    @State private var showsSharePreview = false
    @State private var systemShareItem: CompareViewModel.ShareRequest?
    @State private var shareMessage: String?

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

    private var nameBar: some View {
        CompareNameBar(items: items, readOnly: viewModel.isShared,
                       onRemove: { viewModel.removeKindergarten($0) })
    }

    public var body: some View {
        NavigationStack {
            VStack(spacing: 0) {
                if items.count >= 2 && !typeSize.isAccessibilitySize { nameBar }

                ScrollView {
                    VStack(alignment: .leading, spacing: 18) {
                        if items.count >= 2 && typeSize.isAccessibilitySize { nameBar }
                        if viewModel.isShared { sharedPreview }
                        if !viewModel.unresolvableIDs.isEmpty {
                            VStack(alignment: .leading, spacing: 8) {
                                Text("현재 공시 목록에서 찾지 못한 원이 있어요. 자료를 다시 확인해 주세요.")
                                Button("다시 불러오기") { Task { await viewModel.reloadCatalog() } }
                                if !viewModel.isShared {
                                    ForEach(Array(viewModel.unresolvableIDs.enumerated()), id: \.element) { position, id in
                                        Button("미확인 원 \(position + 1) 빼기") { viewModel.removeMissing(id) }
                                    }
                                }
                            }.font(.subheadline).nativeSectionPanel()
                        }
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
                        } else if items.count == 1 && viewModel.isShared {
                            Text(items[0].name).font(.headline)
                            Text(items[0].address).font(.subheadline)
                        } else if items.count == 1 {
                            let headerLayout = typeSize.isAccessibilitySize
                                ? AnyLayout(VStackLayout(alignment: .leading, spacing: 8))
                                : AnyLayout(HStackLayout(spacing: 8))
                            headerLayout {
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
                            let candidates = viewModel.alternatives
                            if !candidates.isEmpty {
                                Text("근처에서 한 곳 더 골라보세요").font(.headline)
                                Text("담은 원 반경 5km 안에서 공시 종료 시각 차이가 30분 이내인 곳을 먼저 보여드려요.")
                                    .font(.footnote).foregroundStyle(slateBlue)
                                ForEach(candidates) { candidate in
                                    VStack(alignment: .leading, spacing: 6) {
                                        Text(candidate.school.name).font(.headline)
                                        Text(candidate.school.address).font(.footnote)
                                        Text(candidate.reason).font(.subheadline).foregroundStyle(jadeDeep)
                                        Button {
                                            viewModel.addAlternative(candidate)
                                        } label: {
                                            Label("비교에 담기", systemImage: "plus").frame(minHeight: 44)
                                        }
                                        .accessibilityLabel("\(candidate.school.name) 비교에 담기")
                                    }
                                    .frame(maxWidth: .infinity, alignment: .leading).nativeSectionPanel()
                                }
                            }
                        } else {
                            CompareMatrixView(
                                items: items,
                                distanceLabels: items.map { school in
                                    guard !viewModel.isShared else { return "위치 비공유" }
                                    guard let origin else { return "위치 확인 필요" }
                                    return String(format: "%.1fkm", DistanceCalculator().kilometers(from: origin, to: school.location))
                                },
                                distanceOrigin: viewModel.isShared ? nil : originLabel,
                                reviewLabels: items.map { viewModel.reviewLabel(for: $0.kindercode) },
                                vacancyLabels: items.map { viewModel.vacancyLabel(for: $0.kindercode) }
                            )
                            ConsultationPickerButton(schools: items, source: .compare, onOpen: viewModel.openQuestions)
                            if !viewModel.isShared {
                                Button(items.count == 3 ? "다른 원 찾아 교체하기" : "한 곳 더 찾아보기") {
                                    viewModel.navigateToSearch()
                                }
                                .frame(minHeight: 44)
                                if items.count == 3 {
                                    Text("새 원을 비교에 담으면 교체할 원을 고를 수 있어요.")
                                        .font(.footnote).foregroundStyle(slateBlue)
                                }
                            }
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
                    Button { shareMessage = nil; showsSharePreview = true } label: {
                        Label("가족에게 비교표 보내기", systemImage: "square.and.arrow.up")
                            .font(.headline).frame(maxWidth: .infinity, minHeight: 48)
                            .foregroundStyle(.white).background(jadeDeep, in: RoundedRectangle(cornerRadius: 16))
                    }
                    .disabled(viewModel.shareURL() == nil)
                    .accessibilityIdentifier("compare.shareButton")
                    .padding(.horizontal, 20).padding(.vertical, 8).background(.regularMaterial)
                }
            }
            .comparisonControls(viewModel.comparisonActions, active: !viewModel.isShared)
            .onChange(of: viewModel.isCompareTabActive ? items.map(\.kindercode) : [], initial: true) { _, visible in
                if visible.count >= 2 { viewModel.trackCompareViewed() }
            }
            .sheet(isPresented: $showsSharePreview) {
                NavigationStack {
                    ScrollView {
                        VStack(alignment: .leading, spacing: 16) {
                            Text("함께 보낼 유치원 \(items.count)곳").font(.headline)
                            VStack(alignment: .leading, spacing: 12) {
                                ForEach(items) { school in
                                    VStack(alignment: .leading, spacing: 4) {
                                        Label(school.name, systemImage: "building.2").font(.headline)
                                        Text("공시 \(school.operationHours ?? "시간 확인 필요") · \(school.hasBus ? "통학차량 운영" : "통학차량 미운영")")
                                            .font(.footnote).foregroundStyle(slateBlue)
                                    }
                                }
                            }
                            .frame(maxWidth: .infinity, alignment: .leading).nativeSectionPanel()
                            Text("원 이름과 공개된 정보를 담은 링크만 보냅니다. 내 위치와 상담 질문은 포함되지 않아요.")
                                .font(.footnote).foregroundStyle(slateBlue)
                            if let shareMessage {
                                Text(shareMessage).font(.subheadline).accessibilityIdentifier("compare.shareStatus")
                            }
                            shareActions
                        }.padding(20)
                    }
                    .background { NativeScreenBackground() }
                    .navigationTitle("비교표 보내기").navigationBarTitleDisplayMode(.inline)
                    .toolbar { ToolbarItem(placement: .cancellationAction) { Button("닫기") { showsSharePreview = false }.accessibilityIdentifier("compare.dismissPreview") } }
                }
                .presentationDetents(typeSize.isAccessibilitySize ? [.large] : [.medium, .large])
                .sheet(item: $systemShareItem) { item in
                    SystemShareSheet(activityItems: [item.url, NativeAppConfiguration.shareDescription]) { result in
                        guard viewModel.finishShare(item, result) else { return }
                        if result == .failed { shareMessage = "공유하지 못했어요. 다시 시도하거나 링크를 복사해 주세요." }
                        systemShareItem = nil
                    }
                    .onDisappear {
                        Task { @MainActor in
                            try? await Task.sleep(for: .seconds(1))
                            viewModel.finishShare(item, .unconfirmed)
                        }
                    }
                }
            }
        }
    }

    private var sharedPreview: some View {
        VStack(alignment: .leading, spacing: 10) {
            Label("공유받은 비교표", systemImage: "person.2").font(.headline)
            Text("받은 기관 순서대로 현재 공시 자료를 보여드려요. 위치와 상담 질문은 공유되지 않아요.")
                .font(.footnote).foregroundStyle(slateBlue)
            Button("내 비교 목록으로 가져오기") {
                if viewModel.hasPersonalSelection { confirmImport = true }
                else { viewModel.importShared() }
            }
            .disabled(!viewModel.canImportShared)
            .confirmationDialog("기존 비교 목록을 받은 목록으로 바꿀까요?", isPresented: $confirmImport,
                                titleVisibility: .visible) {
                Button("목록 바꾸기", role: .destructive) { viewModel.importShared() }
                Button("취소", role: .cancel) {}
            }
            Button("받은 비교표 닫기", action: viewModel.closeShared)
        }.frame(maxWidth: .infinity, alignment: .leading).nativeSectionPanel()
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
                        guard let request = viewModel.beginShare(.kakao) else { return }
                        shareMessage = nil
                        KakaoShareService.shareCompare(names: items.map(\.name), shareURL: request.url) { opened in
                            Task { @MainActor in
                                guard viewModel.finishShare(request, opened ? .handoffSucceeded : .failed) else { return }
                                if !opened {
                                    shareMessage = "카카오톡을 열지 못했어요. 다른 방법으로 공유하거나 링크를 복사해 주세요."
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
                    shareMessage = nil
                    systemShareItem = viewModel.beginShare(.system)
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
                #if canImport(UIKit)
                Button {
                    guard let request = viewModel.beginShare(.copy) else { return }
                    UIPasteboard.general.setItems([["public.utf8-plain-text": request.url.absoluteString]],
                                                  options: [.localOnly: true, .expirationDate: Date().addingTimeInterval(3600)])
                    viewModel.finishShare(request, .copied)
                    shareMessage = "링크를 복사했어요. 한 시간 안에 원하는 곳에 붙여 넣으세요."
                } label: {
                    Label("비교 링크 복사", systemImage: "doc.on.doc").frame(minHeight: 44)
                }.accessibilityIdentifier("compare.copyLink")
                #endif
            }
        } else {
            Label(offersKakaoShare ? "다른 방법으로 공유" : "공유하기", systemImage: "square.and.arrow.up.fill")
                .frame(maxWidth: .infinity)
                .padding(.vertical, 14)
                .foregroundStyle(slateSoft)
        }
    }

#if canImport(UIKit)
private struct SystemShareSheet: UIViewControllerRepresentable {
    let activityItems: [Any]
    let onResult: (ShareTracker.Outcome) -> Void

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
    let onResult: (ShareTracker.Outcome) -> Void

    var body: some View {
        EmptyView()
    }
}
#endif

private struct CompareHeaderCard: View {
    @Environment(\.dynamicTypeSize) private var typeSize
    let item: Kindergarten
    let onRemove: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(alignment: .top) {
                Text(typeSize.isAccessibilitySize ? item.name : shortenKindergartenName(item.name))
                    .font(.subheadline.weight(.bold))
                    .foregroundStyle(inkBlack)
                    .fixedSize(horizontal: false, vertical: true)
                    .accessibilityLabel(item.name)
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
        .accessibilityElement(children: .contain)
    }

}

}

private let nameBarDotColors: [Color] = [jadeDeep, amberOrange, slateBlue]

private struct CompareNameBar: View {
    @Environment(\.dynamicTypeSize) private var typeSize
    let items: [Kindergarten]
    let readOnly: Bool
    let onRemove: (Kindergarten) -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                Text("선택한 \(items.count)곳").font(.subheadline.bold())
                Spacer()
                if !readOnly {
                    Menu("원 편집", systemImage: "ellipsis.circle") {
                        ForEach(items) { school in
                            Button("\(school.name) 빼기") { onRemove(school) }
                        }
                    }.frame(minHeight: 44)
                }
            }
            let layout = typeSize.isAccessibilitySize
                ? AnyLayout(VStackLayout(alignment: .leading, spacing: 8))
                : AnyLayout(HStackLayout(alignment: .top, spacing: 8))
            layout {
                ForEach(Array(items.enumerated()), id: \.element.id) { index, item in
                    VStack(alignment: .leading, spacing: 4) {
                        Capsule().fill(nameBarDotColors[index % nameBarDotColors.count]).frame(width: 18, height: 3)
                            .accessibilityHidden(true)
                        let name = typeSize.isAccessibilitySize ? item.name : shortenKindergartenName(item.name)
                        Text("\(index + 1). \(name)").font(.subheadline.bold())
                            .fixedSize(horizontal: false, vertical: true)
                        if items.filter({ $0.name == item.name }).count > 1 {
                            Text(item.address).font(.caption)
                        }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .accessibilityElement(children: .ignore)
                    .accessibilityLabel("\(index + 1)번 \(item.name), \(item.address)")
                    .accessibilityAddTraits(.isHeader)
                }
            }
        }
        .padding(.horizontal, typeSize.isAccessibilitySize ? 0 : 32).padding(.bottom, 8)
        .background { NativeScreenBackground() }
    }
}

func shortenKindergartenName(_ name: String) -> String {
    name.replacingOccurrences(of: "유치원", with: "")
        .replacingOccurrences(of: "어린이집", with: "")
}
