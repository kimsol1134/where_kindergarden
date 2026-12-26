import Foundation
import Models

public struct ScheduleRecovery: Sendable {
    public struct Adjustment: Identifiable, Sendable {
        public let label: String
        public let hours: SchoolHours
        public let count: Int
        public var id: String { hours.label }
    }

    public let adjustments: [Adjustment]
    public let widerRadius: Double?
    public let widerCount: Int
    public let unknownCount: Int
}

public extension SearchUseCase {
    /// Read-only previews. Submitting a changed clock or radius is always a separate action.
    func scheduleRecovery(catalog: [KindergartenRaw], near center: Coordinates, radius: Double,
                          hours: SchoolHours) -> ScheduleRecovery {
        let nearby = search(catalog: catalog, location: center, filters: SearchFilters(radiusKM: radius), query: "")
        let known = nearby.compactMap { SchoolHours(disclosed: $0.operationHours) }
        let wider = [2.0, 3, 5, 10].first { $0 > radius }
        let widerCount = wider.map {
            scheduleCandidates(catalog: catalog, near: center, radius: $0, hours: hours).count
        } ?? 0
        var choices: [ScheduleRecovery.Adjustment] = []
        for shift in [15, 30] {
            let variants = [
                (shift, 0, "등원 \(shift)분 늦추기"),
                (0, shift, "하원 \(shift)분 앞당기기"),
                (shift, shift, "등원·하원 양쪽 \(shift)분씩 줄이기")
            ]
            for (later, earlier, label) in variants {
                guard let next = SchoolHours(start: hours.start + later, end: hours.end - earlier) else { continue }
                let count = known.filter { $0.includes(next) }.count
                choices.append(.init(label: label, hours: next, count: count))
            }
        }
        return ScheduleRecovery(adjustments: choices, widerRadius: wider, widerCount: widerCount,
                                unknownCount: nearby.count - known.count)
    }
}
