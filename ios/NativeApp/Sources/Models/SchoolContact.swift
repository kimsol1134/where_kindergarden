import Foundation

/// Parse a single published number. A local number, an extension or a range needs manual confirmation.
public enum SchoolContact {
    public static func phone(_ value: String?) -> URL? {
        guard let text = value?.trimmingCharacters(in: .whitespacesAndNewlines) else { return nil }
        let input = text.replacingOccurrences(of: #"^\(?(0[0-9]{1,2})\) ?"#, with: "$1-", options: .regularExpression)
        let pattern = #"^(?:(?:02|03[1-3]|04[1-4]|05[1-5]|06[1-4])[- ]?[0-9]{3,4}[- ]?[0-9]{4}|0[17]0[- ]?[0-9]{4}[- ]?[0-9]{4})$"#
        guard input.range(of: pattern, options: .regularExpression) != nil else { return nil }
        let digits = input.filter { $0.isASCII && $0.isNumber }
        return URL(string: "tel:" + digits)
    }

    public static func homepage(_ value: String?) -> URL? {
        guard let text = value?.trimmingCharacters(in: .whitespacesAndNewlines), !text.isEmpty,
              !text.contains(where: \.isWhitespace), !text.contains("\\"), !text.hasPrefix("/")
        else { return nil }
        let lower = text.lowercased()
        let web = lower.hasPrefix("https://") || lower.hasPrefix("http://")
        if !web, text.range(of: #"^[a-zA-Z][\w+.-]*:"#, options: .regularExpression) != nil { return nil }
        guard let parts = URLComponents(string: web ? text : "https://" + text),
              let host = parts.host, host.contains("."), !host.contains(":"),
              !host.split(separator: ".", omittingEmptySubsequences: false).contains(where: \.isEmpty),
              !host.allSatisfy({ $0.isNumber || $0 == "." }), parts.user == nil, parts.password == nil,
              (parts.port ?? 0) <= 65535
        else { return nil }
        return parts.url
    }

    /// Public registry search, not a claim that the first result is the selected institution.
    public static func registry(name: String, province: String, district: String) -> URL? {
        var components = URLComponents(string: "https://e-childschoolinfo.moe.go.kr/kinderMt/combineFind.do")
        components?.queryItems = [
            URLQueryItem(name: "organName", value: name),
            URLQueryItem(name: "sidoCode", value: province),
            URLQueryItem(name: "sggCode", value: district)
        ]
        return components?.url
    }
}
