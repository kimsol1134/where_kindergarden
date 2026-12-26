import Foundation

public struct ReviewEvidenceFields: Codable, Hashable, Sendable {
    public let attendanceYear: Int?
    public let snippetOnly: Bool?
    public let verifiedAuthorType: String?
    public let institutionName: String?
    public let kindergartenName: String?

    public init(from decoder: Decoder) throws {
        let values = try decoder.container(keyedBy: CodingKeys.self)
        attendanceYear = (try? values.decode(Int.self, forKey: .attendanceYear))
            ?? (try? values.decode(String.self, forKey: .attendanceYear)).flatMap(Int.init)
        snippetOnly = try? values.decode(Bool.self, forKey: .snippetOnly)
        verifiedAuthorType = try? values.decode(String.self, forKey: .verifiedAuthorType)
        institutionName = try? values.decode(String.self, forKey: .institutionName)
        kindergartenName = try? values.decode(String.self, forKey: .kindergartenName)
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

    private var destination: String? {
        let old = "http://cafe.naver.com/"
        let target = url.lowercased().hasPrefix(old) ? "https://cafe.naver.com/" + url.dropFirst(old.count) : url
        guard !target.contains("\\"), !target.contains(where: { $0.isNewline || $0 == "\t" }),
              var parts = URLComponents(string: target),
              parts.scheme?.lowercased() == "https",
              let host = parts.host, !host.isEmpty, parts.user == nil, parts.password == nil,
              parts.url != nil else { return nil }
        // Ignore Cafe search context when displaying and matching the same post.
        // Keep article IDs and unrelated query values in their original encoding.
        if ["cafe.naver.com", "m.cafe.naver.com"].contains(host.lowercased()),
           let query = parts.percentEncodedQuery {
            let fields = query.components(separatedBy: "&")
            let keep = fields.filter { field in
                let key = String(field.prefix { $0 != "=" })
                return key.removingPercentEncoding?.lowercased() != "art"
            }
            if keep.count != fields.count {
                let remaining = keep.filter { !$0.isEmpty }.joined(separator: "&")
                parts.percentEncodedQuery = remaining.isEmpty ? nil : remaining
                return parts.url?.absoluteString
            }
        }
        return target
    }

    var originalURL: URL? {
        destination.flatMap { URLComponents(string: $0)?.url }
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

    func markingSharedDestination() -> Self {
        var row = self
        row.sharedDestination = true
        return row
    }

    func identityNote(schoolName: String) -> String? {
        func normalized(_ raw: String) -> String {
            raw.precomposedStringWithCanonicalMapping.filter { !$0.isWhitespace }
                .replacingOccurrences(of: "초등학교병설", with: "초병설")
        }
        var notes: [String] = []
        if sharedDestination { notes.append("여러 원에 연결된 링크예요.") }
        let names = [structuredFields?.institutionName, structuredFields?.kindergartenName].compactMap { $0 }
        if !schoolName.isEmpty && names.contains(where: { !normalized($0).isEmpty && normalized($0) != normalized(schoolName) }) {
            notes.append("출처의 원 이름이 현재 공시명과 달라요.")
        }
        if notes.isEmpty { return nil }
        return notes.joined(separator: " ") + " 원문에서 기관명과 주소를 확인하세요."
    }

    var attendanceYear: Int? {
        guard let year = structuredFields?.attendanceYear,
              (1900...Calendar(identifier: .gregorian).component(.year, from: Date())).contains(year)
        else { return nil }
        if let collected = Self.day(collectedAt), let lastYear = Int(collected.prefix(4)), year > lastYear { return nil }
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

    var writtenDay: String? {
        guard let written = Self.day(date) else { return nil }
        if let collected = Self.day(collectedAt), written > collected { return nil }
        return written
    }

    var dateLabel: String {
        var parts: [String] = []
        if let year = attendanceYear { parts.append("재원 \(year)년") }
        if let day = writtenDay { parts.append("작성 \(day)") }
        else if Self.day(date) != nil { parts.append("작성일 확인 필요") }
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
        let sorted = links.compactMap { item -> ReviewLink? in
            guard item.kindergartenId == nil || item.kindergartenId == schoolID,
                  !item.id.isEmpty, item.approvalStatus == nil || item.approvalStatus == "approved",
                  let destination = item.destination else { return nil }
            var normalized = item
            normalized.url = destination
            return normalized
        }.sorted {
            if $0.access.order != $1.access.order { return $0.access.order < $1.access.order }
            return ($0.writtenDay ?? "") > ($1.writtenDay ?? "")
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
