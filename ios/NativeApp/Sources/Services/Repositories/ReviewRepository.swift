import Foundation
import Observation
import Models
import Domain

@Observable
@MainActor
public final class ReviewRepository: ReviewProviding {
    public private(set) var reviewsData: ReviewsData?
    public private(set) var isLoading = false
    public private(set) var error: String?

    private let cacheURL: URL?
    private let decoder: JSONDecoder
    private let remoteLoader: (@Sendable () async throws -> Data)?
    private let localLoader: @Sendable () throws -> Data

    public init(
        decoder: JSONDecoder = JSONDecoder(),
        cacheURL: URL? = nil,
        remoteLoader: (@Sendable () async throws -> Data)? = nil,
        localLoader: @escaping @Sendable () throws -> Data
    ) {
        self.cacheURL = cacheURL
        self.decoder = decoder
        self.remoteLoader = remoteLoader
        self.localLoader = localLoader
    }

    public func reviews(for kindercode: String) -> [ReviewLink] {
        reviewsData?.reviews[kindercode] ?? []
    }

    public func load() async {
        guard !isLoading else { return }
        isLoading = true
        error = nil
        defer { isLoading = false }

        // The public archive is large. Do not block the map or the first search on decoding.
        if reviewsData == nil {
            reviewsData = await Task.detached(priority: .utility) { [cacheURL, localLoader, decoder] in
                let bundled = try? Self.validated(localLoader(), using: decoder)
                if let cacheURL, let data = try? Data(contentsOf: cacheURL),
                   let cached = try? Self.validated(data, using: decoder),
                   cached.version >= (bundled?.version ?? "") { return cached }
                return bundled
            }.value
        }

        if let remoteLoader {
            do {
                let data = try await remoteLoader()
                let previousVersion = reviewsData?.version
                reviewsData = try await Task.detached(priority: .utility) { [decoder, cacheURL] in
                    let next = try Self.validated(data, using: decoder)
                    guard next.version >= (previousVersion ?? ""), next.totalCount > 0 else {
                        throw InvalidReviewData.inconsistent
                    }
                    if let cacheURL { try? data.write(to: cacheURL, options: .atomic) }
                    return next
                }.value
            } catch {
                if reviewsData != nil { self.error = "후기 목록을 갱신하지 못해 이전 자료를 표시해요." }
            }
        }
        if reviewsData == nil { error = "후기 목록을 불러오지 못했어요. 연결 후 다시 시도해 주세요." }
    }

    private enum InvalidReviewData: Error { case inconsistent }

    nonisolated private static func validated(_ data: Data, using decoder: JSONDecoder) throws -> ReviewsData {
        let raw = try decoder.decode(ReviewsData.self, from: data)
        guard let date = PublicDataManifest.timestamp(raw.version),
              date <= Date().addingTimeInterval(300), ReviewLink.day(raw.version) != nil,
              raw.kindergartenCount == raw.reviews.count,
              raw.totalCount == raw.reviews.values.reduce(0, { $0 + $1.count }) else {
            throw InvalidReviewData.inconsistent
        }
        var visible: [String: [ReviewLink]] = [:]
        var seen = Set<String>()
        var shared = Set<String>()
        var total = 0
        for (school, links) in raw.reviews {
            guard links.allSatisfy({ $0.kindergartenId == nil || $0.kindergartenId == school }) else {
                throw InvalidReviewData.inconsistent
            }
            let items = ReviewLink.visible(links, for: school)
            if !items.isEmpty {
                for item in items where !seen.insert(item.url).inserted { shared.insert(item.url) }
                visible[school] = items
                total += items.count
            }
        }
        if !shared.isEmpty {
            visible = visible.mapValues { rows in
                rows.map { shared.contains($0.url) ? $0.markingSharedDestination() : $0 }
            }
        }
        return ReviewsData(version: raw.version, totalCount: total, kindergartenCount: visible.count, reviews: visible)
    }
}
