import Foundation
import Models
import Services

/// A typed keyword can pause without being submitted. Only explicit choices
/// count towards the intent funnel. Never put the input or coordinates here.
public enum SearchTrigger: String {
    case automatic, typing, submit, area, recent, filter, clear
    case currentLocation = "current_location"
    case mapArea = "map_area"
    case school = "school_suggestion"
    case deepLink = "deep_link"

    var isDirect: Bool {
        switch self {
        case .automatic, .typing, .clear, .deepLink: return false
        default: return true
        }
    }
}

struct SearchMeasurement {
    let id = UUID().uuidString
    let resultCount: Int
    let fields: AnalyticsProperties

    init(trigger: SearchTrigger, length: Int, resultCount: Int, filters: SearchFilters,
         filterCount: Int, district: String?, elapsed: TimeInterval, expanded: Bool, includedComposition: Bool = false) {
        self.resultCount = resultCount
        var values: AnalyticsProperties = [
            "search_id": .string(id),
            "trigger": .string(trigger.rawValue),
            "is_direct": .bool(trigger.isDirect),
            "query_length_bucket": .string(Self.bucket(length)),
            "query_type": .string(length > 0 ? "keyword" : "location"),
            "radius": .int(Int(filters.radiusKM)),
            "included_ime_composition": .bool(includedComposition),
            "auto_expanded": .bool(expanded),
            "sort": .string(filters.sort.rawValue),
            "filter_count": .int(filterCount),
            "bus_filter": .bool(filters.hasBus == true),
            "result_count": .int(resultCount),
            "has_results": .bool(resultCount > 0),
            "elapsed_ms": .int(max(0, Int(elapsed * 1_000)))
        ]
        if let district, district.count == 5, district.allSatisfy({ $0.isASCII && $0.isNumber }) {
            values["sigungu_code"] = .string(district)
        }
        self.fields = values
    }

    private static func bucket(_ count: Int) -> String {
        switch count {
        case 0: return "0"
        case 1: return "1"
        case 2...3: return "2-3"
        case 4...7: return "4-7"
        default: return "8+"
        }
    }
}
