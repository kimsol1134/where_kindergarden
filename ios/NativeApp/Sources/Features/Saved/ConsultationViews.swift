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
                .accessibilityValue(saved ? "이미 저장됨" : selected.contains(question.id) ? "선택됨" : "선택 안 됨")
            }
            Button(expanded ? "다른 질문 접기" : "다른 질문 보기") { expanded.toggle() }
                .font(.footnote.weight(.semibold)).frame(minHeight: 44)
        }.padding(16).solidPanel(cornerRadius: 18)
    }
}

struct SavedConsultationsView: View {
    @Environment(ConsultationStore.self) private var store
    private enum Filter: String, CaseIterable {
        case all = "전체", pending = "미확인", completed = "확인 완료"
    }
    let viewModel: SavedViewModel
    @State private var filter = Filter.all
    @State private var recorded = false

    var body: some View {
        let total = store.questions.count
        let done = store.questions.filter(\.isDone).count
        let shown = store.questions.filter { filter == .all || $0.isDone == (filter == .completed) }
        let groups = Dictionary(grouping: shown, by: \.schoolID)
        let ids = groups.keys.sorted {
            let left = groups[$0]?.first?.schoolName ?? ""
            let right = groups[$1]?.first?.schoolName ?? ""
            return left == right ? $0 < $1 : left < right
        }
        List {
            if total > 0 {
                VStack(alignment: .leading, spacing: 10) {
                    Text("\(total)개 중 \(done)개 확인").font(.headline)
                    ProgressView(value: Double(done), total: Double(total)).tint(jadeDeep)
                    Picker("질문 상태", selection: $filter) {
                        ForEach(Filter.allCases, id: \.self) { Text($0.rawValue).tag($0) }
                    }.pickerStyle(.segmented)
                }.padding(.vertical, 4)
                if ids.isEmpty {
                    Text(filter == .pending ? "남은 질문을 모두 확인했어요." : "아직 확인 완료한 질문이 없어요.")
                }
            } else {
                ContentUnavailableView("저장한 질문이 없어요", systemImage: "checklist",
                                       description: Text("탐색에서 등·하원 시간을 비교하고 궁금한 항목을 골라보세요."))
                    .listRowBackground(Color.clear)
                Button("등·하원 시간으로 원 찾기") { viewModel.startScheduleSearch() }
            }
            ForEach(ids, id: \.self) { id in
                let questions = groups[id] ?? []
                Section {
                    ForEach(questions) { question in
                        Button { store.toggleDone(id: question.id) } label: {
                            HStack(spacing: 12) {
                                Image(systemName: question.isDone ? "checkmark.circle.fill" : "circle")
                                    .foregroundStyle(question.isDone ? jadeDeep : slateSoft)
                                Text(question.text).strikethrough(question.isDone)
                                    .foregroundStyle(question.isDone ? slateSoft : inkBlack)
                                Spacer()
                            }.frame(minHeight: 44).contentShape(Rectangle())
                        }
                        .accessibilityValue(question.isDone ? "확인 완료" : "미확인")
                        .swipeActions {
                            Button("삭제", role: .destructive) { store.delete(id: question.id) }
                        }
                    }
                } header: {
                    HStack {
                        Text(questions.first?.schoolName ?? "").font(.headline).foregroundStyle(inkBlack)
                        Spacer()
                        if let url = viewModel.phoneURL(for: id) {
                            Link(destination: url) {
                                Label("전화", systemImage: "phone").font(.footnote.bold()).frame(minHeight: 44)
                            }.accessibilityLabel("\(questions.first?.schoolName ?? "")에 전화하기")
                        }
                    }
                }
            }
        }
        .navigationTitle("저장한 상담 질문")
        .navigationBarTitleDisplayMode(.inline)
        .scrollContentBackground(.hidden).background { NativeScreenBackground() }
        .onAppear {
            if !recorded { store.opened(from: viewModel.consultationEntry); recorded = true }
        }
    }
}
