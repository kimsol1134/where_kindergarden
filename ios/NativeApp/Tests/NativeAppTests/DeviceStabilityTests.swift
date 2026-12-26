import Foundation
import XCTest
@testable import Services

@MainActor
final class DeviceStabilityTests: XCTestCase {
    func testDisabledPreConsentDuplicateAndOldReportsCannotInflateCounts() async throws {
        let name = "health." + UUID().uuidString
        let storage = try XCTUnwrap(UserDefaults(suiteName: name))
        defer { storage.removePersistentDomain(forName: name) }
        var now = Date(timeIntervalSince1970: 1_800_000_000)
        let clock: () -> Date = { now }
        let store = DeviceStability(defaults: storage, clock: clock)
        func sample(_ build: String, _ count: Int, at: Date) -> DeviceStability.Sample {
            .init(start: at, end: at, version: "2.3.0", build: build, crashes: count, hangs: 1)
        }
        let first = sample("14", 1, at: now)
        store.accept([first])
        XCTAssertTrue(store.totals.isEmpty)
        store.setEnabled(true)
        store.accept([sample("14", 2, at: now.addingTimeInterval(-1)), first, first,
                      sample("14", 2, at: now), sample("15", 1, at: now), sample("untrusted", 1, at: now),
                      sample("16", 1, at: now.addingTimeInterval(1))])
        XCTAssertEqual(store.totals.map(\.build), ["15", "14"])
        XCTAssertEqual(store.totals.map(\.crashes), [1, 2])
        XCTAssertEqual(store.totals.map(\.hangs), [1, 1])
        now.addTimeInterval(14 * 86_400)
        let restored = DeviceStability(defaults: storage, clock: clock)
        XCTAssertTrue(restored.totals.isEmpty)
        store.setEnabled(false)
        XCTAssertTrue((storage.persistentDomain(forName: name) ?? [:]).isEmpty)
        store.setEnabled(true)
        store.accept([first])
        XCTAssertTrue(store.totals.isEmpty)
        store.setEnabled(false)
    }
}
