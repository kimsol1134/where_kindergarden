import Models
import Domain
import SwiftUI

struct ScheduleClockPicker: View {
    let title: String
    let onSelect: (Int) -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var hour: Int
    @State private var minute: Int

    init(title: String, initial: Int, onSelect: @escaping (Int) -> Void) {
        self.title = title
        self.onSelect = onSelect
        _hour = State(initialValue: initial / 60)
        _minute = State(initialValue: initial % 60)
    }

    var body: some View {
        NavigationStack {
            HStack {
                Picker("시", selection: $hour) {
                    ForEach(0..<24, id: \.self) { Text("\($0)시").tag($0) }
                }
                Picker("분", selection: $minute) {
                    ForEach(Array(stride(from: 0, to: 60, by: 5)), id: \.self) { Text("\($0)분").tag($0) }
                }
            }
            .pickerStyle(.wheel)
            .navigationTitle(title).navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("취소") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("적용") { onSelect(hour * 60 + minute); dismiss() }
                }
            }
        }
    }
}

struct SchedulePlacePicker: View {
    let viewModel: SearchViewModel
    let center: Coordinates
    var allowsCorrection = false
    let onSelect: (SearchSuggestion) -> Void
    @State private var markedCorrection = false
    @Environment(\.dismiss) private var dismiss
    @State private var query = ""
    @State private var local: [SearchSuggestion] = []
    @State private var remote: [SearchSuggestion] = []
    @State private var loading = false
    @State private var message: String?

    var body: some View {
        NavigationStack {
            List {
                if allowsCorrection {
                    Section {
                        Toggle("표시된 동네가 달라서 바꿔요", isOn: $markedCorrection)
                            .accessibilityIdentifier("search.reportArea")
                    } footer: {
                        Text("선택 사항이에요. 이 항목을 켜고 새 장소를 고르면 정정했다는 사실을 기록해요.")
                    }
                }
                if query.trimmingCharacters(in: .whitespacesAndNewlines).count < 2 {
                    Text("동네, 주소 또는 가까운 유치원을 두 글자 이상 입력해 주세요.").foregroundStyle(.secondary)
                    rows("최근 지역", viewModel.recentSearchSuggestions)
                } else {
                    rows("주소·장소", remote)
                    rows("유치원 위치", local)
                    if loading { ProgressView("장소 찾는 중") }
                    else if remote.isEmpty && local.isEmpty { Text(message ?? "다른 동네나 유치원 이름으로 찾아보세요.") }
                }
            }
            .searchable(text: $query, prompt: "동네 또는 유치원")
            .navigationTitle("검색할 위치").navigationBarTitleDisplayMode(.inline)
            .toolbar { Button("닫기") { dismiss() } }
            .task(id: query) {
                let term = query.trimmingCharacters(in: .whitespacesAndNewlines)
                remote = []; local = []; loading = false; message = nil
                guard term.count >= 2, let last = term.last,
                      !SearchQueryPolicy.isIncompleteHangulJamo(last) else { return }
                loading = true
                do { try await Task.sleep(for: .milliseconds(250)) } catch { return }
                local = viewModel.scheduleLocalPlaces(query: term, near: center)
                let places = await viewModel.placeSuggestions(query: term, near: center)
                guard !Task.isCancelled else { return }
                remote = places.suggestions
                message = places.message
                loading = false
            }
        }
    }

    @ViewBuilder private func rows(_ title: String, _ items: [SearchSuggestion]) -> some View {
        if !items.isEmpty {
            Section(title) {
                ForEach(items) { place in
                    Button {
                        if allowsCorrection && markedCorrection { viewModel.reportAreaCorrection() }
                        onSelect(place); dismiss()
                    } label: {
                        VStack(alignment: .leading, spacing: 4) {
                            Text(place.title).foregroundStyle(.primary)
                            if let subtitle = place.subtitle { Text(subtitle).font(.caption).foregroundStyle(.secondary) }
                        }
                    }
                }
            }
        }
    }
}
