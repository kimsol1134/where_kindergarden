import Foundation
import Models

public struct SearchUseCase: Sendable {
    private let searchEngine: KindergartenSearchEngine
    private let distanceCalculator: DistanceCalculator

    public init(
        searchEngine: KindergartenSearchEngine = KindergartenSearchEngine(),
        distanceCalculator: DistanceCalculator = DistanceCalculator()
    ) {
        self.searchEngine = searchEngine
        self.distanceCalculator = distanceCalculator
    }

    /// 카탈로그에서 필터 + 위치 + 쿼리 기반으로 결과를 검색
    public func search(
        catalog: [KindergartenRaw],
        location: Coordinates,
        filters: SearchFilters,
        query: String
    ) -> [Kindergarten] {
        searchEngine.search(raws: catalog, location: location, filters: filters, query: query)
    }

    public func scheduleCandidates(catalog: [KindergartenRaw], near center: Coordinates,
                                   radius: Double, hours: SchoolHours) -> [ScheduleCandidate] {
        search(catalog: catalog, location: center, filters: SearchFilters(radiusKM: radius), query: "")
            .compactMap { ScheduleCandidate(school: $0, requested: hours) }
    }

    /// 로컬 유치원명/주소 자동완성 제안
    public func localSuggestions(
        query: String,
        catalog: [KindergartenRaw],
        userLocation: Coordinates,
        limit: Int = 6,
        index: SchoolSearchIndex? = nil,
        radius: Double? = nil,
        outsideOnly: Bool = false
    ) -> [SearchSuggestion] {
        (index ?? SchoolSearchIndex(catalog: catalog)).suggestions(
            query: query, near: userLocation, limit: limit, radius: radius,
            outsideOnly: outsideOnly, calculator: distanceCalculator
        )
    }

    /// 검색 결과가 비어있을 때 반경 자동 확장
    public func expandedRadiusIfNeeded(
        currentRadius: Double,
        results: [Kindergarten]
    ) -> Double? {
        guard results.isEmpty, currentRadius < 5 else { return nil }
        let candidates: [Double] = [2, 5]
        return candidates.first { $0 > currentRadius }
    }

    /// 현재 필터에서 반경만 바꿔 몇 곳이 나오는지 미리 센다.
    public func previewCount(
        catalog: [KindergartenRaw],
        location: Coordinates,
        filters: SearchFilters,
        query: String,
        radiusKM: Double
    ) -> Int {
        var previewFilters = filters
        previewFilters.radiusKM = radiusKM
        return search(
            catalog: catalog,
            location: location,
            filters: previewFilters,
            query: query
        ).count
    }

    /// 검색 기준점에서 가장 가까운 기관의 시군구 코드.
    public func nearestSigunguCode(
        catalog: [KindergartenRaw],
        location: Coordinates
    ) -> String? {
        searchEngine
            .makeKindergartens(raws: catalog, relativeTo: location)
            .min { lhs, rhs in
                let left = lhs.distance >= 0 ? lhs.distance : .greatestFiniteMagnitude
                let right = rhs.distance >= 0 ? rhs.distance : .greatestFiniteMagnitude
                return left < right
            }?
            .sigunguCode
    }

    /// KindergartenRaw -> Kindergarten 변환 (거리 계산 포함)
    public func makeKindergarten(
        from raw: KindergartenRaw,
        relativeTo location: Coordinates
    ) -> Kindergarten {
        searchEngine.makeKindergartens(raws: [raw], relativeTo: location).first
            ?? Kindergarten(raw: raw, distance: -1)
    }
}

public struct FilterRelaxation: Identifiable, Equatable, Sendable {
    public let id: String
    public let label: String
    public let count: Int
    public let original: SearchFilters
    public let updated: SearchFilters
}

public extension SearchUseCase {
    /// Previews use the actual filter predicate. Distance and keyword matching run once.
    func relaxations(catalog: [KindergartenRaw], location: Coordinates,
                     filters: SearchFilters, query: String) -> [FilterRelaxation] {
        let options: [(String, String, WritableKeyPath<SearchFilters, Bool?>)] = [
            ("bus", "통학차량", \.hasBus), ("after_school", "방과후", \.hasAfterSchool),
            ("capacity", "공시 현원 조건", \.hasVacancy), ("space", "넓은 공간", \.hasLargeSpace),
            ("playground", "실내 놀이터", \.hasIndoorPlayground), ("building", "건축 연도", \.hasModernBuilding)
        ]
        var changes: [(String, String, SearchFilters)] = []
        for (id, label, key) in options where filters[keyPath: key] != nil {
            var next = filters
            next[keyPath: key] = nil
            changes.append((id, label, next))
        }
        if filters.type != .all {
            var next = filters
            next.type = .all
            changes.append(("type", filters.type.label, next))
        }
        guard !changes.isEmpty else { return [] }

        let nearby = search(catalog: catalog, location: location,
                            filters: SearchFilters(radiusKM: filters.radiusKM), query: query)
        return changes.map { id, label, updated in
            FilterRelaxation(id: id, label: label,
                count: searchEngine.filter(kindergartens: nearby, filters: updated).count,
                original: filters, updated: updated)
        }
    }
}
