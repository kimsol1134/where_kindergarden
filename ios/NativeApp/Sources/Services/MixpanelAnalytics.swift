import Foundation
import Mixpanel
import UIKit

public final class MixpanelAnalytics: AnalyticsTracking, @unchecked Sendable {

    public static let shared = MixpanelAnalytics()

    private let lock = NSLock()
    public static let enabledKey = ComparisonAttribution.preference
    private var isConfigured = false
    private var enabled = true
    private var assignment: ParentExperiment?
    private var didShowExperiment = false

    public var isCollectionEnabled: Bool {
        lock.lock()
        defer { lock.unlock() }
        return isConfigured && enabled
    }

    public var experiment: ParentExperiment? {
        lock.lock()
        defer { lock.unlock() }
        return enabled ? assignment : nil
    }
    @MainActor private var tracker: SessionTracker?

    private init() {}

    @MainActor
    public func configure(token: String, sessionTracker: SessionTracker, deviceInfo: DeviceInfo) {
        lock.lock()
        guard !isConfigured else { lock.unlock(); return }

        tracker = sessionTracker
        enabled = UserDefaults.standard.object(forKey: Self.enabledKey) as? Bool ?? true
        assignment = ParentExperiment.prepare(
            Bundle.main.object(forInfoDictionaryKey: ParentExperiment.setting) as? String,
            enabled: enabled, defaults: .standard
        )
        let instance = Mixpanel.initialize(token: token, trackAutomaticEvents: false, optOutTrackingByDefault: !enabled)
        instance.useIPAddressForGeoLocation = false
        if enabled {
            let distinctID = UIDevice.current.identifierForVendor?.uuidString ?? UUID().uuidString
            if instance.hasOptedOutTracking() { instance.optInTracking(distinctId: distinctID) }
            else { instance.identify(distinctId: distinctID) }
            instance.registerSuperProperties(Self.superProperties(from: deviceInfo, sessionId: sessionTracker.currentSessionId))
        } else if !instance.hasOptedOutTracking() {
            instance.optOutTracking()
        }

        isConfigured = true
        lock.unlock()
        sessionTracker.start(analytics: self)
    }

    @MainActor
    public func setTrackingEnabled(_ value: Bool) {
        UserDefaults.standard.set(value, forKey: Self.enabledKey)
        if !value {
            ComparisonAttribution.eraseSavedReceipts(in: .standard)
            ParentExperiment.erase(in: .standard)
            ShareTracker.discardReceipt(in: UserDefaults.standard)
        }
        lock.lock()
        let changed = isConfigured && enabled != value
        enabled = value
        // A mid-session opt-in never causes a new assignment before the next real launch.
        if !value { assignment = nil }
        lock.unlock()
        guard changed, let tracker else { return }
        let instance = Mixpanel.mainInstance()
        if value {
            instance.optInTracking(distinctId: UIDevice.current.identifierForVendor?.uuidString)
            instance.registerSuperProperties(Self.superProperties(from: .current(), sessionId: tracker.currentSessionId))
            tracker.refreshInstallAge()
        } else {
            instance.optOutTracking()
        }
    }

    public func track(event: AnalyticsEvent, properties: AnalyticsProperties) {
        lock.lock()
        guard isConfigured && enabled else { lock.unlock(); return }
        if event == .experimentViewed {
            guard assignment != nil && !didShowExperiment else { lock.unlock(); return }
            didShowExperiment = true
        }
        let current = assignment
        lock.unlock()

        let fields = ParentExperiment.tagging(AnalyticsPayload.event(event, properties), with: current)
        let mixpanelProps = fields.isEmpty
            ? nil
            : fields.mapValues { Self.analyticsValueToMixpanel($0) }
        Mixpanel.mainInstance().track(event: event.rawValue, properties: mixpanelProps)
    }

    public func updateSuperProperties(_ properties: AnalyticsProperties) {
        let properties = AnalyticsPayload.session(properties)
        guard isCollectionEnabled, !properties.isEmpty else { return }

        let mixpanelProps = properties.mapValues { Self.analyticsValueToMixpanel($0) }
        Mixpanel.mainInstance().registerSuperProperties(mixpanelProps)
    }

    static func analyticsValueToMixpanel(_ value: AnalyticsValue) -> MixpanelType {
        switch value {
        case .string(let stringValue): return stringValue
        case .int(let intValue): return intValue
        case .double(let doubleValue): return doubleValue
        case .bool(let boolValue): return boolValue
        }
    }

    static func superProperties(from deviceInfo: DeviceInfo, sessionId: String) -> [String: MixpanelType] {
        [
            "app_version": deviceInfo.appVersion,
            "build_number": deviceInfo.buildNumber,
            "os_version": deviceInfo.osVersion,
            "device_model": deviceInfo.deviceModel,
            "locale": deviceInfo.locale,
            "is_testflight": deviceInfo.isTestFlight,
            "days_since_install": deviceInfo.daysSinceInstall,
            "session_id": sessionId
        ]
    }
}
