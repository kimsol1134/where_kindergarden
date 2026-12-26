import Foundation
import XCTest
@testable import Services
@testable import Models

@MainActor
final class ComparisonAttributionTests: XCTestCase {
    private let a = "hidden-school-a"
    private let b = "hidden-school-b"

    func testReceiptCanOnlyMatchASchoolActuallyCompared() async throws {
        let history = ComparisonAttribution()
        for ids in [[], [a], [b, b], [a, ""], ["a", "b", "c", "d"]] {
            XCTAssertTrue(history.viewed(ids).isEmpty)
        }
        XCTAssertEqual(history.match([a]), ["matched_comparison": .bool(false)])
        let event = history.viewed([a, b])
        let receipt = try XCTUnwrap(event["comparison_id"])
        XCTAssertEqual(event.count, 1)
        XCTAssertEqual(history.match([a])["comparison_id"], receipt)
        XCTAssertEqual(history.match(["other", b])["comparison_id"], receipt)
        XCTAssertEqual(history.match(["other"]), ["matched_comparison": .bool(false)])
        let next = history.viewed(["other", b])
        XCTAssertNotEqual(next["comparison_id"], receipt)
        XCTAssertEqual(history.match([b])["comparison_id"], next["comparison_id"])
        XCTAssertEqual(history.match([a])["comparison_id"], receipt)
        XCTAssertFalse(String(describing: event).contains("hidden-school"))
    }

    func testPersistsAcrossSessionsButNeverBeyondWindowOrOptOut() async throws {
        let suite = "attribution." + UUID().uuidString
        let defaults = try XCTUnwrap(UserDefaults(suiteName: suite))
        defer { defaults.removePersistentDomain(forName: suite) }
        var now = Date(timeIntervalSince1970: 100_000)
        let first = ComparisonAttribution(defaults: defaults, clock: { now })
        let seen = first.viewed([a, b])
        now.addTimeInterval(604_799)
        let restored = ComparisonAttribution(defaults: defaults, clock: { now })
        XCTAssertEqual(restored.match([b])["comparison_id"], seen["comparison_id"])
        now.addTimeInterval(1)
        XCTAssertNil(restored.match([a])["comparison_id"])
        XCTAssertTrue((defaults.persistentDomain(forName: suite) ?? [:]).isEmpty)
        _ = first.viewed([a, b])
        now.addTimeInterval(-1)
        XCTAssertNil(restored.match([b])["comparison_id"])
        _ = first.viewed([a, b])
        defaults.set(false, forKey: ComparisonAttribution.preference)
        XCTAssertTrue(restored.match([a]).isEmpty)
        XCTAssertTrue(restored.viewed([a, b]).isEmpty)
        defaults.set(true, forKey: ComparisonAttribution.preference)
        XCTAssertNil(first.match([a])["comparison_id"])
        _ = first.viewed([a, b])
        ComparisonAttribution.eraseSavedReceipts(in: defaults)
        XCTAssertNil(restored.match([a])["comparison_id"])
    }

    func testOnlyNewQuestionsMatchAndExplicitUndoIsPairedWithoutQuestionIdentity() async throws {
        let history = ComparisonAttribution()
        let analytics = MockAnalytics()
        let store = ConsultationStore(store: InMemoryNativeAppStore(), analytics: analytics, comparisonHistory: history)
        let first = ConsultationQuestion(schoolID: a, schoolName: "원 이름 비공개", kind: .arrival)
        let other = ConsultationQuestion(schoolID: "other", schoolName: "타기관", kind: .care)
        let later = ConsultationQuestion(schoolID: b, schoolName: "원 이름 비공개", kind: .vacation)
        XCTAssertEqual(store.save([first], flowID: "one"), 1)
        let seen = history.viewed([a, b])
        XCTAssertEqual(store.save([first, other], flowID: "two"), 1)
        XCTAssertEqual(analytics.events.last?.properties["matched_comparison"], .bool(false))
        XCTAssertEqual(store.save([later, other], flowID: "three"), 1)
        XCTAssertEqual(analytics.events.last?.properties["comparison_id"], seen["comparison_id"])
        store.toggleDone(id: first.id)
        let action = try XCTUnwrap(analytics.events.last?.properties["change_id"])
        store.toggleDone(id: first.id, undo: true)
        store.toggleDone(id: first.id, undo: true)
        XCTAssertEqual(analytics.events.count, 5)
        XCTAssertEqual(analytics.events.last?.properties["change_id"], action)
        XCTAssertEqual(analytics.events.last?.properties["is_undo"], .bool(true))
        XCTAssertEqual(analytics.events.last?.properties["is_done"], .bool(false))
        store.delete(id: first.id)
        XCTAssertFalse(String(describing: analytics.events).contains("hidden-school"))
        XCTAssertFalse(String(describing: analytics.events).contains(first.text))
        XCTAssertFalse(String(describing: analytics.events).contains("원 이름 비공개"))
    }
}
