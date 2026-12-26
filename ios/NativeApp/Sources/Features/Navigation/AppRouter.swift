import Foundation
import Observation
import Models
import Services

@Observable
@MainActor
public final class AppRouter {
    @ObservationIgnored private var openedSchools: [String: TimeInterval] = [:]

    func noteDetail(_ code: String) { openedSchools[code] = ProcessInfo.processInfo.systemUptime }

    func hasSeenDetail(_ code: String) -> Bool {
        guard let at = openedSchools[code] else { return false }
        return ProcessInfo.processInfo.systemUptime - at <= 86_400
    }

    public var showsSchedulePlanner = false
    public var showsConsultations = false
    var consultationEntry: ConsultationStore.Entry = .saved

    func openConsultations(from entry: ConsultationStore.Entry) {
        consultationEntry = entry
        showsConsultations = true
        activeTab = .saved
    }
    public var activeTab: NativeTab = .search
    public var pendingDeepLink: DeepLinkDestination?
    public var toast: CompareToast?

    public init() {}

    public func showToast(_ toast: CompareToast) {
        self.toast = toast
    }

    public func dismissToast() {
        toast = nil
    }
}
