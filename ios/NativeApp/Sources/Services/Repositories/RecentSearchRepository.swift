import Foundation
import Observation
import Models
import Domain

@Observable
@MainActor
public final class RecentSearchRepository: RecentSearchStoring, @unchecked Sendable {
    public private(set) var recentSearches: [RecentSearch]
    private let persistence: NativeAppPersistence
    private static let limit = 10

    private static func isAllowed(_ item: RecentSearch) -> Bool {
        let label = item.label.trimmingCharacters(in: .whitespacesAndNewlines)
        if let p = item.coordinates,
           !(-90...90).contains(p.lat) || !(-180...180).contains(p.lng) { return false }
        return item.searchType != .currentLocation && !label.isEmpty &&
            !(item.searchType == nil && label == "현재 위치")
    }

    private static func same(_ lhs: RecentSearch, _ rhs: RecentSearch) -> Bool {
        lhs.id == rhs.id || (lhs.label == rhs.label && lhs.coordinates == rhs.coordinates)
    }

    public init(persistence: NativeAppPersistence) {
        let previous = persistence.restore().recentSearches
        var visible: [RecentSearch] = []
        for item in previous where Self.isAllowed(item) {
            if !visible.contains(where: { Self.same($0, item) }) { visible.append(item) }
            if visible.count == Self.limit { break }
        }
        self.recentSearches = visible
        self.persistence = persistence
        if previous.count != recentSearches.count { persistence.saveRecentSearches(recentSearches) }
    }

    public func record(_ search: RecentSearch) {
        guard Self.isAllowed(search) else { return }
        recentSearches.removeAll { Self.same($0, search) }
        recentSearches.insert(search, at: 0)
        if recentSearches.count > Self.limit { recentSearches.removeLast() }
        persistence.saveRecentSearches(recentSearches)
    }

    public func delete(atOffsets offsets: IndexSet) -> [IndexedRecentSearch] {
        let removals = offsets.sorted().compactMap { offset -> IndexedRecentSearch? in
            guard recentSearches.indices.contains(offset) else { return nil }
            return IndexedRecentSearch(value: recentSearches[offset], index: offset)
        }

        guard !removals.isEmpty else { return [] }

        for offset in offsets.sorted(by: >) where recentSearches.indices.contains(offset) {
            recentSearches.remove(at: offset)
        }
        persistence.saveRecentSearches(recentSearches)
        return removals
    }

    public func deleteAll() -> [IndexedRecentSearch] {
        delete(atOffsets: IndexSet(recentSearches.indices))
    }

    public func restore(_ items: [IndexedRecentSearch]) {
        guard !items.isEmpty else { return }

        for item in items.sorted(by: { $0.index < $1.index }) {
            guard recentSearches.count < Self.limit else { break }
            guard Self.isAllowed(item.value), !recentSearches.contains(where: { Self.same($0, item.value) }) else { continue }
            recentSearches.insert(item.value, at: max(0, min(item.index, recentSearches.count)))
        }
        persistence.saveRecentSearches(recentSearches)
    }
}
