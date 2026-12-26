import Observation
import Models
import Services

@Observable
@MainActor
public final class AppRouter {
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
