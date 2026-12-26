import Foundation
import Models

/// The same matcher drives both the nationwide picker and the local radius search.
/// An address is only an alias when that information is present in the public row.
struct SchoolSearchKey: Sendable {
    let name: String
    let address: String

    init(name: String, address: String) {
        self.name = Self.compact(name)
        self.address = Self.region(Self.compact(address))
    }

    private static let aliases = [
        ("서울특별시", "서울"), ("서울시", "서울"), ("부산광역시", "부산"),
        ("대구광역시", "대구"), ("인천광역시", "인천"), ("대전광역시", "대전"),
        ("울산광역시", "울산"), ("광주광역시", "광주"), ("경기도", "경기"),
        ("세종특별자치시", "세종"), ("제주특별자치도", "제주"), ("제주도", "제주"),
        ("전북특별자치도", "전북"), ("전라북도", "전북"), ("전라남도", "전남"),
        ("강원특별자치도", "강원"), ("강원도", "강원"), ("경상북도", "경북"),
        ("경상남도", "경남"), ("충청북도", "충북"), ("충청남도", "충남")
    ]

    static func region(_ value: String) -> String {
        for (long, short) in aliases where value.hasPrefix(long) {
            return short + value.dropFirst(long.count)
        }
        return value
    }

    static func compact(_ value: String) -> String {
        let folded = value.precomposedStringWithCanonicalMapping.lowercased()
            .filter { $0.isLetter || $0.isNumber }
        return folded.replacingOccurrences(of: "초등학교병설", with: "초병설")
            .replacingOccurrences(of: "초등학교부설", with: "초부설")
    }

    struct Query: Sendable {
        let name: String
        let address: String
        let words: [String]

        init(_ input: String) {
            let clean = SearchQueryPolicy.normalizedQuery(input)
            name = compact(clean)
            address = region(name)
            words = clean.split(whereSeparator: \.isWhitespace)
                .map { region(compact(String($0))) }.filter { !$0.isEmpty }
        }
    }

    func priority(for query: Query) -> Int? {
        guard !query.name.isEmpty else { return nil }
        if name == query.name { return 0 }
        if name.hasPrefix(query.name) { return 1 }
        if name.range(of: query.name, options: .literal) != nil { return 2 }
        if address.range(of: query.address, options: .literal) != nil { return 3 }
        if query.words.count > 1, query.words.allSatisfy({ word in
            name.range(of: word, options: .literal) != nil || address.range(of: word, options: .literal) != nil
        }) { return 4 }
        return nil
    }
}

/// Built once off the main actor, and replaced atomically with its catalog.
public struct SchoolSearchIndex: Sendable {
    private struct Entry: Sendable {
        let school: KindergartenRaw
        let key: SchoolSearchKey
    }

    private let entries: [Entry]

    public init(catalog: [KindergartenRaw]) {
        entries = catalog.map { Entry(school: $0, key: SchoolSearchKey(name: $0.name, address: $0.address)) }
    }

    func suggestions(query: String, near origin: Coordinates, limit: Int, radius: Double?,
                     outsideOnly: Bool, calculator: DistanceCalculator) -> [SearchSuggestion] {
        let input = SchoolSearchKey.Query(query)
        guard limit > 0, !input.name.isEmpty else { return [] }
        typealias Match = (rank: Int, distance: Double, row: KindergartenRaw)
        func isEarlier(_ a: Match, _ b: Match) -> Bool {
            if a.rank != b.rank { return a.rank < b.rank }
            if a.distance != b.distance { return a.distance < b.distance }
            if a.row.name != b.row.name { return a.row.name < b.row.name }
            return a.row.kindercode < b.row.kindercode
        }

        // Retain only the visible results even for broad queries such as "서울".
        var best: [Match] = []
        for entry in entries {
            guard let rank = entry.key.priority(for: input) else { continue }
            let row = entry.school
            let distance = calculator.kilometers(from: origin, to: Coordinates(lat: row.lat, lng: row.lng))
            if outsideOnly, let radius, distance <= radius { continue }
            let match: Match = (rank, distance, row)
            if let last = best.last, best.count == limit, !isEarlier(match, last) { continue }
            let position = best.firstIndex { isEarlier(match, $0) } ?? best.count
            best.insert(match, at: position)
            if best.count > limit { best.removeLast() }
        }

        return best.map { match in
            let school = match.row
            return SearchSuggestion(
                id: "kindergarten:\(school.kindercode)", kind: .kindergarten,
                title: school.name, subtitle: school.address,
                coordinates: Coordinates(lat: school.lat, lng: school.lng), kindercode: school.kindercode,
                distanceKM: match.distance, outsideRadius: radius.map { match.distance > $0 } ?? false
            )
        }
    }
}
