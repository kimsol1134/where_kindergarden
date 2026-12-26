import Foundation
import Observation
#if canImport(MetricKit) && os(iOS)
import MetricKit
#endif

/// Local, opt-in incident counts. A delayed system diagnostic is not a count of
/// affected sessions. No stack traces, termination reasons or payloads are stored.
@MainActor @Observable
public final class DeviceStability {
    public struct Totals: Identifiable, Equatable {
        public let version: String
        public let build: String
        public var id: String { version + "-" + build }
        public let crashes: Int
        public let hangs: Int
    }

    struct Sample: Codable, Sendable {
        let start: Date
        let end: Date
        let version: String
        let build: String
        var crashes: Int
        var hangs: Int
    }

    public static let shared = DeviceStability()
    private let defaults: UserDefaults
    private let clock: () -> Date
    private let startKey = "native.diagnostics.enabledAt"
    private let dataKey = "native.diagnostics.counts"
    private var start: Date?
    private var samples: [Sample] = []
    #if canImport(MetricKit) && os(iOS)
    @ObservationIgnored private var subscriber: DiagnosticSubscriber?
    #endif

    public var enabled: Bool { start != nil }
    public var totals: [Totals] {
        let recent = samples.filter { clock().timeIntervalSince($0.end) < 14 * 86_400 }
        let groups = Dictionary(grouping: recent) { $0.version + "-" + $0.build }
        return groups.compactMap { _, rows -> Totals? in
            guard let row = rows.first else { return nil }
            return Totals(version: row.version, build: row.build,
                          crashes: rows.reduce(0) { $0 + $1.crashes }, hangs: rows.reduce(0) { $0 + $1.hangs })
        }.sorted { $0.id.compare($1.id, options: .numeric) == .orderedDescending }
    }

    init(defaults: UserDefaults = .standard, clock: @escaping () -> Date = Date.init) {
        self.defaults = defaults
        self.clock = clock
        start = defaults.object(forKey: startKey) as? Date
        if let data = defaults.data(forKey: dataKey), let decoded = try? JSONDecoder().decode([Sample].self, from: data) {
            accept(decoded)
        } else { defaults.removeObject(forKey: dataKey) }
    }

    public func setEnabled(_ value: Bool) {
        if value && start == nil {
            start = clock()
            defaults.set(start, forKey: startKey)
        }
        if !value {
            start = nil
            samples.removeAll()
            defaults.removeObject(forKey: startKey)
            defaults.removeObject(forKey: dataKey)
        }
        resume()
    }

    public func resume() {
        accept([])
        #if canImport(MetricKit) && os(iOS)
        if !enabled, let subscriber {
            MXMetricManager.shared.remove(subscriber)
            self.subscriber = nil
        } else if enabled && subscriber == nil {
            let listener = DiagnosticSubscriber { [weak self] rows in
                Task { @MainActor in self?.accept(rows) }
            }
            subscriber = listener
            MXMetricManager.shared.add(listener)
        }
        #endif
    }

    func accept(_ updates: [Sample]) {
        guard let start else {
            samples = []
            defaults.removeObject(forKey: dataKey)
            return
        }
        let now = clock()
        var next: [Sample] = []
        for row in samples + updates {
            let age = now.timeIntervalSince(row.end)
            guard row.start >= start, row.end >= row.start, age >= 0, age < 14 * 86_400,
                  (0...100_000).contains(row.crashes), (0...100_000).contains(row.hangs),
                  row.crashes + row.hangs > 0,
                  [row.version, row.build].allSatisfy({ value in
                      (1...32).contains(value.utf8.count) &&
                      value.range(of: #"^[0-9]+(\.[0-9]+){0,3}$"#, options: .regularExpression) != nil
                  }) else { continue }
            // MetricKit can deliver the same time period again. Replace the
            // counts monotonically for that period and build, never add replays.
            if let match = next.firstIndex(where: {
                $0.start == row.start && $0.end == row.end && $0.build == row.build && $0.version == row.version
            }) {
                let old = next[match]
                next[match].crashes = max(old.crashes, row.crashes)
                next[match].hangs = max(old.hangs, row.hangs)
            } else {
                next.append(row)
            }
        }
        samples = Array(next.sorted { $0.end > $1.end }.prefix(100))
        if samples.isEmpty { defaults.removeObject(forKey: dataKey) }
        else { defaults.set(try? JSONEncoder().encode(samples), forKey: dataKey) }
    }
}

#if canImport(MetricKit) && os(iOS)
private final class DiagnosticSubscriber: NSObject, MXMetricManagerSubscriber {
    let deliver: @Sendable ([DeviceStability.Sample]) -> Void
    init(deliver: @escaping @Sendable ([DeviceStability.Sample]) -> Void) { self.deliver = deliver }
    func didReceive(_ payloads: [MXMetricPayload]) {}

    func didReceive(_ payloads: [MXDiagnosticPayload]) {
        var updates: [DeviceStability.Sample] = []
        for payload in payloads {
            var counts: [String: DeviceStability.Sample] = [:]
            func count(_ diagnostic: MXDiagnostic, crash: Bool) {
                let version = diagnostic.applicationVersion
                let build = diagnostic.metaData.applicationBuildVersion
                let key = version + "-" + build
                var row = counts[key] ?? DeviceStability.Sample(
                    start: payload.timeStampBegin, end: payload.timeStampEnd,
                    version: version, build: build, crashes: 0, hangs: 0
                )
                if crash { row.crashes += 1 } else { row.hangs += 1 }
                counts[key] = row
            }
            for item in payload.crashDiagnostics ?? [] { count(item, crash: true) }
            for item in payload.hangDiagnostics ?? [] { count(item, crash: false) }
            updates.append(contentsOf: counts.values)
        }
        deliver(updates)
    }
}
#endif
