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
        // Shared by scenes in one process. Never sent to analytics.
        fileprivate let process: UUID?
    }

    private let analytics: AnalyticsTracking?
    private let store: NativeAppDataStoring?
    private static let key = "native.pendingShare"
    private let process: UUID
    private var measuring = false

    static func discardReceipt(in store: NativeAppDataStoring) {
        store.set(nil, forKey: key)
    }

    private var savedAttempt: Attempt? {
        guard let data = store?.data(forKey: Self.key) else { return nil }
        return try? JSONDecoder().decode(Attempt.self, from: data)
    }
    private var pending: Attempt?
    private var timeout: Task<Void, Never>?

    public init(analytics: AnalyticsTracking?, store: NativeAppDataStoring? = nil, process: UUID = UUID()) {
        self.analytics = analytics
        self.store = store
        self.process = process
        guard let store, store.data(forKey: Self.key) != nil else { return }
        guard analytics?.isCollectionEnabled == true, let previous = savedAttempt else {
            Self.discardReceipt(in: store)
            return
        }
        // SwiftUI may initialize a new root view while the previous share is still active.
        guard previous.process != process else { return }
        pending = previous
        measuring = true
        finish(previous, .unconfirmed)
    }

    public func begin(_ method: Method, count: Int) -> Attempt {
        if let pending { finish(pending, .unconfirmed) }
        let attempt = Attempt(id: UUID(), method: method, count: count, process: process)
        pending = attempt
        measuring = analytics?.isCollectionEnabled == true
        if measuring {
            store?.set(try? JSONEncoder().encode(attempt), forKey: Self.key)
            analytics?.track(event: .compareShareInitiated, properties: properties(for: attempt))
        }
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
        // Opting out erases the receipt. Re-enabling must not resurrect it,
        // and a late callback must never erase another scene's active attempt.
        let record = measuring && (store == nil || savedAttempt?.id == original.id)
        measuring = false
        guard record else { return true }
        if let store { Self.discardReceipt(in: store) }
        guard analytics?.isCollectionEnabled == true else { return true }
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
