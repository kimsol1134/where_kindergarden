import Foundation
import Models

public enum SchoolLinkID {
    public static func isValid(_ id: String) -> Bool {
        (1...64).contains(id.utf8.count) && id.utf8.allSatisfy {
            (65...90).contains($0) || (97...122).contains($0) || (48...57).contains($0) || $0 == 45 || $0 == 95
        }
    }

    public static func validSelection(_ ids: [String]) -> Bool {
        (1...CompareSelection.limit).contains(ids.count) && Set(ids).count == ids.count && ids.allSatisfy(isValid)
    }
}

public struct DeepLinkParser: Sendable {
    public init() {}

    public func destination(for url: URL) -> DeepLinkDestination? {
        guard url.absoluteString.utf8.count <= 4096, url.user == nil, url.password == nil, url.port == nil,
              let components = URLComponents(url: url, resolvingAgainstBaseURL: false)
        else { return nil }
        let custom = url.scheme == "wherekindergarten"
        var path = components.percentEncodedPath
        if path.hasSuffix("/") { path.removeLast() }
        if custom {
            guard path.isEmpty, let target = url.host else { return nil }
            path = "/" + target
        } else {
            guard url.scheme == "https" || url.scheme == "http",
                  url.host == DeepLinkBuilder.defaultBaseURL.host else { return nil }
        }
        let items = components.queryItems ?? []
        if path == "/compare" {
            let parameters = items.filter { $0.name == "ids" }
            if parameters.isEmpty { return .compare(ids: []) }
            guard parameters.count == 1, let value = parameters.first?.value else { return nil }
            let ids = value.split(separator: ",", omittingEmptySubsequences: false).map(String.init)
            guard SchoolLinkID.validSelection(ids) else { return nil }
            return .compare(ids: ids)
        }
        if path == "/search" {
            let schools = items.filter { $0.name == "school" }
            let queries = items.filter { $0.name == "q" }
            if !schools.isEmpty {
                guard schools.count == 1, queries.isEmpty, let id = schools.first?.value,
                      SchoolLinkID.isValid(id) else { return nil }
                return .school(id: id)
            }
            let query = queries.first?.value
            guard queries.count <= 1, (query?.count ?? 0) <= 100 else { return nil }
            return .search(query: query)
        }
        if custom, path == "/school" {
            let ids = items.filter { $0.name == "id" }
            guard ids.count == 1, let id = ids.first?.value, SchoolLinkID.isValid(id) else { return nil }
            return .school(id: id)
        }
        let prefix = "/kindergarten/"
        if url.scheme == "https", path.hasPrefix(prefix) {
            let id = String(path.dropFirst(prefix.count))
            guard SchoolLinkID.isValid(id) else { return nil }
            return .school(id: id)
        }
        return nil
    }
}

public struct DeepLinkBuilder: Sendable {
    public static let defaultBaseURL = URL(string: "https://where-kindergarden.vercel.app")!

    private let baseURL: URL

    public init(baseURL: URL = DeepLinkBuilder.defaultBaseURL) {
        self.baseURL = baseURL
    }

    public func compareURL(ids: [String]) -> URL? {
        guard SchoolLinkID.validSelection(ids) else {
            return nil
        }

        let compareURL = baseURL.appending(path: "compare")
        var components = URLComponents(url: compareURL, resolvingAgainstBaseURL: false)
        components?.queryItems = [
            URLQueryItem(name: "ids", value: ids.joined(separator: ","))
        ]
        return components?.url
    }
}
