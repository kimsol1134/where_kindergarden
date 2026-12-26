import Domain
import Services
import Models
import SwiftUI
#if canImport(SafariServices)
import SafariServices
#endif

struct KindergartenDetailSheet: View {
    @Environment(\.dynamicTypeSize) private var typeSize
    @Environment(\.dismiss) private var dismiss
    private enum Tab { case information, reviews }
    @State private var tab = Tab.information
    @State private var showAllReviews = false
    let kindergarten: Kindergarten
    let reviews: [ReviewLink]
    let isReviewsLoading: Bool
    let reviewError: String?
    let reviewsVersion: String?
    let catalogCheckedAt: String?
    let catalogIsStale: Bool
    let vacancyIsExpired: Bool
    let vacancySummary: VacancySummary?
    let vacancyAvailability: VacancyAvailability?
    let isVacancyLoading: Bool
    let vacancyError: String?
    let isCompared: Bool
    let isFavorite: Bool
    let compareCount: Int
    let fitReasons: [KindergartenFitReason]
    /// 후기 제보 폼 주소. 폼이 아직 설정되지 않았으면 `nil`이고 제보 진입점은 숨긴다.
    let reviewSubmissionURL: URL?
    let emphasizeComparison: Bool
    let onComparisonPresented: () -> Void
    let onToggleCompare: () -> Void
    let onScheduleEntry: () -> Void
    let onFindBySchedule: () -> Void
    let onOpenQuestions: () -> Void
    let onToggleFavorite: () -> Void
    let onNavigateToCompare: () -> Void
    let onDetailPresented: () -> Void
    let onVacancyViewed: () -> Void
    let onReviewLinkTapped: (ReviewLink) -> Void
    let onReviewViewerClosed: () -> Void
    let onSubmitReviewTapped: () -> Void

    @State private var hasTrackedDetailPresentation = false
    @State private var hasTrackedVacancyView = false
    @State private var activeReview: ReviewLink?
    @State private var lastViewedID: String?
    @Environment(\.openURL) private var openURL

    // MARK: - Computed Properties

    private var homepageURL: URL? { SchoolContact.homepage(kindergarten.homepage) }
    private var phoneURL: URL? { SchoolContact.phone(kindergarten.phone) }
    private var registryURL: URL? {
        SchoolContact.registry(name: kindergarten.name, province: kindergarten.sidoCode, district: kindergarten.sigunguCode)
    }

    private var mapURL: URL? {
        var components = URLComponents(string: "https://maps.apple.com/")
        components?.queryItems = [
            URLQueryItem(name: "ll", value: "\(kindergarten.location.lat),\(kindergarten.location.lng)"),
            URLQueryItem(name: "q", value: kindergarten.name),
        ]
        return components?.url
    }

    private var formattedEstablishDate: String? {
        guard kindergarten.establishDate.count == 8 else {
            return nil
        }

        let year = kindergarten.establishDate.prefix(4)
        let monthStart = kindergarten.establishDate.index(kindergarten.establishDate.startIndex, offsetBy: 4)
        let dayStart = kindergarten.establishDate.index(kindergarten.establishDate.startIndex, offsetBy: 6)
        let month = kindergarten.establishDate[monthStart..<dayStart]
        let day = kindergarten.establishDate.suffix(2)
        return "\(year).\(month).\(day)"
    }

    private var mealTypeLabel: String {
        switch kindergarten.mealType {
        case .direct:
            return "직영"
        case .outsourced:
            return "위탁"
        case .none:
            return "확인 전"
        }
    }

    private var buildingSummary: String {
        let year = kindergarten.buildingYear.map { "\($0)년" } ?? "연도 확인 전"
        if let floorInfo = kindergarten.floorInfo, !floorInfo.isEmpty {
            return "\(year) · \(floorInfo)"
        }
        return year
    }

    private var homepageSubtitle: String {
        guard let homepageURL else {
            return kindergarten.homepage ?? ""
        }

        return homepageURL.host(percentEncoded: false) ?? homepageURL.absoluteString
    }

    private var hasContactInfo: Bool {
        registryURL != nil || mapURL != nil || homepageURL != nil || phoneURL != nil
    }

    private var distanceLabel: String {
        kindergarten.distance >= 0 ? String(format: "직선 %.1fkm", kindergarten.distance) : "거리 확인 전"
    }

    private var districtName: String {
        let parts = kindergarten.address.split(separator: " ")
        guard parts.count >= 2 else { return "" }
        return String(parts[1])
    }

    private var contextualSubtitle: String {
        var segments: [String] = []
        if !districtName.isEmpty {
            segments.append(districtName)
        }
        segments.append(distanceLabel)
        return segments.joined(separator: " · ")
    }

    private var teacherRatioLabel: String {
        guard kindergarten.teacherCount > 0 else { return "확인 필요" }
        return String(format: "1:%.1f", Double(kindergarten.currentCount) / Double(kindergarten.teacherCount))
    }

    // MARK: - Body

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                sectionHeader
                if typeSize.isAccessibilitySize { decisionActions }
                Picker("유치원 상세", selection: $tab) {
                    Text("기본 정보").tag(Tab.information)
                    Text(reviews.isEmpty ? "후기" : "후기 \(reviews.count)").tag(Tab.reviews)
                }.pickerStyle(.segmented)
                switch tab {
                case .information:
                    DetailSectionCard(title: "운영 정보") {
                        VStack(alignment: .leading, spacing: 12) {
                            Label(kindergarten.hasAfterSchool ? "방과후 운영" : "방과후 운영 표기 없음", systemImage: "sun.max")
                            Label("통학차량 " + kindergarten.busLabel, systemImage: "bus")
                            Text("공시 운영시간은 실제 돌봄 자격과 차량 운행 시각을 보장하지 않아요.")
                                .font(.footnote).foregroundStyle(slateBlue)
                            if catalogIsStale {
                                Text("이전 공시 자료입니다. 최신 운영 조건은 원에 확인하세요.")
                                    .font(.footnote).foregroundStyle(slateBlue)
                            }
                        }.font(.subheadline)
                    }
                    consultationPicker
                    sectionVacancy
                    if hasContactInfo { sectionLinks }
                    sectionDetails
                    if !fitReasons.isEmpty {
                        ViewThatFits {
                            HStack { ForEach(fitReasons) { NativeBadge($0.text, tone: fitReasonTone($0.icon)) } }
                            VStack(alignment: .leading) { ForEach(fitReasons) { NativeBadge($0.text, tone: fitReasonTone($0.icon)) } }
                        }
                    }
                case .reviews:
                    sectionReviews
                    if let reviewsVersion {
                        Text("후기 목록 업데이트 \(formatDatePrefix(reviewsVersion))")
                            .font(.caption).foregroundStyle(slateSoft)
                    }
                }
            }
            .padding(20)
        }
        .background {
            NativeScreenBackground(topTintOpacity: 0.14)
        }
        .safeAreaInset(edge: .bottom) {
            if !typeSize.isAccessibilitySize { decisionActions }
        }
        #if canImport(SafariServices) && canImport(UIKit)
        .sheet(item: $activeReview, onDismiss: onReviewViewerClosed) { review in
            if let url = review.originalURL {
                ReviewBrowser(url: url).ignoresSafeArea()
            }
        }
        #endif
        .onAppear {
            guard !hasTrackedDetailPresentation else { return }
            hasTrackedDetailPresentation = true
            onDetailPresented()
        }
    }

    // MARK: - Section A: Header

    private var sectionHeader: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                Button { dismiss() } label: {
                    Image(systemName: "xmark").frame(width: 44, height: 44)
                }.accessibilityLabel("닫기").accessibilityIdentifier("detail.close")
                Spacer()
                Button(action: onToggleFavorite) {
                    Label(isFavorite ? "찜했어요" : "나중에 볼 원으로 찜", systemImage: isFavorite ? "heart.fill" : "heart")
                        .font(.subheadline.weight(.semibold)).frame(minHeight: 44)
                }.accessibilityLabel(isFavorite ? "찜 취소" : "찜하기")
            }.buttonStyle(.plain).foregroundStyle(jadeDeep)
            Text(kindergarten.name).font(.largeTitle.bold()).accessibilityAddTraits(.isHeader)
            Text("\(kindergarten.type.label) · \(contextualSubtitle)").font(.subheadline).foregroundStyle(slateBlue)
            Label("공시 운영시간  \(kindergarten.operationHours ?? "확인 필요")", systemImage: "clock")
                .font(.headline)
            Text("유치원알리미 · \(PublicDataManifest.dateLabel(catalogCheckedAt)) 확인")
                .font(.caption).foregroundStyle(slateBlue)
            Button {
                onFindBySchedule()
                dismiss()
            } label: {
                Label("우리 집 시간으로 찾기", systemImage: "clock.badge.checkmark")
                    .font(.subheadline.bold()).frame(minHeight: 44)
            }
            .accessibilityHint("이 유치원 주변에서 희망 등원과 하원 시각을 지정해요.")
            .onAppear(perform: onScheduleEntry)
            Text("찜하면 나중에 다시 보고, 비교에 담으면 지금 최대 세 곳의 차이를 볼 수 있어요.")
                .font(.footnote).foregroundStyle(slateBlue)
        }
    }

    private var consultationPicker: some View {
        ConsultationPickerButton(schools: [kindergarten], source: .detail) {
            onOpenQuestions()
            dismiss()
        }
    }

    private var decisionActions: some View {
        let layout = typeSize.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 8))
            : AnyLayout(HStackLayout(spacing: 10))
        return layout {
            if let phoneURL {
                Link(destination: phoneURL) {
                    if typeSize.isAccessibilitySize {
                        Label("유치원에 전화하기", systemImage: "phone").frame(minHeight: 48)
                    } else {
                        Image(systemName: "phone").frame(width: 48, height: 48)
                            .background(mistWhite, in: RoundedRectangle(cornerRadius: 14))
                    }
                }.accessibilityLabel("유치원에 전화하기")
            }
            Button(action: onToggleCompare) {
                Label(isCompared ? "비교에서 빼기" : (compareCount == 3 ? "한 곳 교체하기" : "이 원 비교에 담기"), systemImage: isCompared ? "minus" : "plus")
                    .frame(maxWidth: .infinity, minHeight: 48)
                    .foregroundStyle(emphasizeComparison ? Color.white : jadeDeep)
                    .background(emphasizeComparison ? jadeDeep : mistWhite, in: RoundedRectangle(cornerRadius: 14))
            }
            .onAppear(perform: onComparisonPresented)
            .accessibilityIdentifier("detail.toggleCompare")
            .accessibilityValue(isCompared ? "비교에 담김" : "비교에 없음")
            if compareCount >= 1 {
                Button(compareCount == 1 ? "둘째 원 찾기" : "비교표 보기") { dismiss(); onNavigateToCompare() }.frame(minHeight: 44)
            }
        }.font(.subheadline.bold()).buttonStyle(.plain).foregroundStyle(jadeDeep)
            .padding(.horizontal, 20).padding(.vertical, 8).background(.regularMaterial)
    }

    // MARK: - Section C: Vacancy Detail

    private var sectionVacancy: some View {
        DetailSectionCard(title: "공식 결원정보") {
            VStack(alignment: .leading, spacing: 10) {
                if let availability = vacancyAvailability, availability.isOutsidePublicationPeriod {
                    Text(availability.statusLabel()).font(.headline)
                    Text(availability.announcement()).font(.subheadline).foregroundStyle(slateBlue)
                } else if vacancyIsExpired {
                    Text("공개 기간이 아니거나 확인 후 72시간이 지나 인원 표시를 보류했어요.").font(.subheadline)
                } else if let summary = vacancySummary {
                    Text("공시 결원 \(summary.vacancyCount)명").font(.headline)
                    ForEach(summary.detail) { row in
                        VacancyBarRow(
                            label: row.age,
                            vacancy: row.vacancyCount
                        )
                    }
                    if let updatedAt = summary.updatedAt {
                        Text("기준: \(summary.aidYear)학년도 · 업데이트 \(updatedAt)")
                            .font(.caption2)
                            .foregroundStyle(slateSoft)
                            .padding(.top, 4)
                    }
                } else if isVacancyLoading {
                    ProgressView("결원정보 확인 중")
                } else if vacancyError == nil {
                    Text("이 원의 결원정보를 확인할 수 없어요. 모집 여부는 원에 문의해 주세요.")
                        .font(.subheadline).foregroundStyle(slateBlue)
                }
                if let vacancyError {
                    Text(vacancyError + " 더보기에서 다시 확인할 수 있어요.")
                        .font(.subheadline).foregroundStyle(slateBlue)
                }
                Text("공시 인원과 실제 모집 여부는 다를 수 있어요.")
                    .font(.footnote).foregroundStyle(slateBlue)
                if let phoneURL {
                    Link(destination: phoneURL) {
                        Label("모집 여부 전화 확인", systemImage: "phone").frame(minHeight: 44)
                    }.accessibilityIdentifier("detail.verifyAdmission")
                } else if let registryURL {
                    Link("유치원알리미에서 전화번호 확인", destination: registryURL).frame(minHeight: 44)
                }
            }
        }
        .onChange(of: isVacancyLoading, initial: true) { _, loading in
            guard !loading, !hasTrackedVacancyView else { return }
            hasTrackedVacancyView = true
            onVacancyViewed()
        }
    }

    // MARK: - Section D: Details Grid

    private var sectionDetails: some View {
        DetailSectionCard(title: "상세 정보") {
            VStack(alignment: .leading, spacing: 16) {
                VStack(alignment: .leading, spacing: 8) {
                    Text("운영")
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(slateSoft)
                    LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())], spacing: 10) {
                        DetailFactCard(title: "현원 / 비교 기준 정원", value: "\(kindergarten.currentCount) / \(kindergarten.capacity)명")
                        DetailFactCard(title: "교사 대 원아", value: teacherRatioLabel)
                        DetailFactCard(title: "정원 1인당 교실 면적", value: kindergarten.areaPerChild > 0 ? String(format: "%.1fm²", kindergarten.areaPerChild) : "확인 필요")
                        DetailFactCard(title: "직위별 교사 수 합계", value: kindergarten.teacherCountLabel)
                        DetailFactCard(title: "이 원에서 4년 이상 근무한 교사", value: kindergarten.tenureCountLabel)
                        DetailFactCard(title: "급식", value: mealTypeLabel)
                        DetailFactCard(title: "설립", value: formattedEstablishDate ?? kindergarten.establishDate)
                    }
                    Text(kindergarten.capacityBreakdown).font(.footnote)
                    Text(Kindergarten.capacityRule + " 현재 모집 여부는 원에 확인하세요.")
                        .font(.caption).foregroundStyle(slateSoft)
                    Text("직위와 근속연수는 공시 집계 기준이 달라요. 두 수치를 합산하거나 비율로 계산할 수 없어요.")
                        .font(.caption)
                        .foregroundStyle(slateSoft)
                }

                VStack(alignment: .leading, spacing: 8) {
                    Text("시설")
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(slateSoft)
                    LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())], spacing: 10) {
                        DetailFactCard(title: "건물", value: buildingSummary)
                        DetailFactCard(title: "실내체육장", value: kindergarten.gymLabel)
                        DetailFactCard(title: "실외놀이터 면적", value: kindergarten.outdoorAreaLabel)
                        DetailFactCard(title: "CCTV", value: kindergarten.cameraCountLabel)
                    }
                }
            }
        }
    }

    // MARK: - Section E: Reviews

    private var sectionReviews: some View {
        DetailSectionCard(title: reviews.isEmpty ? "후기" : "후기 (\(reviews.count)건)") {
            VStack(alignment: .leading, spacing: 10) {
                if isReviewsLoading && reviews.isEmpty {
                    ProgressView("후기 확인 중")
                } else if reviewError != nil && reviews.isEmpty {
                    Text("후기 목록을 불러오지 못했어요.").foregroundStyle(slateBlue)
                } else if reviews.isEmpty {
                    reviewEmptyState
                } else {
                    Text("공개 표시는 수집 당시 기준이에요. 원문 사이트에서 로그인을 요청할 수 있어요.")
                        .font(.footnote).foregroundStyle(slateBlue)
                    if let reviewError {
                        Text(reviewError).font(.footnote).foregroundStyle(slateBlue)
                    }
                    ForEach(showAllReviews ? reviews : Array(reviews.prefix(3))) { review in
                        if let url = review.originalURL {
                            Button {
                                onReviewLinkTapped(review)
                                lastViewedID = review.id
                                #if canImport(SafariServices) && canImport(UIKit)
                                activeReview = review
                                #else
                                openURL(url)
                                #endif
                            } label: {
                                ReviewCard(review: review, schoolName: kindergarten.name)
                            }
                            .buttonStyle(.plain)
                            .accessibilityHint("외부 원문 열기")
                            if lastViewedID == review.id {
                                consultationPicker
                                Button(action: onToggleFavorite) {
                                    Label(isFavorite ? "이 원 찜 취소" : "이 원 찜하기",
                                          systemImage: isFavorite ? "heart.fill" : "heart")
                                        .frame(minHeight: 44)
                                }.font(.subheadline.weight(.semibold))
                            }
                        }
                    }

                    if reviews.count > 3 {
                        Button {
                            withAnimation(.spring(duration: 0.35, bounce: 0.12)) {
                                showAllReviews.toggle()
                            }
                        } label: {
                            HStack(spacing: 6) {
                                Text(showAllReviews ? "접기" : "전체 후기 보기 (\(reviews.count)건)")
                                    .font(.footnote.weight(.semibold))
                                Image(systemName: showAllReviews ? "chevron.up" : "chevron.down")
                                    .font(.caption2.weight(.bold))
                            }
                            .foregroundStyle(jadeDeep)
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 10)
                        }
                        .buttonStyle(.plain)
                    }
                }

                if !reviews.isEmpty {
                    submitReviewLink(title: "잘못된 원문 정정 요청·후기 제보")
                }
            }
        }
    }

    /// 후기가 없을 때의 화면.
    ///
    /// 안내 문구만 두고 끝내지 않고 제보 경로로 연결한다.
    private var reviewEmptyState: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("아직 등록된 후기가 없어요.")
                .font(.subheadline)
                .foregroundStyle(slateBlue)

            if reviewSubmissionURL != nil {
                Text("이 유치원에 대해 쓴 블로그나 카페 글을 보신 적 있다면 링크를 알려주세요. 확인 후 다른 학부모에게도 보여드릴게요.")
                    .font(.footnote)
                    .foregroundStyle(slateSoft)
                    .fixedSize(horizontal: false, vertical: true)
            }

            submitReviewLink(title: "후기 링크 알려주기")
        }
    }

    /// 제보 폼 진입점. 폼이 설정되지 않은 빌드에서는 아무것도 렌더링하지 않는다.
    @ViewBuilder
    private func submitReviewLink(title: String) -> some View {
        if let reviewSubmissionURL {
            Link(destination: reviewSubmissionURL) {
                HStack(spacing: 8) {
                    Image(systemName: "plus.bubble")
                        .font(.footnote.weight(.semibold))
                    Text(title)
                        .font(.footnote.weight(.semibold))
                    Spacer(minLength: 0)
                    Image(systemName: "arrow.up.right")
                        .font(.caption2.weight(.bold))
                }
                .foregroundStyle(jadeDeep)
                .padding(.vertical, 11)
                .padding(.horizontal, 14)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(
                    RoundedRectangle(cornerRadius: CornerRadius.medium, style: .continuous)
                        .fill(jadeGreen.opacity(0.12))
                )
            }
            .buttonStyle(.plain)
            .simultaneousGesture(TapGesture().onEnded {
                onSubmitReviewTapped()
            })
            .accessibilityLabel(Text(title))
        }
    }

    // MARK: - Section F: Quick Links

    private var sectionLinks: some View {
        DetailSectionCard(title: "바로가기") {
            VStack(spacing: 10) {
                if let registryURL {
                    Link(destination: registryURL) {
                        DetailLinkRow(
                            title: phoneURL == nil ? "유치원알리미에서 전화번호 확인" : "유치원알리미에서 공시 확인",
                            subtitle: "검색 결과의 유치원 이름과 주소를 확인하세요.",
                            systemImage: "doc.text.magnifyingglass"
                        )
                    }
                    .buttonStyle(.plain)
                }

                if let mapURL {
                    Link(destination: mapURL) {
                        DetailLinkRow(
                            title: "지도에서 보기",
                            subtitle: kindergarten.address,
                            systemImage: "map.fill"
                        )
                    }
                    .buttonStyle(.plain)
                }

                if let homepageURL {
                    Link(destination: homepageURL) {
                        DetailLinkRow(
                            title: "홈페이지",
                            subtitle: homepageSubtitle,
                            systemImage: "globe"
                        )
                    }
                    .buttonStyle(.plain)
                }

                if let phoneURL, let phone = kindergarten.phone {
                    Link(destination: phoneURL) {
                        DetailLinkRow(
                            title: "전화하기",
                            subtitle: phone,
                            systemImage: "phone.fill"
                        )
                    }
                    .buttonStyle(.plain)
                }
            }
        }
    }

    private func formatDatePrefix(_ isoString: String) -> String {
        let dateOnly = String(isoString.prefix(10))
        if dateOnly.count == 10, dateOnly.contains("-") {
            return dateOnly
        }
        return isoString
    }
}

private func fitReasonTone(_ icon: String) -> NativeBadge.Tone {
    switch icon {
    case "jade": return .jade
    case "sun": return .sun
    case "sand": return .sand
    default: return .slate
    }
}

// MARK: - VacancyBarRow

private struct VacancyBarRow: View {
    let label: String
    let vacancy: Int

    private var hasVacancy: Bool { vacancy > 0 }

    private var shortLabel: String {
        if label.contains("혼합") {
            return "혼합"
        }
        return label
            .replacingOccurrences(of: "만", with: "")
            .replacingOccurrences(of: "세", with: "세")
    }

    var body: some View {
        HStack(spacing: 10) {
            Text(shortLabel)
                .font(.subheadline)
                .foregroundStyle(slateBlue)
                .lineLimit(1)
                .frame(width: 36, alignment: .leading)

            RoundedRectangle(cornerRadius: 4, style: .continuous)
                .fill(hasVacancy ? jadeGreen : coralRed)
                .frame(height: 8)

            Text("공시 \(vacancy)명")
                .font(.caption.weight(.semibold))
                .foregroundStyle(hasVacancy ? jadeDeep : coralRed)
                .frame(width: 64, alignment: .trailing)
        }
    }
}

// MARK: - Sub-components

private struct DetailSectionCard<Content: View>: View {
    let title: String
    @ViewBuilder let content: Content

    init(title: String, @ViewBuilder content: () -> Content) {
        self.title = title
        self.content = content()
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text(title)
                .font(.headline.weight(.semibold))
                .foregroundStyle(inkBlack)
            content
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .nativeSectionPanel()
    }
}

private struct DetailLinkRow: View {
    let title: String
    let subtitle: String
    let systemImage: String

    var body: some View {
        HStack(spacing: 12) {
            ZStack {
                Circle()
                    .fill(jadeGreen.opacity(0.16))
                    .frame(width: 36, height: 36)
                Image(systemName: systemImage)
                    .font(.callout.weight(.bold))
                    .foregroundStyle(jadeDeep)
            }

            VStack(alignment: .leading, spacing: 4) {
                Text(title)
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(inkBlack)
                Text(subtitle)
                    .font(.caption)
                    .foregroundStyle(slateBlue)
                    .lineLimit(1)
            }

            Spacer()
            Image(systemName: "arrow.up.right.square")
                .foregroundStyle(slateSoft)
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .solidPanel(cornerRadius: CornerRadius.medium, tint: paperWhite)
    }
}

private struct DetailFactCard: View {
    let title: String
    let value: String

    var body: some View {
        NativeMetricTile(label: title, value: value)
    }
}

private struct ReviewCard: View {
    let review: ReviewLink
    let schoolName: String

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack {
                Text(review.sourceName ?? review.source).foregroundStyle(jadeDeep)
                Text(review.access.label).foregroundStyle(inkBlack)
                Spacer()
                Image(systemName: "arrow.up.right.square").foregroundStyle(jadeDeep)
            }.font(.caption.weight(.semibold))
            Text(review.evidenceLabel).font(.caption.weight(.semibold)).foregroundStyle(slateBlue)
            Text(review.title).font(.headline).foregroundStyle(inkBlack)
            Text(review.dateLabel).font(.caption).foregroundStyle(slateBlue)
            if let note = review.identityNote(schoolName: schoolName) {
                Text(note).font(.footnote.weight(.semibold)).foregroundStyle(inkBlack)
            } else if !review.snippet.isEmpty {
                Text("출처 설명  " + review.snippet).font(.footnote).foregroundStyle(slateBlue).lineLimit(3)
            }
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .solidPanel(cornerRadius: CornerRadius.medium, tint: paperWhite)
    }
}

#if canImport(SafariServices) && canImport(UIKit)
/// Keep the underlying school, expanded list and scroll position alive during navigation.
private struct ReviewBrowser: UIViewControllerRepresentable {
    let url: URL
    func makeUIViewController(context: Context) -> SFSafariViewController { SFSafariViewController(url: url) }
    func updateUIViewController(_ controller: SFSafariViewController, context: Context) {}
}
#endif
