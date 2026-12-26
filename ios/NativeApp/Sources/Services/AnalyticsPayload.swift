import Foundation

/// Last boundary before a user action reaches the SDK or the local logger.
/// A known key alone does not authorize arbitrary text, URLs, dates, or coordinates.
enum AnalyticsPayload {
    private static let booleans: Set<String> = [
        "auto_expanded", "bus_filter", "detail_seen_in_run", "has_results", "has_reviews", "has_vacancy",
        "included_ime_composition", "is_direct", "is_done", "is_first_launch", "is_replacement", "is_undo",
        "matched_comparison", "success"
    ]
    private static let counts: Set<String> = [
        "count", "favorite_count", "filter_count", "pending_count", "question_count", "rank_position",
        "result_count", "review_count", "vacancy_count"
    ]
    private static let choices: [String: Set<String>] = [
        "access_mode": ["public", "login", "partner", "unknown"],
        "entry": ["cold_start", "return_after_timeout"],
        "failure_reason": ["kakao_open_failed", "system_share_failed"],
        "from_tab": ["search", "compare", "saved", "more"],
        "to_tab": ["search", "compare", "saved", "more"],
        "kindergarten_type": ["public", "private", "home"],
        "load_state": ["loading", "error", "expired", "outside_publication_period", "loaded", "unavailable"],
        "measurement_version": ["attempt_v3"],
        "method": ["system", "kakao", "copy"],
        "query_length_bucket": ["0", "1", "2-3", "4-7", "8+"],
        "query_type": ["location", "keyword"],
        "result": ["completed", "cancelled", "failed", "unconfirmed", "copied", "handoff_succeeded"],
        "sort": ["distance", "capacity", "areaPerChild"],
        "source": [
            "search", "detail", "saved", "schedule", "compare", "resume", "after_save", "search_detail",
            "saved_detail", "map_marker", "result_card", "result", "more_tab", "personal", "shared",
            "replace", "replace_undo", "recommended", "school_web_button", "school_universal",
            "bundled", "cached", "remote", "unknown", "naver_blog", "naver_cafe", "naver_place",
            "learns", "starteacher", "studyholic", "google", "instagram", "threads", "facebook", "x", "other"
        ],
        "trigger": [
            "automatic", "typing", "submit", "area", "recent", "filter", "clear", "current_location",
            "map_area", "school_suggestion", "deep_link", "adjust", "expand", "compare_viewed",
            "compare_shared", "favorite_milestone"
        ]
    ]

    static func event(_ event: AnalyticsEvent, _ input: AnalyticsProperties) -> AnalyticsProperties {
        guard let allowed = AnalyticsEventFields.byName[event.rawValue] else { return [:] }
        return input.filter { key, value in
            guard allowed.contains(key) else { return false }
            switch value {
            case .double:
                return false
            case .bool:
                return booleans.contains(key)
            case .int(let n):
                switch key {
                case "compare_count": return (0...3).contains(n)
                case "radius": return (0...100).contains(n)
                case "elapsed_ms": return (0...86_400_000).contains(n)
                default: return counts.contains(key) && (0...999_999).contains(n)
                }
            case .string(let string):
                guard string.utf8.count <= 64 else { return false }
                switch key {
                case "kindergarten_id":
                    return value == input["kindercode"] && isID(string)
                case "kindercode", "search_id", "share_id", "change_id", "flow_id", "comparison_id":
                    return isID(string)
                case "sigungu_code":
                    return string.utf8.count == 5 && string.utf8.allSatisfy { (48...57).contains($0) }
                case "data_version":
                    if string == "unknown" { return true }
                    // Only a canonical publication timestamp can pass. A date hidden in a URL cannot.
                    return string.range(
                        of: #"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z\z"#,
                        options: .regularExpression
                    ) != nil && string.utf8.allSatisfy { $0 < 128 }
                default: return choices[key]?.contains(string) == true
                }
            }
        }
    }

    /// Callers may refresh only these three values. App, build and platform
    /// properties come directly from DeviceInfo during SDK configuration.
    static func session(_ input: AnalyticsProperties) -> AnalyticsProperties {
        input.filter { key, value in
            switch (key, value) {
            case ("session_id", .string(let id)): return isID(id)
            case ("analytics_schema", .int(2)): return true
            case ("days_since_install", .int(let n)): return (0...100_000).contains(n)
            default: return false
            }
        }
    }

    private static func isID(_ id: String) -> Bool {
        id.utf8.count == 36 && UUID(uuidString: id) != nil
    }
}
