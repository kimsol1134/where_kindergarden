import Foundation
import Mixpanel
import UIKit

public final class MixpanelAnalytics: AnalyticsTracking, @unchecked Sendable {

    public static let shared = MixpanelAnalytics()

    private let lock = NSLock()
    public static let enabledKey = ComparisonAttribution.preference
    private var isConfigured = false
    private var enabled = true
    @MainActor private var tracker: SessionTracker?

    private init() {}

    @MainActor
    public func configure(token: String, sessionTracker: SessionTracker, deviceInfo: DeviceInfo) {
        lock.lock()
        guard !isConfigured else { lock.unlock(); return }

        tracker = sessionTracker
        enabled = UserDefaults.standard.object(forKey: Self.enabledKey) as? Bool ?? true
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
        if !value { ComparisonAttribution.eraseSavedReceipts(in: .standard) }
        lock.lock()
        let changed = isConfigured && enabled != value
        enabled = value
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
        let configured = isConfigured && enabled
        lock.unlock()
        guard configured else { return }

        let mixpanelProps = properties.isEmpty
            ? nil
            : properties.mapValues { Self.analyticsValueToMixpanel($0) }
        Mixpanel.mainInstance().track(event: event.rawValue, properties: mixpanelProps)
    }

    public func updateSuperProperties(_ properties: AnalyticsProperties) {
        lock.lock()
        let configured = isConfigured && enabled
        lock.unlock()
        guard configured, !properties.isEmpty else { return }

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
