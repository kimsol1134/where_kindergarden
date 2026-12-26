import Foundation

/// Keep only the attribution for an interrupted handoff, never the URL or schools.
@MainActor
public final class ShareTracker {
    public enum Method: String, Codable, Sendable { case system, kakao, copy }
    public enum Outcome: String, Sendable {
        case completed, cancelled, failed, unconfirmed, copied
        case handoffSucceeded = "handoff_succeeded"
    }
    public struct Attempt: Codable, Identifiable, Sendable {
        public let id: UUID
        public let method: Method
        public let count: Int
    }

    private let analytics: AnalyticsTracking?
    private let store: NativeAppDataStoring?
    private let key = "native.pendingShare"
    private var pending: Attempt?
    private var timeout: Task<Void, Never>?

    public init(analytics: AnalyticsTracking?, store: NativeAppDataStoring? = nil) {
        self.analytics = analytics
        self.store = store
        if let data = store?.data(forKey: key),
           let previous = try? JSONDecoder().decode(Attempt.self, from: data) {
            pending = previous
            finish(previous, .unconfirmed)
        }
    }

    public func begin(_ method: Method, count: Int) -> Attempt {
        if let pending { finish(pending, .unconfirmed) }
        let attempt = Attempt(id: UUID(), method: method, count: count)
        pending = attempt
        store?.set(try? JSONEncoder().encode(attempt), forKey: key)
        analytics?.track(event: .compareShareInitiated, properties: properties(for: attempt))
        timeout = Task { [weak self] in
            do { try await Task.sleep(for: .seconds(120)) } catch { return }
            self?.finish(attempt, .unconfirmed)
        }
        return attempt
    }

    @discardableResult
    public func finish(_ attempt: Attempt, _ outcome: Outcome) -> Bool {
        guard let original = pending, original.id == attempt.id else { return false }
        timeout?.cancel()
        timeout = nil
        pending = nil
        store?.set(nil, forKey: key)
        var fields = properties(for: original)
        fields["result"] = .string(outcome.rawValue)
        if outcome == .failed {
            fields["failure_reason"] = .string(original.method == .kakao ? "kakao_open_failed" : "system_share_failed")
        }
        analytics?.track(event: .compareShareResult, properties: fields)
        if outcome == .completed || outcome == .handoffSucceeded {
            analytics?.track(event: .compareShared, properties: fields)
        }
        return true
    }

    private func properties(for attempt: Attempt) -> AnalyticsProperties {
        ["share_id": .string(attempt.id.uuidString), "method": .string(attempt.method.rawValue),
         "compare_count": .int(attempt.count), "measurement_version": .string("attempt_v3")]
    }
}
