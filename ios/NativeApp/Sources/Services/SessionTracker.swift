import Foundation

/// Process lifetime is a hard session boundary. Inactive overlays (permissions,
/// share sheets) are not background transitions. The host drives this on main.
public final class SessionTracker {
    public static let sessionTimeoutInterval: TimeInterval = 30 * 60
    static let firstLaunchAtKey = "analytics.first_launch_at"
    private static let backgroundEnteredAtKey = "analytics.background_entered_at"

    public private(set) var currentSessionId = UUID().uuidString
    private let defaults: UserDefaults
    private let now: () -> Date
    private let calendar: Calendar
    private let isFirstLaunch: Bool
    private weak var analytics: AnalyticsTracking?
    private var started = false

    public init(
        defaults: UserDefaults = .standard,
        now: @escaping () -> Date = Date.init,
        calendar: Calendar = .autoupdatingCurrent
    ) {
        self.defaults = defaults
        self.now = now
        self.calendar = calendar
        self.isFirstLaunch = defaults.double(forKey: Self.firstLaunchAtKey) <= 0
        defaults.removeObject(forKey: Self.backgroundEnteredAtKey)
        defaults.removeObject(forKey: "analytics.session_id") // pre-lifecycle builds
    }

    public func start(analytics: AnalyticsTracking) {
        guard !started else { return }
        started = true
        self.analytics = analytics
        refreshInstallAge()
        analytics.track(event: .appLaunched, properties: ["is_first_launch": .bool(isFirstLaunch)])
        analytics.track(event: .sessionStarted, properties: ["entry": .string("cold_start")])
    }

    public func handleForeground() {
        let background = defaults.double(forKey: Self.backgroundEnteredAtKey)
        guard background > 0 else {
            refreshInstallAge()
            return
        }
        defaults.removeObject(forKey: Self.backgroundEnteredAtKey)
        let elapsed = now().timeIntervalSince1970 - background
        let rotated = elapsed > Self.sessionTimeoutInterval || elapsed < 0
        if rotated { currentSessionId = UUID().uuidString }
        refreshInstallAge()
        if rotated {
            analytics?.track(event: .sessionStarted, properties: ["entry": .string("return_after_timeout")])
        } else {
            analytics?.track(event: .appResumed)
        }
    }

    public func handleBackground() {
        guard defaults.double(forKey: Self.backgroundEnteredAtKey) <= 0 else { return }
        defaults.set(now().timeIntervalSince1970, forKey: Self.backgroundEnteredAtKey)
    }

    public func refreshInstallAge() {
        guard let analytics else { return }
        let days = Self.daysSinceInstall(defaults: defaults, now: now(), calendar: calendar)
        analytics.updateSuperProperties([
            "days_since_install": .int(days),
            "session_id": .string(currentSessionId),
            "analytics_schema": .int(2)
        ])
    }

    static func daysSinceInstall(
        defaults: UserDefaults = .standard, now: Date = Date(), calendar: Calendar = .autoupdatingCurrent
    ) -> Int {
        let stored = defaults.double(forKey: firstLaunchAtKey)
        guard stored > 0 else {
            defaults.set(now.timeIntervalSince1970, forKey: firstLaunchAtKey)
            return 0
        }
        let firstDay = calendar.startOfDay(for: Date(timeIntervalSince1970: stored))
        return max(0, calendar.dateComponents([.day], from: firstDay, to: calendar.startOfDay(for: now)).day ?? 0)
    }
}
