import Models

@MainActor
public protocol KindergartenProviding: AnyObject, Sendable {
    var kindergartens: [KindergartenRaw] { get }
    var lookup: [String: KindergartenRaw] { get }
    var searchIndex: SchoolSearchIndex? { get }
    var isLoading: Bool { get }
    var error: String? { get }
    var manifest: PublicDataManifest? { get }
    var origin: SnapshotOrigin { get }
    var refreshFailed: Bool { get }
    func loadInitial() async
    func load() async
}

public extension KindergartenProviding {
    var lookup: [String: KindergartenRaw] {
        Dictionary(kindergartens.map { ($0.kindercode, $0) }, uniquingKeysWith: { first, _ in first })
    }
    var searchIndex: SchoolSearchIndex? { nil }
    var manifest: PublicDataManifest? { nil }
    var origin: SnapshotOrigin { .unknown }
    var refreshFailed: Bool { false }
    func loadInitial() async {}
}
