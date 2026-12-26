import Foundation
import XCTest
@testable import Services

final class SessionTrackerTests: XCTestCase {
    private func makeTracker() -> (SessionTracker, UserDefaults) {
        let suiteName = "test.\(UUID().uuidString)"
        let defaults = UserDefaults(suiteName: suiteName)!
        let tracker = SessionTracker(defaults: defaults)
        return (tracker, defaults)
    }

    func test_initialSessionId_isNotEmpty() {
        let (tracker, _) = makeTracker()
        XCTAssertFalse(tracker.currentSessionId.isEmpty)
    }

    func test_handleBackground_storesTimestamp() {
        let (tracker, defaults) = makeTracker()
        let before = Date().timeIntervalSince1970
        tracker.handleBackground()
        let after = Date().timeIntervalSince1970
        let stored = defaults.double(forKey: "analytics.background_entered_at")
        XCTAssertGreaterThanOrEqual(stored, before)
        XCTAssertLessThanOrEqual(stored, after)
    }

    func test_handleForeground_withinTimeout_keepsSameSessionId() {
        let (tracker, defaults) = makeTracker()
        let originalId = tracker.currentSessionId

        // 10분 전에 백그라운드 진입한 것처럼 설정
        let tenMinutesAgo = Date().timeIntervalSince1970 - (10 * 60)
        defaults.set(tenMinutesAgo, forKey: "analytics.background_entered_at")

        tracker.handleForeground()
        XCTAssertEqual(tracker.currentSessionId, originalId)
    }

    func test_handleForeground_afterTimeout_generatesNewSessionId() {
        let (tracker, defaults) = makeTracker()
        let originalId = tracker.currentSessionId

        // 31분 전에 백그라운드 진입한 것처럼 설정
        let thirtyOneMinutesAgo = Date().timeIntervalSince1970 - (31 * 60)
        defaults.set(thirtyOneMinutesAgo, forKey: "analytics.background_entered_at")

        tracker.handleForeground()
        XCTAssertNotEqual(tracker.currentSessionId, originalId)
        XCTAssertFalse(tracker.currentSessionId.isEmpty)
    }

    func testColdStartAndReturnsWithCalendarRollover() {
        let defaults = UserDefaults(suiteName: UUID().uuidString)!
        let analytics = MockAnalytics()
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(secondsFromGMT: 9 * 3600)!
        var now = calendar.date(from: DateComponents(year: 2026, month: 1, day: 1, hour: 23, minute: 55))!
        let tracker = SessionTracker(defaults: defaults, now: { now }, calendar: calendar)
        tracker.start(analytics: analytics)
        let initial = tracker.currentSessionId
        tracker.start(analytics: analytics)
        tracker.handleForeground()
        XCTAssertEqual(analytics.events.map(\.event), [.appLaunched, .sessionStarted])
        XCTAssertEqual(analytics.events.first?.properties["is_first_launch"], .bool(true))
        XCTAssertEqual(analytics.superProperties["days_since_install"], .int(0))
        tracker.handleBackground()
        now.addTimeInterval(29 * 60)
        tracker.handleForeground()
        tracker.handleForeground()
        XCTAssertEqual(analytics.events.map(\.event), [.appLaunched, .sessionStarted, .appResumed])
        XCTAssertEqual(analytics.superProperties["session_id"], .string(initial))
        XCTAssertEqual(analytics.superProperties["days_since_install"], .int(1))
        tracker.handleBackground()
        now.addTimeInterval(31 * 60)
        tracker.handleBackground()
        tracker.handleForeground()
        tracker.handleForeground()
        XCTAssertEqual(analytics.events.count, 4)
        XCTAssertEqual(analytics.events.last?.event, .sessionStarted)
        XCTAssertNotEqual(initial, tracker.currentSessionId)
        XCTAssertEqual(analytics.superProperties["session_id"], .string(tracker.currentSessionId))

        let restart = SessionTracker(defaults: defaults, now: { now }, calendar: calendar)
        restart.start(analytics: analytics)
        XCTAssertNotEqual(restart.currentSessionId, tracker.currentSessionId)
        XCTAssertEqual(analytics.events[4].properties["is_first_launch"], .bool(false))
        now.addTimeInterval(86_400)
        restart.refreshInstallAge()
        XCTAssertEqual(analytics.superProperties["days_since_install"], .int(2))
    }
}
