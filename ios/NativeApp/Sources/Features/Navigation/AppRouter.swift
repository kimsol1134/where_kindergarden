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

    enum ScheduleEntry: String { case search, detail, saved }
    var scheduleEntry: ScheduleEntry = .search
    var scheduleAnchor: Kindergarten?
    private var pendingScheduleAnchor: Kindergarten?
    private var wantsSavedQuestions = false

    // Present the next screen only after a detail sheet has actually closed.
    func prepareForExternalLink() {
        pendingScheduleAnchor = nil
        wantsSavedQuestions = false
        showsConsultations = false
        showsSchedulePlanner = false
        sharedComparison = nil
        dismissToast()
    }

    func afterDetailSchedule(_ school: Kindergarten) { pendingScheduleAnchor = school }
    func afterDetailQuestions() { wantsSavedQuestions = true }
    func finishDetail() {
        if let school = pendingScheduleAnchor {
            pendingScheduleAnchor = nil
            openSchedule(from: .detail, anchor: school)
        } else if wantsSavedQuestions {
            wantsSavedQuestions = false
            openConsultations(from: .detail)
        }
    }

    func openSchedule(from source: ScheduleEntry, anchor: Kindergarten? = nil) {
        showsConsultations = false
        scheduleEntry = source
        scheduleAnchor = anchor
        activeTab = .search
        showsSchedulePlanner = true
    }

    public var showsSchedulePlanner = false
    public var showsConsultations = false
    var consultationEntry: ConsultationStore.Entry = .saved

    func openConsultations(from entry: ConsultationStore.Entry) {
        consultationEntry = entry
        showsConsultations = true
        activeTab = .saved
    }
    var sharedComparison: CompareSelection?
    public var activeTab: NativeTab = .search {
        didSet { if oldValue == .compare && activeTab != .compare { sharedComparison = nil } }
    }
    public var pendingDeepLink: DeepLinkDestination?
    public var toast: CompareToast?

    public let comparisonHistory: ComparisonAttribution

    public init(comparisonHistory: ComparisonAttribution? = nil) {
        self.comparisonHistory = comparisonHistory ?? ComparisonAttribution()
    }

    public func showToast(_ toast: CompareToast) {
        self.toast = toast
    }

    public func dismissToast() {
        toast = nil
    }
}
