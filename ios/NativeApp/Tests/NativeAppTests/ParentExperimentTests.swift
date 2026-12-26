import Foundation
import XCTest
@testable import Services

final class ParentExperimentTests: XCTestCase {
    func testOnlyExplicitConfiguredAndEnabledStageAssignsOneArmUntilRemoved() throws {
        let suite = "experiments." + UUID().uuidString
        let defaults = try XCTUnwrap(UserDefaults(suiteName: suite))
        defer { defaults.removePersistentDomain(forName: suite) }
        for value in [nil, "", "area", "comparison_v2", "area_v1,consultation_v1", "$(WK_PARENT_EXPERIMENT)"] {
            XCTAssertNil(ParentExperiment.prepare(value, enabled: true, defaults: defaults))
        }
        XCTAssertNil(defaults.object(forKey: ParentExperiment.key))
        for stage in ParentExperiment.Stage.allCases {
            let id = stage.rawValue
            let first = ParentExperiment.prepare(id, enabled: true, defaults: defaults) { true }
            XCTAssertEqual(first, ParentExperiment(stage: stage, arm: .candidate))
            let second = ParentExperiment.prepare(id, enabled: true, defaults: defaults) { false }
            XCTAssertEqual(first, second)
            XCTAssertEqual(defaults.dictionary(forKey: ParentExperiment.key) as? [String: String],
                           ["stage": id, "arm": "B"])
            XCTAssertNil(ParentExperiment.prepare(id, enabled: false, defaults: defaults))
            XCTAssertNil(defaults.object(forKey: ParentExperiment.key))
            let next = ParentExperiment.prepare(id, enabled: true, defaults: defaults) { false }
            XCTAssertTrue(next?.isControl(stage) == true)
        }
        XCTAssertNil(ParentExperiment.prepare(nil, enabled: true, defaults: defaults))
        XCTAssertNil(defaults.object(forKey: ParentExperiment.key))
    }

    func testOrdinaryEventsCannotSupplyOrRetainExperimentProperties() {
        let spoofed: AnalyticsProperties = ["experiment_id": .string("x"), "experiment_arm": .string("wrong"),
                                            "result_count": .int(2)]
        XCTAssertEqual(ParentExperiment.tagging(spoofed, with: nil), ["result_count": .int(2)])
        let assignment = ParentExperiment(stage: .comparison, arm: .control)
        XCTAssertEqual(ParentExperiment.tagging(spoofed, with: assignment), ["result_count": .int(2),
                       "experiment_id": .string("comparison_v1"), "experiment_arm": .string("A")])
        let spy: any AnalyticsTracking = MockAnalytics(experiment: assignment)
        for stage in ParentExperiment.Stage.allCases { spy.recordExposure(to: stage) }
        XCTAssertEqual((spy as? MockAnalytics)?.events.map(\.event), [.experimentViewed])
    }
}
