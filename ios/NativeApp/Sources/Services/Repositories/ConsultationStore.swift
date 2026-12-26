import Foundation
import Models
import Observation

@MainActor @Observable
public final class ConsultationStore {
    public private(set) var questions: [ConsultationQuestion]
    private let storage: CodableStoredValue<[ConsultationQuestion]>
    private let analytics: AnalyticsTracking?

    public init(store: NativeAppDataStoring = UserDefaults.standard, analytics: AnalyticsTracking? = nil) {
        storage = CodableStoredValue(key: .consultationQuestions, store: store)
        questions = storage.load(defaultValue: [])
        self.analytics = analytics
    }

    public enum Source: String { case schedule, detail, compare }
    public enum Entry: String { case saved, resume, afterSave = "after_save" }

    @discardableResult
    public func save(_ selected: [ConsultationQuestion], flowID: String, source: Source = .schedule) -> Int {
        var ids = Set(questions.map(\.id))
        let new = selected.filter { ids.insert($0.id).inserted }
        guard !new.isEmpty else { return 0 }
        questions.append(contentsOf: new)
        storage.save(questions)
        analytics?.track(event: .consultationQuestionsSaved, properties: [
            "flow_id": .string(flowID), "question_count": .int(new.count), "source": .string(source.rawValue)
        ])
        return new.count
    }

    public func toggleDone(id: String) {
        guard let index = questions.firstIndex(where: { $0.id == id }) else { return }
        questions[index].isDone.toggle()
        storage.save(questions)
        analytics?.track(event: .consultationStatusChanged, properties: [
            "is_done": .bool(questions[index].isDone),
            "question_count": .int(questions.count),
            "pending_count": .int(pendingCount)
        ])
    }

    public func delete(id: String) {
        questions.removeAll { $0.id == id }
        storage.save(questions)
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
