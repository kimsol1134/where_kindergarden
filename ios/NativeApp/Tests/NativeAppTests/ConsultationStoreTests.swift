import XCTest
import Models
import Services

@MainActor
final class ConsultationStoreTests: XCTestCase {
    func testQuestionsAreScopedToSchoolAndTimeAndSurviveRelaunch() throws {
        let defaults = InMemoryNativeAppStore()
        let tracking = MockAnalytics()
        let store = ConsultationStore(store: defaults, analytics: tracking)
        let hours = try XCTUnwrap(SchoolHours(start: 510, end: 1110))
        let later = try XCTUnwrap(SchoolHours(start: 510, end: 1140))
        let first = ConsultationQuestion(schoolID: "a", schoolName: "A", kind: .departure, hours: hours)
        let second = ConsultationQuestion(schoolID: "b", schoolName: "B", kind: .departure, hours: hours)
        let third = ConsultationQuestion(schoolID: "a", schoolName: "A", kind: .departure, hours: later)
        let vacation = ConsultationQuestion(schoolID: "a", schoolName: "A", kind: .vacation, hours: hours)
        let laterVacation = ConsultationQuestion(schoolID: "a", schoolName: "A", kind: .vacation, hours: later)
        XCTAssertNotEqual(vacation.id, laterVacation.id)
        XCTAssertTrue(vacation.text.contains("18:30"))
        store.save([first, first, second, third], flowID: "flow")
        store.save([first], flowID: "flow")
        XCTAssertEqual(store.questions.count, 3)
        XCTAssertEqual(tracking.events.count, 1)
        XCTAssertEqual(tracking.events.first?.properties, ["flow_id": .string("flow"), "question_count": .int(3)])
        store.toggleDone(id: first.id)
        let restored = ConsultationStore(store: defaults)
        XCTAssertEqual(restored.questions.first?.isDone, true)
        restored.delete(id: second.id)
        XCTAssertEqual(ConsultationStore(store: defaults).questions.map(\.id), [first.id, third.id])
    }
}
