import Foundation
#if canImport(CryptoKit)
import CryptoKit
#endif
import Observation
import Models
import Domain

@Observable
@MainActor
public final class KindergartenRepository: KindergartenProviding {
    public private(set) var kindergartens: [KindergartenRaw] = []
    public private(set) var lookup: [String: KindergartenRaw] = [:]
    public private(set) var searchIndex: SchoolSearchIndex?
    public private(set) var isLoading = false
    public private(set) var error: String?
    public private(set) var manifest: PublicDataManifest?
    public private(set) var origin: SnapshotOrigin = .unknown
    public private(set) var refreshFailed = false

    private let decoder: JSONDecoder
    private let remoteLoader: (@Sendable () async throws -> Data)?
    private let localLoader: @Sendable () throws -> Data
    private let localManifest: (@Sendable () throws -> Data)?
    private let remoteManifest: (@Sendable () async throws -> Data)?
    private let cacheURL: URL?

    private struct Payload: Codable, Sendable {
        let data: Data
        let manifest: PublicDataManifest?
    }
    private struct Catalog: Sendable {
        let rows: [KindergartenRaw]
        let lookup: [String: KindergartenRaw]
        let searchIndex: SchoolSearchIndex
        let metadata: PublicDataManifest?
        let origin: SnapshotOrigin
    }

    public init(
        decoder: JSONDecoder = JSONDecoder(),
        remoteLoader: (@Sendable () async throws -> Data)? = nil,
        localLoader: @escaping @Sendable () throws -> Data,
        localManifest: (@Sendable () throws -> Data)? = nil,
        remoteManifest: (@Sendable () async throws -> Data)? = nil,
        cacheURL: URL? = nil
    ) {
        self.decoder = decoder
        self.remoteLoader = remoteLoader
        self.localLoader = localLoader
        self.localManifest = localManifest
        self.remoteManifest = remoteManifest
        self.cacheURL = cacheURL
    }

    public convenience init(decoder: JSONDecoder = JSONDecoder(), loader: @escaping @Sendable () throws -> Data) {
        self.init(decoder: decoder, localLoader: loader)
    }

    public func loadInitial() async {
        guard !isLoading, kindergartens.isEmpty else { return }
        isLoading = true
        defer { isLoading = false }
        if let catalog = try? await localCatalog() { replace(with: catalog) }
    }

    public func load() async {
        guard !isLoading else { return }
        isLoading = true
        error = nil
        refreshFailed = false
        defer { isLoading = false }
        if let remoteLoader {
            do {
                async let data = remoteLoader()
                async let metadata = remoteManifest?()
                let payload = try await Payload(data: data, manifest: metadata.map {
                    try JSONDecoder().decode(PublicDataManifest.self, from: $0)
                })
                let previous = PublicDataManifest.timestamp(manifest?.catalog?.checkedAt)
                let catalog = try await Task.detached(priority: .userInitiated) { [decoder, cacheURL] in
                    let catalog = try Self.validate(payload, origin: .remote, decoder: decoder, newerThan: previous)
                    if let cacheURL, payload.manifest != nil {
                        // Only public data. The metadata and payload must always be replaced together.
                        try? JSONEncoder().encode(payload).write(to: cacheURL, options: .atomic)
                    }
                    return catalog
                }.value
                replace(with: catalog)
                return
            } catch {
                refreshFailed = true
            }
        }
        guard kindergartens.isEmpty else { return }
        do { replace(with: try await localCatalog()) }
        catch { self.error = "기관 자료를 확인할 수 없어요. 연결 후 다시 시도해 주세요." }
    }

    private func localCatalog() async throws -> Catalog {
        try await Task.detached(priority: .userInitiated) { [cacheURL, localLoader, localManifest, decoder] in
            let metadata = try? localManifest.map { try JSONDecoder().decode(PublicDataManifest.self, from: $0()) }
            if let cacheURL, let bytes = try? Data(contentsOf: cacheURL),
               let payload = try? JSONDecoder().decode(Payload.self, from: bytes), payload.manifest != nil,
               let catalog = try? Self.validate(payload, origin: .cached, decoder: decoder,
                                               newerThan: PublicDataManifest.timestamp(metadata?.catalog?.checkedAt)) {
                return catalog
            }
            let bytes = try localLoader()
            return try Self.validate(Payload(data: bytes, manifest: metadata), origin: .bundled, decoder: decoder)
        }.value
    }

    private nonisolated static func validate(_ payload: Payload, origin: SnapshotOrigin, decoder: JSONDecoder,
                                            newerThan previous: Date? = nil) throws -> Catalog {
        let rows = try decoder.decode([KindergartenRaw].self, from: payload.data)
        guard !rows.isEmpty else { throw ValidationError.invalid }
        var index = [String: KindergartenRaw](minimumCapacity: rows.count)
        for row in rows {
            guard !row.kindercode.isEmpty, index.updateValue(row, forKey: row.kindercode) == nil,
                  (-90...90).contains(row.lat), (-180...180).contains(row.lng) else { throw ValidationError.invalid }
        }
        if let metadata = payload.manifest {
            guard let source = metadata.catalog, source.status == "complete", source.totalCount == rows.count,
                  let date = PublicDataManifest.timestamp(source.checkedAt),
                  date <= Date().addingTimeInterval(300), date >= (previous ?? Date.distantPast)
            else { throw ValidationError.invalid }
            #if canImport(CryptoKit)
            // Older releases did not publish a digest. Enforce it as soon as it is supplied.
            if let expected = source.checksumSha256 {
                let actual = SHA256.hash(data: payload.data).map { String(format: "%02x", $0) }.joined()
                guard expected == actual else { throw ValidationError.invalid }
            }
            #endif
        }
        return Catalog(rows: rows, lookup: index, searchIndex: SchoolSearchIndex(catalog: rows),
                       metadata: payload.manifest, origin: origin)
    }

    private func replace(with catalog: Catalog) {
        kindergartens = catalog.rows
        lookup = catalog.lookup
        searchIndex = catalog.searchIndex
        manifest = catalog.metadata
        origin = catalog.origin
        error = nil
    }

    private enum ValidationError: Error { case invalid }
}
