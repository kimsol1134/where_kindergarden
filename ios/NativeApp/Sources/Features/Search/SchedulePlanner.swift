import Domain
import Models
import Services
import SwiftUI

/// One submitted search travels with its navigation destination, including when
/// SwiftUI constructs that destination in the same update as the button tap.
@Observable
private final class ScheduleComparison: Hashable {
    let flowID: String
    let candidates: [ScheduleCandidate]
    let hours: SchoolHours
    let location: String
    let radius: Double
    let recovery: ScheduleRecovery?
    var selected: [ScheduleCandidate]
    var didReport = false

    init(flowID: String, candidates: [ScheduleCandidate], hours: SchoolHours, location: String, radius: Double,
         recovery: ScheduleRecovery?) {
        self.flowID = flowID
        self.candidates = candidates
        self.hours = hours
        self.location = location
        self.radius = radius
        self.recovery = recovery
        selected = Array(candidates.prefix(CompareSelection.limit))
    }

    static func == (lhs: ScheduleComparison, rhs: ScheduleComparison) -> Bool { lhs === rhs }
    func hash(into hasher: inout Hasher) { hasher.combine(ObjectIdentifier(self)) }
}

struct SchedulePlanner: View {
    private enum Step: Hashable { case compare(ScheduleComparison), questions(ScheduleComparison) }
    private enum Sheet: Identifiable {
        case place, clock(arrival: Bool), replace(String, ScheduleComparison)
        var id: String {
            switch self {
            case .place: "place"
            case .clock(let arrival): arrival ? "arrival" : "departure"
            case .replace(let id, _): id
            }
        }
    }

    let viewModel: SearchViewModel
    @Environment(\.dismiss) private var dismiss
    @Environment(\.dynamicTypeSize) private var dynamicTypeSize
    @Environment(ConsultationStore.self) private var store
    @State private var steps: [Step] = []
    @State private var sheet: Sheet?
    @State private var center: Coordinates
    @State private var location: String
    @State private var radius: Double
    @State private var arrival = 510
    @State private var departure = 1110
    @State private var nextFlowID = UUID().uuidString
    @State private var reportedEntry = false
    @State private var selectedQuestions: Set<String> = []

    init(viewModel: SearchViewModel) {
        self.viewModel = viewModel
        _center = State(initialValue: viewModel.scheduleAnchor?.location ?? viewModel.userLocation)
        _location = State(initialValue: viewModel.scheduleAnchor?.name ?? viewModel.locationLabel)
        _radius = State(initialValue: viewModel.filters.radiusKM)
    }

    private var hours: SchoolHours? { SchoolHours(start: arrival, end: departure) }

    var body: some View {
        NavigationStack(path: $steps) {
            inputScreen
                .navigationTitle("등·하원 시간")
                .navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItem(placement: .topBarLeading) {
                        Button("닫기", systemImage: "xmark") { dismiss() }
                    }
                }
                .navigationDestination(for: Step.self) { step in
                    switch step {
                    case .compare(let result): compareScreen(result)
                    case .questions(let result): questionsScreen(result)
                    }
                }
        }
        .tint(jadeDeep)
        .onAppear {
            guard !reportedEntry else { return }
            reportedEntry = true
            viewModel.trackSchedulePlanner(flowID: nextFlowID)
        }
        .sheet(item: $sheet) { choice in
            switch choice {
            case .place:
                SchedulePlacePicker(viewModel: viewModel, center: center) { place in
                    center = place.coordinates
                    location = place.title
                }
            case .clock(let isArrival):
                ScheduleClockPicker(title: isArrival ? "등원 시각" : "하원 시각",
                                    initial: isArrival ? arrival : departure) { minutes in
                    if isArrival { arrival = minutes } else { departure = minutes }
                }
                .presentationDetents([.height(320), .large])
            case .replace(let id, let result):
                NavigationStack {
                    List(result.candidates.filter { candidate in !result.selected.contains { $0.id == candidate.id } }) { replacement in
                        Button {
                            if let index = result.selected.firstIndex(where: { $0.id == id }) {
                                selectedQuestions.subtract(options(for: result.selected[index], hours: result.hours).map(\.id))
                                result.selected[index] = replacement
                                result.selected.sort { $0.school.distance < $1.school.distance }
                            }
                            sheet = nil
                        } label: {
                            VStack(alignment: .leading, spacing: 4) {
                                Text(replacement.school.name).font(.headline)
                                Text("\(replacement.school.operationHours ?? "") · \(replacement.school.distance, specifier: "%.1f")km")
                                    .font(.subheadline).foregroundStyle(.secondary)
                            }
                        }
                    }
                    .navigationTitle("대신 비교할 원")
                    .navigationBarTitleDisplayMode(.inline)
                    .toolbar { Button("닫기") { sheet = nil } }
                }
            }
        }
    }

    private var inputScreen: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 20) {
                VStack(spacing: 0) {
                    clockRow("등원", icon: "sunrise.fill", minute: arrival, isArrival: true)
                    Divider()
                    clockRow("하원", icon: "sunset.fill", minute: departure, isArrival: false)
                }
                .padding(.horizontal, 18).solidPanel(cornerRadius: 20)

                if hours == nil {
                    Label("하원 시각을 등원보다 늦게 선택해 주세요.", systemImage: "clock.badge.exclamationmark")
                        .font(.subheadline).foregroundStyle(.red)
                }

                HStack {
                    Button { sheet = .place } label: {
                        Label(location, systemImage: "mappin.and.ellipse")
                            .font(.subheadline.weight(.semibold)).multilineTextAlignment(.leading)
                    }
                    Spacer()
                    Menu {
                        ForEach(Array(Set([1, 2, 3, 5, 10, radius])).sorted(), id: \.self) { value in
                            Button("반경 \(Int(value))km") { radius = value }
                        }
                    } label: {
                        Text("반경 \(Int(radius))km").font(.subheadline) + Text(" ⌄")
                    }
                }
                .padding(.horizontal, 16).frame(minHeight: 48)
                .background(jadeGreen.opacity(0.1), in: RoundedRectangle(cornerRadius: 16))

                Image("ScheduleDay", bundle: .main).resizable().scaledToFit()
                    .clipShape(RoundedRectangle(cornerRadius: 18))
                    .accessibilityHidden(true)
                Text("공시 운영시간에 희망 시간대가 포함되는 원을 찾아요. 실제 돌봄 자격·별도 신청과 통학차량 시각은 원에 확인해 주세요.")
                    .font(.subheadline).foregroundStyle(slateSoft)
                if !viewModel.hasScheduleCatalog {
                    if let message = viewModel.catalogError {
                        Text(message).font(.footnote)
                        Button("목록 다시 받기") { Task { await viewModel.loadCatalog() } }
                    } else { ProgressView("유치원 목록 불러오는 중") }
                }
            }.padding(20)
        }
        .background { NativeScreenBackground() }
        .safeAreaInset(edge: .bottom) {
            primary("시간 맞는 원 찾기", enabled: hours != nil && viewModel.hasScheduleCatalog) { search() }
        }
    }

    private func clockRow(_ label: String, icon: String, minute: Int, isArrival: Bool) -> some View {
        Button { sheet = .clock(arrival: isArrival) } label: {
            HStack(spacing: 12) {
                Image(systemName: icon).foregroundStyle(isArrival ? sunYellow : amberOrange)
                Text(label).font(.title3.bold()).foregroundStyle(inkBlack)
                Spacer()
                Text(SchoolHours.clock(minute)).font(.title.bold()).monospacedDigit().foregroundStyle(inkBlack)
                Image(systemName: "chevron.down").font(.caption.weight(.semibold))
            }
            .padding(.vertical, 18).contentShape(Rectangle())
        }
        .accessibilityLabel("\(label) 시각 \(SchoolHours.clock(minute))")
    }

    private func search(_ action: SearchViewModel.ScheduleAction = .submit) {
        guard let hours, viewModel.hasScheduleCatalog else { return }
        let flowID = nextFlowID
        nextFlowID = UUID().uuidString
        let candidates = viewModel.nearbySchedules(center: center, radius: radius, hours: hours,
                                                   flowID: flowID, action: action)
        let preview = candidates.isEmpty
            ? viewModel.previewScheduleChanges(near: center, radius: radius, hours: hours) : nil
        selectedQuestions.removeAll()
        steps = [.compare(ScheduleComparison(flowID: flowID, candidates: candidates, hours: hours,
                                             location: location, radius: radius, recovery: preview))]
    }

    private func adjustments(_ preview: ScheduleRecovery) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            if preview.unknownCount > 0 {
                Text("운영시간을 확인할 수 없는 \(preview.unknownCount)곳은 후보 수에서 제외했어요.")
                    .font(.footnote).foregroundStyle(slateBlue)
            }
            if let wider = preview.widerRadius {
                Button("반경 \(Int(wider))km로 넓히기 · \(preview.widerCount)곳") {
                    radius = wider
                    search(.expand)
                }.frame(minHeight: 44)
            }
            Text("시각을 조정하면").font(.headline)
            Text("선택한 경우에만 아래 시각으로 다시 검색해요.")
                .font(.footnote).foregroundStyle(slateBlue)
            ForEach(preview.adjustments) { option in
                Button {
                    arrival = option.hours.start
                    departure = option.hours.end
                    search(.adjust)
                } label: {
                    HStack {
                        VStack(alignment: .leading, spacing: 3) {
                            Text(option.label).font(.subheadline.bold())
                            Text(option.hours.label).font(.footnote).monospacedDigit()
                        }
                        Spacer()
                        Text("\(option.count)곳").bold()
                        Image(systemName: "chevron.right").accessibilityHidden(true)
                    }.frame(minHeight: 48).contentShape(Rectangle())
                }
                .disabled(option.count == 0)
            }
        }
        .nativeSectionPanel()
    }

    private func compareScreen(_ result: ScheduleComparison) -> some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                let row = dynamicTypeSize.isAccessibilitySize
                    ? AnyLayout(VStackLayout(alignment: .leading, spacing: 4))
                    : AnyLayout(HStackLayout(alignment: .center, spacing: 8))
                row {
                    VStack(alignment: .leading, spacing: 5) {
                        Text("\(SchoolHours.clock(result.hours.start)) 등원 · \(SchoolHours.clock(result.hours.end)) 하원")
                            .font(.title3.bold()).monospacedDigit()
                            .accessibilityAddTraits(.isHeader)
                        Text("\(result.location) · 반경 \(Int(result.radius))km · 가까운 순")
                            .font(.footnote).foregroundStyle(slateSoft)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    Button("조건 수정") { steps.removeAll() }
                        .font(.subheadline).frame(minHeight: 44)
                }
                if result.selected.isEmpty {
                    Label("공시 시간에 맞는 원을 찾지 못했어요.", systemImage: "clock.badge.questionmark")
                        .font(.headline)
                    if let preview = result.recovery { adjustments(preview) }
                } else {
                    Text("공시 기준 \(result.candidates.count)곳 중 \(result.selected.count)곳을 비교해요.")
                        .font(.headline)
                    Text("실제 아침·연장 돌봄 대상과 통학차량 시각은 원에 확인하세요.")
                        .font(.footnote).foregroundStyle(slateBlue)
                    ScheduleComparisonChart(candidates: result.selected, requested: result.hours,
                                            canReplace: result.candidates.count > result.selected.count,
                                            onReplace: { sheet = .replace($0, result) })
                }
            }.padding(20)
        }
        .navigationTitle(result.selected.isEmpty ? "검색 결과" : "운영시간 비교")
        .navigationBarTitleDisplayMode(.inline)
        .background { NativeScreenBackground() }
        .safeAreaInset(edge: .bottom) {
            if result.selected.isEmpty { primary("시간 바꾸기") { steps.removeAll() } }
            else { primary(viewModel.consultationActionTitle) { steps.append(.questions(result)) } }
        }
        .onAppear {
            guard !result.didReport else { return }
            result.didReport = true
            viewModel.trackScheduleResults(count: result.candidates.count, flowID: result.flowID)
        }
    }

    private func options(for candidate: ScheduleCandidate, hours: SchoolHours) -> [ConsultationQuestion] {
        ConsultationQuestion.choices(for: candidate.school, requested: hours)
    }

    private func questionsScreen(_ result: ScheduleComparison) -> some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                ForEach(result.selected) { candidate in
                    ScheduleQuestionCard(name: candidate.school.name,
                                         options: options(for: candidate, hours: result.hours),
                                         savedIDs: Set(store.questions.map(\.id)),
                                         selected: $selectedQuestions)
                }
                Label("찜한곳에서 다시 볼 수 있어요.", systemImage: "heart")
                    .font(.footnote).foregroundStyle(slateSoft)
            }.padding(20)
        }
        .navigationTitle("상담 질문")
        .navigationBarTitleDisplayMode(.inline)
        .background { NativeScreenBackground() }
        .safeAreaInset(edge: .bottom) {
            primary("질문 \(selectedQuestions.count)개 저장", enabled: !selectedQuestions.isEmpty) {
                let chosen = result.selected.flatMap { options(for: $0, hours: result.hours) }.filter { selectedQuestions.contains($0.id) }
                guard store.save(chosen, flowID: result.flowID) > 0 else { return }
                dismiss()
                viewModel.openSavedConsultations()
            }
        }
    }

    private func primary(_ title: String, enabled: Bool = true, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(title).font(.headline).frame(maxWidth: .infinity, minHeight: 50)
                .foregroundStyle(.white)
                .background(enabled ? jadeDeep : slateSoft,
                            in: RoundedRectangle(cornerRadius: 16))
        }
        .disabled(!enabled).padding(.horizontal, 20).padding(.vertical, 8)
        .background(.regularMaterial)
    }
}
