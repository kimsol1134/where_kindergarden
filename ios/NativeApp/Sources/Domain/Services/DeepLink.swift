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
        if url.scheme == "https" || url.scheme == "http" {
            guard url.host == "where-kindergarden.vercel.app" else {
                return nil
            }
        }

        if url.scheme != "wherekindergarten",
           url.scheme != "https",
           url.scheme != "http" {
            return nil
        }

        let components = URLComponents(url: url, resolvingAgainstBaseURL: false)
        guard url.user == nil, url.password == nil, url.port == nil else { return nil }
        if url.host == "compare" || url.path == "/compare" {
            let parameters = components?.queryItems?.filter { $0.name == "ids" } ?? []
            if parameters.isEmpty { return .compare(ids: []) }
            guard parameters.count == 1, let value = parameters.first?.value else { return nil }
            let ids = value.split(separator: ",", omittingEmptySubsequences: false).map(String.init)
            guard SchoolLinkID.validSelection(ids) else { return nil }
            return .compare(ids: ids)
        }

        if url.host == "search" || url.path == "/search" {
            let query = components?.queryItems?.first(where: { $0.name == "q" })?.value
            return .search(query: query)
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
