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
    var selected: [ScheduleCandidate]
    var didReport = false

    init(flowID: String, candidates: [ScheduleCandidate], hours: SchoolHours, location: String, radius: Double) {
        self.flowID = flowID
        self.candidates = candidates
        self.hours = hours
        self.location = location
        self.radius = radius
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
    @State private var selectedQuestions: Set<String> = []

    init(viewModel: SearchViewModel) {
        self.viewModel = viewModel
        _center = State(initialValue: viewModel.userLocation)
        _location = State(initialValue: viewModel.locationLabel)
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
                Text("공시 운영시간을 기준으로 찾아요. 실제 등·하원과 돌봄 이용 조건은 원에 확인해 주세요.")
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

    private func search() {
        guard let hours, viewModel.hasScheduleCatalog else { return }
        let flowID = UUID().uuidString
        let candidates = viewModel.nearbySchedules(center: center, radius: radius, hours: hours, flowID: flowID)
        selectedQuestions.removeAll()
        steps = [.compare(ScheduleComparison(flowID: flowID, candidates: candidates, hours: hours,
                                             location: location, radius: radius))]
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
                    ContentUnavailableView("맞는 원을 찾지 못했어요", systemImage: "clock.badge.questionmark",
                                           description: Text("시간을 바꾸거나 검색 반경을 넓혀 보세요."))
                    if let larger = [2.0, 3, 5, 10].first(where: { $0 > result.radius }) {
                        Button("반경 \(Int(larger))km로 넓히기") { radius = larger; search() }
                            .buttonStyle(.bordered)
                    }
                } else {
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
            else { primary("확인할 항목 고르기") { steps.append(.questions(result)) } }
        }
        .onAppear {
            guard !result.didReport else { return }
            result.didReport = true
            viewModel.trackScheduleResults(count: result.candidates.count, flowID: result.flowID)
        }
    }

    private func options(for candidate: ScheduleCandidate, hours: SchoolHours) -> [ConsultationQuestion] {
        let kinds: [ConsultationQuestion.Kind] = candidate.hours.end == hours.end
            ? [.departure, .arrival, .vacation] : [.arrival, .departure, .vacation]
        return kinds.map { ConsultationQuestion(schoolID: candidate.id, schoolName: candidate.school.name, kind: $0, hours: hours) }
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
                store.save(chosen, flowID: result.flowID)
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
