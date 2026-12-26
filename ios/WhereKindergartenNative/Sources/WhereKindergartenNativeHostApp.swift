import AppShell
import Services
import SwiftUI

@main
struct WhereKindergartenNativeHostApp: App {
    @Environment(\.scenePhase) private var scenePhase
    private let sessionTracker = SessionTracker()

    init() {
        let config = NativeAppConfiguration.live(bundle: .main)
        if let token = config.mixpanelToken {
            let deviceInfo = DeviceInfo.current()
            MixpanelAnalytics.shared.configure(
                token: token,
                sessionTracker: sessionTracker,
                deviceInfo: deviceInfo
            )
        }
    }

    var body: some Scene {
        WindowGroup {
            NativeRootView()
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .onReceive(NotificationCenter.default.publisher(for: .NSCalendarDayChanged)) { _ in
                    sessionTracker.refreshInstallAge()
                }
        }
        .onChange(of: scenePhase, initial: true) { _, phase in
            switch phase {
            case .active: sessionTracker.handleForeground()
            case .background: sessionTracker.handleBackground()
            default: break
            }
        }
    }
}
