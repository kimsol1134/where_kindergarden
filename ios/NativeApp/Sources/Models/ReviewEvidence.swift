import Foundation

public struct ReviewEvidenceFields: Codable, Hashable, Sendable {
    public let attendanceYear: Int?
    public let snippetOnly: Bool?
    public let verifiedAuthorType: String?

    public init(from decoder: Decoder) throws {
        let values = try decoder.container(keyedBy: CodingKeys.self)
        attendanceYear = (try? values.decode(Int.self, forKey: .attendanceYear))
            ?? (try? values.decode(String.self, forKey: .attendanceYear)).flatMap(Int.init)
        snippetOnly = try? values.decode(Bool.self, forKey: .snippetOnly)
        verifiedAuthorType = try? values.decode(String.self, forKey: .verifiedAuthorType)
    }
}

public enum ReviewAccess: String, Sendable {
    case open = "public"
    case login, partner, unknown

    public var label: String {
        switch self {
        case .open: "공개 표시"
        case .login: "로그인 필요"
        case .partner: "별도 권한 필요"
        case .unknown: "접근 조건 미확인"
        }
    }

    var order: Int {
        switch self {
        case .open: 0
        case .login: 1
        case .partner: 2
        case .unknown: 3
        }
    }
}

public extension ReviewLink {
    var access: ReviewAccess { ReviewAccess(rawValue: accessMode ?? "") ?? .unknown }

    var originalURL: URL? {
        guard let parts = URLComponents(string: url),
              ["http", "https"].contains(parts.scheme?.lowercased() ?? ""),
              let host = parts.host, !host.isEmpty, parts.user == nil, parts.password == nil
        else { return nil }
        return parts.url
    }

    var evidenceLabel: String {
        // Never infer parent authorship from a blog, a social account, or a title.
        switch structuredFields?.verifiedAuthorType {
        case "guardian": return "보호자 경험"
        case "institution": return "기관 소식·홍보"
        default: break
        }
        if structuredFields?.snippetOnly == true { return "검색 목록 발췌 · 홍보 글 포함 가능" }
        switch evidenceType {
        case "native_review_page": return attendanceYear == nil ? "후기 플랫폼" : "재원 경험 후기"
        case "structured_list_row": return "목록형 정보"
        case "longform_post": return "게시글 · 작성자 미확인"
        default: return "자료 유형 미확인"
        }
    }

    var attendanceYear: Int? {
        guard let year = structuredFields?.attendanceYear,
              (1900...Calendar(identifier: .gregorian).component(.year, from: Date())).contains(year)
        else { return nil }
        return year
    }

    /// Collection dates are deliberately excluded from ordering by experience.
    static func day(_ raw: String?) -> String? {
        guard let raw, raw.count >= 10, raw.count == 10 || raw.dropFirst(10).first == "T" else { return nil }
        let day = String(raw.prefix(10))
        let parts = day.split(separator: "-", omittingEmptySubsequences: false)
        guard parts.map(\.count) == [4, 2, 2], let year = Int(parts[0]), let month = Int(parts[1]),
              let d = Int(parts[2]), (1900...9999).contains(year),
              DateComponents(year: year, month: month, day: d).isValidDate(in: Calendar(identifier: .gregorian))
        else { return nil }
        return day
    }

    var dateLabel: String {
        var parts: [String] = []
        if let year = attendanceYear { parts.append("재원 \(year)년") }
        if let day = Self.day(date) { parts.append("작성 \(day)") }
        if parts.isEmpty { parts.append("시점 미상") }
        parts.append(Self.day(collectedAt).map { "수집 \($0)" } ?? "수집일 미상")
        return parts.joined(separator: " · ")
    }

    var analyticsSource: String {
        let allowed = ["naver_blog", "naver_cafe", "naver_place", "learns", "starteacher",
                       "studyholic", "google", "instagram", "threads", "facebook", "x"]
        return allowed.contains(source) ? source : "other"
    }

    static func visible(_ links: [ReviewLink], for schoolID: String) -> [ReviewLink] {
        let sorted = links.filter {
            ($0.kindergartenId == nil || $0.kindergartenId == schoolID)
                && !$0.id.isEmpty && $0.originalURL != nil
                && ($0.approvalStatus == nil || $0.approvalStatus == "approved")
        }.sorted {
            if $0.access.order != $1.access.order { return $0.access.order < $1.access.order }
            return ($0.date ?? "") > ($1.date ?? "")
        }
        var urls = Set<String>()
        var ids = Set<String>()
        return sorted.filter {
            guard !urls.contains($0.url), !ids.contains($0.id) else { return false }
            urls.insert($0.url)
            ids.insert($0.id)
            return true
        }
    }
}
