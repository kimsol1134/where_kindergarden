import Foundation

/// One optional test in an explicitly configured build. UI must remain functional in either arm.
/// No user ID is generated or hashed. Only one local study code and a random arm are retained.
public struct ParentExperiment: Equatable, Sendable {
    public enum Stage: String, Sendable, CaseIterable {
        case area = "area_v1"
        case comparison = "comparison_v1"
        case consultation = "consultation_v1"
    }
    public enum Arm: String, Sendable { case control = "A", candidate = "B" }

    public let stage: Stage
    public let arm: Arm
    public static let setting = "WK_PARENT_EXPERIMENT"
    static let key = "analytics.parentExperiment.v1"

    public init(stage: Stage, arm: Arm) {
        self.stage = stage
        self.arm = arm
    }

    static func prepare(_ value: String?, enabled: Bool, defaults: UserDefaults,
                        candidate: () -> Bool = { Bool.random() }) -> Self? {
        guard enabled, let value, let stage = Stage(rawValue: value) else {
            erase(in: defaults)
            return nil
        }
        let saved = defaults.dictionary(forKey: key)
        if saved?["stage"] as? String == value, let code = saved?["arm"] as? String, let arm = Arm(rawValue: code) {
            return Self(stage: stage, arm: arm)
        }
        let arm: Arm = candidate() ? .candidate : .control
        defaults.set(["stage": value, "arm": arm.rawValue], forKey: key)
        return Self(stage: stage, arm: arm)
    }

    static func erase(in defaults: UserDefaults) {
        defaults.removeObject(forKey: key)
    }

    public func isControl(_ target: Stage) -> Bool {
        stage == target && arm == .control
    }

    /// Event-level tags expire with this launch, never registered as SDK super properties.
    static func tagging(_ properties: AnalyticsProperties, with assignment: Self?) -> AnalyticsProperties {
        var fields = properties
        fields["experiment_id"] = assignment.map { .string($0.stage.rawValue) }
        fields["experiment_arm"] = assignment.map { .string($0.arm.rawValue) }
        return fields
    }
}

extension AnalyticsTracking {
    public var experiment: ParentExperiment? { nil }

    public func recordExposure(to stage: ParentExperiment.Stage) {
        guard experiment?.stage == stage else { return }
        track(event: .experimentViewed)
    }
}
