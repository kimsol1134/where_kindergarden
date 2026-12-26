import Models
import Services
import SwiftUI

struct ScheduleQuestionCard: View {
    let name: String
    let options: [ConsultationQuestion]
    let savedIDs: Set<String>
    @Binding var selected: Set<String>
    @State private var expanded = false

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(name).font(.headline).accessibilityAddTraits(.isHeader)
            ForEach(expanded ? options : Array(options.prefix(1))) { question in
                let saved = savedIDs.contains(question.id)
                Button {
                    if !selected.insert(question.id).inserted { selected.remove(question.id) }
                } label: {
                    HStack(alignment: .firstTextBaseline, spacing: 10) {
                        Image(systemName: saved || selected.contains(question.id) ? "checkmark.square.fill" : "square")
                            .foregroundStyle(saved || selected.contains(question.id) ? jadeDeep : slateSoft)
                        VStack(alignment: .leading, spacing: 3) {
                            Text(question.text).foregroundStyle(inkBlack)
                            if saved { Text("저장됨").font(.caption).foregroundStyle(slateSoft) }
                        }
                        Spacer(minLength: 0)
                    }.frame(minHeight: 44).contentShape(Rectangle())
                }
                .disabled(saved)
                .accessibilityIdentifier("questions.choice." + question.id)
                .accessibilityValue(saved ? "이미 저장됨" : selected.contains(question.id) ? "선택됨" : "선택 안 됨")
            }
            Button(expanded ? "다른 질문 접기" : "다른 질문 보기") { expanded.toggle() }
                .font(.footnote.weight(.semibold)).frame(minHeight: 44)
        }.padding(16).solidPanel(cornerRadius: 18)
    }
}

/// Shared by the detail, review return and comparison surfaces.
struct ConsultationPickerButton: View {
    let schools: [Kindergarten]
    let source: ConsultationStore.Source
    let onOpen: () -> Void
    @Environment(ConsultationStore.self) private var store
    @State private var showPicker = false
    @State private var savedCount = 0

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Button {
                showPicker = true
            } label: {
                Label("상담 질문 고르기", systemImage: "checklist")
                    .font(.subheadline.bold()).frame(maxWidth: .infinity, minHeight: 44)
            }
            .buttonStyle(.bordered).tint(jadeDeep)
            .accessibilityIdentifier("questions.pick." + source.rawValue)
            if savedCount > 0 {
                Text("새 질문 \(savedCount)개를 찜한곳에 저장했어요.").font(.footnote)
            }
            if store.questions.contains(where: { question in schools.contains { $0.kindercode == question.schoolID } }) {
                Button("저장한 상담 질문 열기", action: onOpen)
                    .accessibilityIdentifier("questions.open." + source.rawValue)
                    .font(.subheadline.bold()).frame(minHeight: 44)
            }
        }
        .sheet(isPresented: $showPicker) {
            ConsultationPicker(schools: schools, source: source) { savedCount = $0 }
        }
    }
}

private struct ConsultationPicker: View {
    let schools: [Kindergarten]
    let source: ConsultationStore.Source
    let onSaved: (Int) -> Void
    @Environment(ConsultationStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    @State private var chosen = Set<String>()
    @State private var flowID = UUID().uuidString

    var body: some View {
        let saved = Set(store.questions.map(\.id))
        let selected = chosen.subtracting(saved)
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 12) {
                    Text("각 원에 확인할 질문을 골라 주세요. 이미 저장한 질문은 한 번만 표시해요.")
                        .font(.subheadline).foregroundStyle(slateBlue)
                    ForEach(schools) { school in
                        ScheduleQuestionCard(name: school.name, options: ConsultationQuestion.choices(for: school),
                                             savedIDs: saved, selected: $chosen)
                    }
                }
                .padding(20)
            }
            .navigationTitle("상담 준비").navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("취소") { dismiss() } }
            }
            .safeAreaInset(edge: .bottom) {
                Button("질문 \(selected.count)개 저장") {
                    let items = schools.flatMap { ConsultationQuestion.choices(for: $0) }
                        .filter { selected.contains($0.id) }
                    let count = store.save(items, flowID: flowID, source: source)
                    if count > 0 { onSaved(count); dismiss() }
                }
                .buttonStyle(.borderedProminent).tint(jadeDeep).disabled(selected.isEmpty)
                .frame(maxWidth: .infinity, minHeight: 50).padding(8).background(.regularMaterial)
                .accessibilityIdentifier("questions.save")
            }
        }
    }
}

struct SavedConsultationsView: View {
    @Environment(\.dynamicTypeSize) private var typeSize
    @Environment(ConsultationStore.self) private var store
    private enum Filter: String, CaseIterable {
        case all = "전체", pending = "미확인", completed = "확인 완료"
    }
    let viewModel: SavedViewModel
    @State private var filter = Filter.all
    @State private var recorded = false
    @State private var lastChangedID: String?
    @State private var calendarSchool: ConsultationStore.Group?

    var body: some View {
        let total = store.questions.count
        let done = store.questions.filter(\.isDone).count
        let groups = store.groups(completed: filter == .all ? nil : filter == .completed)
        List {
            if total > 0 {
                VStack(alignment: .leading, spacing: 10) {
                    Text("\(total)개 중 \(done)개 확인").font(.headline)
                    ProgressView(value: Double(done), total: Double(total)).tint(jadeDeep)
                    Picker("질문 상태", selection: $filter) {
                        ForEach(Filter.allCases, id: \.self) { Text($0.rawValue).tag($0) }
                    }.pickerStyle(.segmented)
                }.padding(.vertical, 4)
                if groups.isEmpty {
                    Text(filter == .pending ? "남은 질문을 모두 확인했어요." : "아직 확인 완료한 질문이 없어요.")
                }
            } else {
                ContentUnavailableView("저장한 질문이 없어요", systemImage: "checklist",
                                       description: Text("탐색에서 등·하원 시간을 비교하고 궁금한 항목을 골라보세요."))
                    .listRowBackground(Color.clear)
                Button("등·하원 시간으로 원 찾기") { viewModel.startScheduleSearch() }
            }
            ForEach(groups) { group in
                let id = group.id
                let questions = group.questions
                Section {
                    #if canImport(EventKitUI) && canImport(UIKit)
                    Button { calendarSchool = group } label: {
                        Label("상담 일정 캘린더에 추가", systemImage: "calendar.badge.plus")
                            .font(.subheadline.bold()).frame(minHeight: 44)
                    }
                    .accessibilityLabel("\(questions.first?.schoolName ?? "") 상담 일정 캘린더에 추가")
                    #endif
                    ForEach(questions) { question in
                        Button {
                            store.toggleDone(id: question.id)
                            lastChangedID = question.id
                        } label: {
                            HStack(spacing: 12) {
                                Image(systemName: question.isDone ? "checkmark.circle.fill" : "circle")
                                    .foregroundStyle(question.isDone ? jadeDeep : slateSoft)
                                Text(question.text).strikethrough(question.isDone)
                                    .foregroundStyle(question.isDone ? slateSoft : inkBlack)
                                Spacer()
                            }.frame(minHeight: 44).contentShape(Rectangle())
                        }
                        .accessibilityLabel("\(question.schoolName), \(question.text)")
                        .accessibilityValue(question.isDone ? "확인 완료" : "미확인")
                        .accessibilityHint(question.isDone ? "미확인으로 되돌리기" : "확인 완료로 표시하기")
                        .accessibilityIdentifier("questions.toggle." + question.id)
                        .swipeActions {
                            Button("삭제", role: .destructive) { store.delete(id: question.id) }
                        }
                    }
                } header: {
                    let layout = typeSize.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 4))
                        : AnyLayout(HStackLayout())
                    layout {
                        Text(questions.first?.schoolName ?? "").font(.headline).foregroundStyle(inkBlack)
                            .accessibilityAddTraits(.isHeader)
                        if !typeSize.isAccessibilitySize { Spacer() }
                        if let url = viewModel.phoneURL(for: id), let number = viewModel.phone(for: id) {
                            Link(destination: url) {
                                Label(number, systemImage: "phone").font(.footnote.bold()).frame(minHeight: 44)
                            }.accessibilityLabel("\(questions.first?.schoolName ?? ""), \(number) 전화 앱 열기")
                        } else if let registry = viewModel.registryURL(for: id) {
                            Link("알리미에서 전화번호 확인", destination: registry).frame(minHeight: 44)
                        } else {
                            Text("현재 공시에서 전화번호를 확인할 수 없어요.").font(.footnote)
                        }
                    }
                }
            }
        }
        .safeAreaInset(edge: .bottom) {
            if let lastChangedID, let changed = store.questions.first(where: { $0.id == lastChangedID }) {
                HStack {
                    Text(changed.isDone ? "확인 완료로 표시했어요." : "미확인으로 되돌렸어요.")
                    Spacer()
                    Button("실행 취소") {
                        store.toggleDone(id: lastChangedID, undo: true)
                        self.lastChangedID = nil
                    }.frame(minHeight: 44)
                    .accessibilityIdentifier("questions.undo")
                    Button { self.lastChangedID = nil } label: {
                        Image(systemName: "xmark").frame(width: 44, height: 44)
                    }.accessibilityLabel("안내 닫기")
                }.padding(.horizontal).background(.regularMaterial)
            }
        }
        #if canImport(EventKitUI) && canImport(UIKit)
        .sheet(item: $calendarSchool) { group in
            ConsultationCalendar(schoolID: group.id, name: group.questions.first?.schoolName ?? "유치원")
        }
        #endif
        .navigationTitle("저장한 상담 질문")
        .navigationBarTitleDisplayMode(.inline)
        .scrollContentBackground(.hidden).background { NativeScreenBackground() }
        .onAppear {
            if !recorded { store.opened(from: viewModel.consultationEntry); recorded = true }
        }
    }
}
