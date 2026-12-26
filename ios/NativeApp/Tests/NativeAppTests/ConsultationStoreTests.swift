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
        XCTAssertEqual(tracking.events.first?.properties, [
            "flow_id": .string("flow"), "question_count": .int(3), "source": .string("schedule"),
            "matched_comparison": .bool(false),
        ])
        store.toggleDone(id: first.id)
        let restored = ConsultationStore(store: defaults)
        XCTAssertEqual(restored.questions.first?.isDone, true)
        store.opened(from: .afterSave)
        XCTAssertFalse(tracking.events.contains { $0.event == .consultationQuestionsOpened })
        store.opened(from: .saved)
        store.toggleDone(id: first.id)
        XCTAssertEqual(tracking.events.suffix(4).map(\.event),
                       [.consultationStatusChanged, .consultationAutoShown, .consultationQuestionsOpened, .consultationStatusChanged])
        XCTAssertEqual(tracking.events.last?.properties["is_done"], .bool(false))
        XCTAssertEqual(tracking.events.last?.properties["pending_count"], .int(3))
        XCTAssertFalse(String(describing: tracking.events).contains("18:30"))
        restored.delete(id: second.id)
        XCTAssertEqual(ConsultationStore(store: defaults).questions.map(\.id), [first.id, third.id])
    }

    func testQuestionsAcrossEntryPointsAreDistinctBySchoolAndPendingGoesFirst() throws {
        let events = MockAnalytics()
        let store = ConsultationStore(store: InMemoryNativeAppStore(), analytics: events)
        let a = ConsultationQuestion(schoolID: "A", schoolName: "가", kind: .arrival)
        let b = ConsultationQuestion(schoolID: "B", schoolName: "나", kind: .care)
        let c = ConsultationQuestion(schoolID: "B", schoolName: "나", kind: .transport)
        let timed = ConsultationQuestion(schoolID: "A", schoolName: "가", kind: .arrival,
                                         hours: try XCTUnwrap(SchoolHours(start: 510, end: 1110)))
        XCTAssertEqual(store.save([a], flowID: "1", source: .detail), 1)
        XCTAssertEqual(store.save([a, b, c], flowID: "2", source: .compare), 2)
        XCTAssertEqual(store.save([a, b], flowID: "3", source: .compare), 0)
        XCTAssertEqual(store.save([timed], flowID: "4"), 1)
        XCTAssertEqual(events.events.map { $0.properties["source"] }, [.string("detail"), .string("compare"), .string("schedule")])
        store.toggleDone(id: a.id)
        store.toggleDone(id: timed.id)
        store.toggleDone(id: b.id)
        XCTAssertEqual(store.groups().map(\.id), ["B", "A"])
        XCTAssertEqual(store.groups().first?.questions.map(\.id), [c.id, b.id])
        XCTAssertEqual(store.groups(completed: false).map(\.id), ["B"])
        XCTAssertEqual(store.groups(completed: true).count, 2)
        store.toggleDone(id: b.id)
        XCTAssertEqual(store.pendingCount, 2)
        XCTAssertFalse(String(describing: events.events).contains("08:30"))
    }
}
