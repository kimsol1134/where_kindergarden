import Foundation
import XCTest
import Models
import Services

@MainActor
final class AppointmentTests: XCTestCase {
    private let now = Date(timeIntervalSince1970: 1_800_000_000)
    private func make(_ store: InMemoryNativeAppStore) -> ConsultationAppointments {
        ConsultationAppointments(store: store, now: { [now] in now })
    }

    func testDeniedRestrictedAndPastDatesNeverRemoveQuestions() {
        let store = InMemoryNativeAppStore()
        let consultations = ConsultationStore(store: store)
        let question = ConsultationQuestion(schoolID: "A", schoolName: "푸른", kind: .care)
        consultations.save([question], flowID: "flow")
        let book = make(store)
        for mode in [ConsultationAppointments.Access.denied, .restricted] {
            XCTAssertEqual(book.request(schoolID: "A", start: now.addingTimeInterval(3600), access: mode), .unavailable)
        }
        XCTAssertEqual(book.request(schoolID: "", start: now.addingTimeInterval(3600), access: .editorAvailable), .unavailable)
        for diff in [-120.0, 0, 20] {
            XCTAssertEqual(book.request(schoolID: "A", start: now.addingTimeInterval(diff), access: .editorAvailable), .past)
        }
        XCTAssertEqual(ConsultationStore(store: store).questions, [question])
        XCTAssertTrue(book.upcoming(schoolID: "A").isEmpty)
    }

    func testSeoulMidnightAndUserEditedTimeRecordedOnlyAfterSave() throws {
        let store = InMemoryNativeAppStore()
        let book = make(store)
        let day = try XCTUnwrap(ISO8601DateFormatter().date(from: "2028-12-31T15:00:00Z"))
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = ConsultationAppointments.timeZone
        XCTAssertEqual(calendar.component(.year, from: day), 2029)
        XCTAssertEqual(calendar.component(.hour, from: day), 0)
        guard case .ready(let ticket) = book.request(schoolID: "A", start: day, access: .editorAvailable) else {
            return XCTFail("Editor should be offered")
        }
        XCTAssertTrue(book.upcoming(schoolID: "A").isEmpty)
        XCTAssertEqual(ticket.end.timeIntervalSince(ticket.start), 1800)
        XCTAssertEqual(book.request(schoolID: "A", start: day, access: .editorAvailable), .busy)
        let edited = day.addingTimeInterval(3600)
        XCTAssertTrue(book.finish(ticket, outcome: .saved, editedStart: edited))
        XCTAssertFalse(book.finish(ticket, outcome: .saved))
        XCTAssertEqual(make(store).upcoming(schoolID: "A"), [edited])
        XCTAssertEqual(book.request(schoolID: "A", start: edited.addingTimeInterval(30), access: .editorAvailable), .duplicate)
        guard case .ready(let another) = book.request(schoolID: "B", start: edited, access: .editorAvailable) else {
            return XCTFail("Distinct school")
        }
        XCTAssertFalse(book.finish(another, outcome: .cancelled))
        XCTAssertTrue(book.upcoming(schoolID: "B").isEmpty)
        book.forget("A")
        XCTAssertTrue(make(store).upcoming(schoolID: "A").isEmpty)
    }

    func testCancelFailureRetryAndClearingInvalidateStaleCallback() {
        let store = InMemoryNativeAppStore()
        let book = make(store)
        let start = now.addingTimeInterval(600)
        for outcome in [ConsultationAppointments.Outcome.cancelled, .failed] {
            guard case .ready(let ticket) = book.request(schoolID: "A", start: start, access: .editorAvailable) else {
                return XCTFail("Retry allowed")
            }
            XCTAssertFalse(book.finish(ticket, outcome: outcome))
            XCTAssertTrue(make(store).upcoming(schoolID: "A").isEmpty)
        }
        guard case .ready(let ticket) = book.request(schoolID: "A", start: start, access: .editorAvailable) else {
            return XCTFail("Expected editor")
        }
        book.forgetAll()
        XCTAssertFalse(book.finish(ticket, outcome: .saved))
        XCTAssertTrue(book.upcoming(schoolID: "A").isEmpty)
    }
}
