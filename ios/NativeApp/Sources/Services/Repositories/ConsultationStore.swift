import Foundation
import Models
import Observation

@MainActor @Observable
public final class ConsultationStore {
    public private(set) var questions: [ConsultationQuestion]
    public let appointments: ConsultationAppointments
    private let storage: CodableStoredValue<[ConsultationQuestion]>
    private let analytics: AnalyticsTracking?

    private let comparisonHistory: ComparisonAttribution
    private var lastChange: (question: String, id: UUID)?

    public init(store: NativeAppDataStoring = UserDefaults.standard, analytics: AnalyticsTracking? = nil,
                comparisonHistory: ComparisonAttribution? = nil) {
        self.comparisonHistory = comparisonHistory ?? ComparisonAttribution()
        appointments = ConsultationAppointments(store: store)
        storage = CodableStoredValue(key: .consultationQuestions, store: store)
        questions = storage.load(defaultValue: [])
        self.analytics = analytics
    }

    public enum Source: String { case schedule, detail, compare }
    public enum Entry: String { case saved, resume, detail, compare, afterSave = "after_save" }

    @discardableResult
    public func save(_ selected: [ConsultationQuestion], flowID: String, source: Source = .schedule) -> Int {
        var ids = Set(questions.map(\.id))
        let new = selected.filter { ids.insert($0.id).inserted }
        guard !new.isEmpty else { return 0 }
        questions.append(contentsOf: new)
        storage.save(questions)
        var properties = comparisonHistory.match(new.map(\.schoolID))
        properties["flow_id"] = .string(flowID)
        properties["question_count"] = .int(new.count)
        properties["source"] = .string(source.rawValue)
        analytics?.track(event: .consultationQuestionsSaved, properties: properties)
        return new.count
    }

    public func toggleDone(id: String, undo: Bool = false) {
        guard let index = questions.firstIndex(where: { $0.id == id }) else { return }
        let changeID: UUID
        if undo {
            guard let previous = lastChange, previous.question == id else { return }
            changeID = previous.id
            lastChange = nil
        } else {
            changeID = UUID()
            lastChange = (id, changeID)
        }
        questions[index].isDone.toggle()
        storage.save(questions)
        analytics?.track(event: .consultationStatusChanged, properties: [
            "is_done": .bool(questions[index].isDone),
            "change_id": .string(changeID.uuidString),
            "is_undo": .bool(undo),
            "question_count": .int(questions.count),
            "pending_count": .int(pendingCount)
        ])
    }

    public func deleteAll() {
        lastChange = nil
        appointments.forgetAll()
        questions.removeAll()
        storage.save(questions)
    }

    public func delete(id: String) {
        guard let schoolID = questions.first(where: { $0.id == id })?.schoolID else { return }
        if lastChange?.question == id { lastChange = nil }
        questions.removeAll { $0.id == id }
        if !questions.contains(where: { $0.schoolID == schoolID }) { appointments.forget(schoolID) }
        storage.save(questions)
    }

    public struct Group: Identifiable {
        public let id: String
        public let questions: [ConsultationQuestion]
        public var pending: Int { questions.filter { !$0.isDone }.count }
    }

    public func groups(completed: Bool? = nil) -> [Group] {
        let visible = questions.filter { completed == nil || completed == $0.isDone }
        let grouped = Dictionary(grouping: visible, by: \.schoolID)
        return grouped.map { id, items in
            Group(id: id, questions: items.sorted { !$0.isDone && $1.isDone })
        }.sorted { a, b in
            if (a.pending > 0) != (b.pending > 0) { return a.pending > 0 }
            let left = a.questions.first?.schoolName ?? ""
            let right = b.questions.first?.schoolName ?? ""
            return left == right ? a.id < b.id : left < right
        }
    }

    public var pendingCount: Int { questions.filter { !$0.isDone }.count }

    public func opened(from entry: Entry) {
        analytics?.track(event: entry == .afterSave ? .consultationAutoShown : .consultationQuestionsOpened,
                         properties: [
                            "source": .string(entry.rawValue), "question_count": .int(questions.count),
                            "pending_count": .int(pendingCount)
                         ])
    }
}
