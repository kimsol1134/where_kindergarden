import Foundation

public enum SnapshotOrigin: String, Sendable {
    case bundled, cached, remote, unknown

    public var label: String {
        switch self {
        case .bundled: return "앱에 포함된 자료"
        case .cached: return "마지막으로 저장한 자료"
        case .remote: return "온라인 자료"
        case .unknown: return "출처 확인 필요"
        }
    }
}

/// Only the fields displayed or checked by the app. The API may add other
/// fields, and vacancy metadata changes shape outside its publication period.
public struct PublicDataManifest: Codable, Sendable, Equatable {
    public struct Source: Codable, Sendable, Equatable {
        public let status: String
        public let sourceLabel: String?
        public let latestMissingCodes: [String]?
        public let totalCount: Int?
        public let checksumSha256: String?
        public let checkedAt: String?
        public let maxAgeHours: Int?
        public let catalogReconciledAt: String?
        public let contentLatestCollectedAt: String?
        public let lastCollectedAt: String?
        public let sourceVersion: String?

        public func needsUpdate(at now: Date = Date()) -> Bool {
            guard status == "complete", let date = PublicDataManifest.timestamp(checkedAt) else { return true }
            let age = now.timeIntervalSince(date)
            return age < -300 || age > Double(min(maxAgeHours ?? 336, 336)) * 3_600
        }
    }

    public let sources: [String: Source]
    public var catalog: Source? { sources["kindergartens"] }
    public var regionCodes: Source? { sources["regionCodes"] }
    public var reviews: Source? { sources["reviews"] }

    public static func timestamp(_ value: String?) -> Date? {
        guard let value else { return nil }
        let format = ISO8601DateFormatter()
        if value.count == 10 { return format.date(from: value + "T00:00:00+09:00") }
        if let date = format.date(from: value) { return date }
        format.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return format.date(from: value)
    }

    public static func koreanDate(_ date: Date) -> String {
        let formatter = ISO8601DateFormatter()
        formatter.timeZone = TimeZone(secondsFromGMT: 9 * 3_600)
        formatter.formatOptions = [.withFullDate, .withDashSeparatorInDate]
        return formatter.string(from: date)
    }

    public static func dateLabel(_ value: String?) -> String {
        timestamp(value).map(koreanDate) ?? "확인일 미상"
    }
}
