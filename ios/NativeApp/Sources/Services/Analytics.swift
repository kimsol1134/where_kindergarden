import Foundation
import os

public enum AnalyticsValue: Sendable, Equatable {
    case string(String)
    case int(Int)
    case double(Double)
    case bool(Bool)
}

public typealias AnalyticsProperties = [String: AnalyticsValue]

public enum AnalyticsEvent: String, Sendable, CaseIterable {
    case experimentViewed = "Experiment Viewed"
    case areaCorrectionReported = "Area Correction Reported"
    case scheduleEntryShown = "Schedule Entry Shown"
    case schedulePlannerViewed = "Schedule Planner Viewed"
    case scheduleSearchSubmitted = "Schedule Search Submitted"
    case scheduleResultsViewed = "Schedule Results Viewed"
    case consultationQuestionsSaved = "Consultation Questions Saved"
    case consultationAutoShown = "Consultation Questions Shown After Save"
    case consultationStatusChanged = "Consultation Status Changed"
    case consultationQuestionsOpened = "Consultation Questions Opened"
    case sessionStarted = "Session Started"
    case appResumed = "App Resumed"
    case appLaunched       = "App Launched"
    case catalogLoadFinished = "Catalog Load Finished"
    case firstResultsPresented = "First Results Presented"
    case searchExecuted    = "Search Executed"
    case emptyStateShown   = "Empty State Shown"
    case resultTapped      = "Result Tapped"
    case detailOpened      = "Detail Opened"
    case favoriteAdded     = "Favorite Added"
    case favoriteRemoved   = "Favorite Removed"
    case comparisonAdded   = "Comparison Added"
    case comparisonRemoved = "Comparison Removed"
    case compareViewed     = "Compare Viewed"
    case compareShareInitiated = "Compare Share Initiated"
    case compareShareResult = "Compare Share Result"
    /// 완료 또는 카카오톡 인계 성공만 기록하는 하위 호환 이벤트.
    /// 2026-08-06 이전 데이터는 공유 시도 시점에 기록됐으므로 전후를 직접 비교하면 안 된다.
    case compareShared     = "Compare Shared"
    case vacancyViewed     = "Vacancy Viewed"
    case filterApplied     = "Filter Applied"
    case tabChanged        = "Tab Changed"

    // MARK: 후기 관련

    /// 원문 열기 요청과 브라우저 시트 닫기를 구분한다. 완독을 의미하지 않는다.
    case reviewLinkTapped  = "Review Link Tapped"
    case reviewViewerClosed = "Review Viewer Closed"
    /// 후기가 없는 유치원에서 제보 폼으로 이동한 시점.
    case reviewSubmitOpened = "Review Submit Opened"
    /// 앱스토어 리뷰 요청을 시스템에 호출한 시점. 실제 노출 여부는 iOS가 결정하므로 보장되지 않는다.
    case reviewPromptTriggered = "Review Prompt Triggered"
    /// 더보기 탭에서 앱스토어 리뷰 작성 링크를 누른 시점.
    case appStoreReviewTapped = "App Store Review Tapped"
}

public protocol AnalyticsTracking: AnyObject {
    var experiment: ParentExperiment? { get }
    var isCollectionEnabled: Bool { get }
    func track(event: AnalyticsEvent, properties: AnalyticsProperties)
    func updateSuperProperties(_ properties: AnalyticsProperties)
}

extension AnalyticsTracking {
    public var isCollectionEnabled: Bool { true }
    public func track(event: AnalyticsEvent) {
        track(event: event, properties: [:])
    }
}

public final class OSLogAnalytics: AnalyticsTracking {
    private let logger: Logger

    public init(subsystem: String = Bundle.main.bundleIdentifier ?? "com.wherekindergarten", category: String = "analytics") {
        self.logger = Logger(subsystem: subsystem, category: category)
    }

    public var isCollectionEnabled: Bool {
        UserDefaults.standard.object(forKey: ComparisonAttribution.preference) as? Bool ?? true
    }

    public func track(event: AnalyticsEvent, properties: AnalyticsProperties) {
        guard isCollectionEnabled else { return }
        let properties = AnalyticsPayload.event(event, properties)
        if properties.isEmpty {
            logger.info("[\(event.rawValue, privacy: .public)]")
        } else {
            let propsString = properties
                .map { "\($0.key)=\(Self.stringValue($0.value))" }
                .joined(separator: ", ")
            logger.info("[\(event.rawValue, privacy: .public)] \(propsString, privacy: .private)")
        }
    }

    public func updateSuperProperties(_ properties: AnalyticsProperties) {
        guard isCollectionEnabled else { return }
        let properties = AnalyticsPayload.session(properties)
        guard !properties.isEmpty else { return }
        let propsString = properties
            .map { "\($0.key)=\(Self.stringValue($0.value))" }
            .joined(separator: ", ")
        logger.info("[super_properties] \(propsString, privacy: .private)")
    }

    private static func stringValue(_ value: AnalyticsValue) -> String {
        switch value {
        case .string(let s): return s
        case .int(let i): return String(i)
        case .double(let d): return String(d)
        case .bool(let b): return String(b)
        }
    }
}

public final class MockAnalytics: AnalyticsTracking {
    public struct RecordedEvent: Equatable {
        public let event: AnalyticsEvent
        public let properties: AnalyticsProperties
    }

    public private(set) var events: [RecordedEvent] = []
    public private(set) var superProperties: AnalyticsProperties = [:]

    public let experiment: ParentExperiment?
    public init(experiment: ParentExperiment? = nil) { self.experiment = experiment }

    public func track(event: AnalyticsEvent, properties: AnalyticsProperties) {
        events.append(RecordedEvent(event: event, properties: properties))
    }

    public func updateSuperProperties(_ properties: AnalyticsProperties) {
        superProperties.merge(properties) { _, new in new }
    }
}
