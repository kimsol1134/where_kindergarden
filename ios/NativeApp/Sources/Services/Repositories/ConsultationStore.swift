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

    public func save(_ selected: [ConsultationQuestion], flowID: String) {
        var ids = Set(questions.map(\.id))
        let new = selected.filter { ids.insert($0.id).inserted }
        guard !new.isEmpty else { return }
        questions.append(contentsOf: new)
        storage.save(questions)
        analytics?.track(event: .consultationQuestionsSaved, properties: [
            "flow_id": .string(flowID), "question_count": .int(new.count)
        ])
    }

    public func toggleDone(id: String) {
        guard let index = questions.firstIndex(where: { $0.id == id }) else { return }
        questions[index].isDone.toggle()
        storage.save(questions)
    }

    public func delete(id: String) {
        questions.removeAll { $0.id == id }
        storage.save(questions)
    }

    public func opened() {
        analytics?.track(event: .consultationQuestionsOpened, properties: ["question_count": .int(questions.count)])
    }
}
