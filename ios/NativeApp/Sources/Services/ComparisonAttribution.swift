import Foundation

/// One random receipt per actually displayed comparison. Matching is local to
/// the device, even after editing the comparison, a restart, or saving several
/// questions together. The school-to-receipt map never leaves this component.
@MainActor
public final class ComparisonAttribution {
    private struct Stamp: Codable {
        let receipt: UUID
        let seenAt: Date
    }

    public nonisolated static let preference = "analytics.collectionEnabled"
    private nonisolated static let key = "analytics.localComparisonReceipts.v1"
    private let defaults: UserDefaults?
    private let clock: () -> Date
    private var memory: [String: Stamp] = [:]
    private var enabled: Bool { defaults?.object(forKey: Self.preference) as? Bool ?? true }

    /// Without an explicitly provided store (tests and local previews) use memory only.
    public init(defaults: UserDefaults? = nil, clock: @escaping () -> Date = Date.init) {
        self.defaults = defaults
        self.clock = clock
        prune()
    }

    public func clear() {
        memory = [:]
        defaults?.removeObject(forKey: Self.key)
    }

    static func eraseSavedReceipts(in defaults: UserDefaults) {
        defaults.removeObject(forKey: key)
    }

    public func prune() { _ = recent(at: clock()) }

    public func viewed(_ ids: [String]) -> AnalyticsProperties {
        guard enabled else { clear(); return [:] }
        guard (2...3).contains(ids.count), Set(ids).count == ids.count,
              ids.allSatisfy({ !$0.isEmpty && $0.utf8.count <= 64 }) else { return [:] }
        let stamp = Stamp(receipt: UUID(), seenAt: clock())
        var recent = recent(at: stamp.seenAt)
        for id in ids { recent[id] = stamp }
        save(recent)
        return ["comparison_id": .string(stamp.receipt.uuidString)]
    }

    public func match(_ ids: [String]) -> AnalyticsProperties {
        guard enabled else { clear(); return [:] }
        let history = recent(at: clock())
        let matching = ids.compactMap { history[$0] }.max { $0.seenAt < $1.seenAt }
        guard let matching else { return ["matched_comparison": .bool(false)] }
        return ["matched_comparison": .bool(true), "comparison_id": .string(matching.receipt.uuidString)]
    }

    private func recent(at instant: Date) -> [String: Stamp] {
        guard enabled else { clear(); return [:] }
        let stored: [String: Stamp]
        if let defaults {
            guard let data = defaults.data(forKey: Self.key) else { return [:] }
            guard let rows = try? JSONDecoder().decode([String: Stamp].self, from: data) else {
                clear()
                return [:]
            }
            stored = rows
        } else {
            stored = memory
        }
        let result = stored.filter {
            let age = instant.timeIntervalSince($0.value.seenAt)
            return age >= 0 && age < 7 * 86_400
        }
        if stored.count != result.count { save(result) }
        return result
    }

    private func save(_ history: [String: Stamp]) {
        if history.isEmpty { clear(); return }
        guard let defaults else { memory = history; return }
        if let encoded = try? JSONEncoder().encode(history) { defaults.set(encoded, forKey: Self.key) }
    }
}
