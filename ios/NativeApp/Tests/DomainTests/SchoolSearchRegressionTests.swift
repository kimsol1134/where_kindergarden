import Foundation
import XCTest
import Models
@testable import Domain

final class SchoolSearchRegressionTests: XCTestCase {
    private struct Fixture: Decodable {
        let kind: String
        let query: String
        let expected: String
    }

    func testAliasAndImeRulesApplyToSuggestionsAndResults() {
        let origin = Coordinates(lat: 37.4981, lng: 127.0276)
        let rows = [makeTestKindergartenRaw(name: "서울한빛초등학교병설유치원",
                                             address: "서울특별시 강남구 역삼로 12-3 (역삼동)")]
        let useCase = SearchUseCase()
        for input in ["한빛초 병설", "서울 한빛초등학교 병설", "강남구 한빛", "서울시 강남구",
                      "역삼로12-3", "역삼동", "역삼동ㄱ", "한빛".decomposedStringWithCanonicalMapping] {
            XCTAssertEqual(useCase.localSuggestions(query: input, catalog: rows, userLocation: origin).count, 1, input)
            XCTAssertEqual(useCase.search(catalog: rows, location: origin, filters: SearchFilters(), query: input).count, 1, input)
        }
        for input in ["", "ㄱ", "ㄱㄴ", "  ", "...", "강동구 한빛"] {
            XCTAssertTrue(useCase.localSuggestions(query: input, catalog: rows, userLocation: origin).isEmpty, input)
        }
        XCTAssertTrue(useCase.localSuggestions(query: "한빛", catalog: rows, userLocation: origin, limit: -1).isEmpty)
    }

    func testTwentyFilterCombinationsRetainOtherFieldsAndPredictCounts() {
        let origin = Coordinates(lat: 37.4981, lng: 127.0276)
        let rows = (0..<24).map { i in
            makeTestKindergartenRaw(kindercode: "K\(i)", name: i == 23 ? "다른 곳" : "한빛\(i)",
                type: i.isMultiple(of: 2) ? .public : .private, currentCount: i % 3 == 0 ? 40 : 30,
                hasBus: i % 3 == 1, hasAfterSchool: i % 5 != 1, areaPerChild: i % 4 == 2 ? 5.1 : 4.1)
        }
        let useCase = SearchUseCase()
        for n in 1...20 {
            let current = SearchFilters(radiusKM: 3, type: n & 1 != 0 ? .public : .all,
                                        hasBus: n & 2 != 0 ? true : nil, hasVacancy: n & 4 != 0 ? true : nil,
                                        hasAfterSchool: n & 8 != 0 ? true : nil, hasLargeSpace: n & 16 != 0 ? true : nil,
                                        sort: .capacity)
            let choices = useCase.relaxations(catalog: rows, location: origin, filters: current, query: "한빛")
            XCTAssertEqual(choices.count, n.nonzeroBitCount)
            for choice in choices {
                XCTAssertEqual(choice.updated.radiusKM, 3)
                XCTAssertEqual(choice.updated.sort, .capacity)
                XCTAssertEqual(choice.original, current)
                let actual = useCase.search(catalog: rows, location: origin, filters: choice.updated, query: "한빛")
                XCTAssertEqual(choice.count, actual.count)
                XCTAssertFalse(actual.contains { $0.name == "다른 곳" })
            }
        }
    }

    /// Runs against the checked-out public snapshot on a host, never fetches production data.
    func testRealCatalogTopThreeAndLatency() throws {
        let root = ProcessInfo.processInfo.environment["SCHOOL_REGRESSION_ROOT"]
            .map { URL(fileURLWithPath: $0) } ??
            (0..<5).reduce(URL(fileURLWithPath: #filePath)) { path, _ in path.deletingLastPathComponent() }
        let catalogURL = root.appendingPathComponent("public/data/kindergartens.json")
        guard FileManager.default.fileExists(atPath: catalogURL.path) else {
            throw XCTSkip("Run scripts/check-ios-domain.sh on a host with the public fixtures")
        }
        let casesURL = root.appendingPathComponent("src/__tests__/fixtures/school-search-cases.json")
        let decoder = JSONDecoder()
        let cases = try decoder.decode([Fixture].self, from: Data(contentsOf: casesURL))
        let catalog = try decoder.decode([KindergartenRaw].self, from: Data(contentsOf: catalogURL))
        let origin = Coordinates(lat: 37.5665, lng: 126.9780)
        let index = SchoolSearchIndex(catalog: catalog)
        let useCase = SearchUseCase()
        if ProcessInfo.processInfo.environment["SCHOOL_BENCHMARK_COLD"] == "1" {
            // Host-side CPU regression signal, separate from the device launch metric.
            var startup: [Double] = []
            for _ in 0..<30 {
                let start = ProcessInfo.processInfo.systemUptime
                let rows = try decoder.decode([KindergartenRaw].self, from: Data(contentsOf: catalogURL))
                let lookup = Dictionary(uniqueKeysWithValues: rows.map { ($0.kindercode, $0) })
                let prepared = SchoolSearchIndex(catalog: rows)
                let results = useCase.search(catalog: rows, location: origin, filters: SearchFilters(), query: "")
                let suggestions = useCase.localSuggestions(query: "서울", catalog: rows, userLocation: origin, index: prepared)
                startup.append((ProcessInfo.processInfo.systemUptime - start) * 1_000)
                XCTAssertEqual(lookup.count, catalog.count)
                XCTAssertFalse(results.isEmpty)
                XCTAssertFalse(suggestions.isEmpty)
            }
            print("30 catalog reads + index + first queries p95 \(startup.sorted()[28]) ms (host, not device launch)")
            #if !DEBUG
            XCTAssertLessThan(startup.sorted()[28], 3_000)
            #endif
        }
        XCTAssertEqual(cases.count, 60)
        var misses: [String] = []
        var times: [Double] = []
        var outside = 0
        for i in 0..<100 {
            let item = cases[i % cases.count]
            let row = try XCTUnwrap(catalog.first { $0.kindercode == item.expected }, item.query)
            let near = Coordinates(lat: row.lat + 0.005, lng: row.lng + 0.005)
            let far = ["namesake", "spacing"].contains(item.kind)
            let start = ProcessInfo.processInfo.systemUptime
            let matches = useCase.localSuggestions(query: item.query, catalog: catalog, userLocation: far ? origin : near,
                                                   limit: 6, index: index, radius: 2)
            let results = useCase.search(catalog: catalog, location: near, filters: SearchFilters(), query: item.query)
            times.append((ProcessInfo.processInfo.systemUptime - start) * 1000)
            guard i < cases.count else { continue }
            if !matches.prefix(3).contains(where: { $0.kindercode == row.kindercode }) { misses.append(item.query) }
            XCTAssertTrue(results.contains { $0.kindercode == row.kindercode }, item.query)
            if far && matches.contains(where: { $0.kindercode == row.kindercode && $0.outsideRadius }) { outside += 1 }
        }
        print("Catalog \(catalog.count), top 3 \(60 - misses.count)/60, outside \(outside)/20, 100 searches p95 \(times.sorted()[94]) ms, missed \(misses)")
        XCTAssertLessThanOrEqual(misses.count, 6, "\(misses)")
        XCTAssertEqual(outside, 20)
        #if !DEBUG
        XCTAssertLessThan(times.sorted()[94], 300)
        #endif
    }
}
