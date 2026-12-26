import XCTest
@testable import Models
@testable import Features
@testable import Services

@MainActor
final class CatalogReliabilityTests: XCTestCase {
    private func metadata(count: Int, day: String) -> Data {
        Data("""
        {"sources":{"kindergartens":{"status":"complete","checkedAt":"\(day)T00:00:00.000Z","totalCount":\(count),"maxAgeHours":336}}}
        """.utf8)
    }

    func testValidatedCacheSurvivesOfflineAndDoesNotDowngrade() async throws {
        let folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        defer { try? FileManager.default.removeItem(at: folder) }
        let file = folder.appendingPathComponent("sample.json")
        let old = try JSONEncoder().encode(Array(NativePreviewFixtures.kindergartens.prefix(1)))
        let newer = try JSONEncoder().encode(Array(NativePreviewFixtures.kindergartens.prefix(2)))
        let last = metadata(count: 1, day: "2025-12-01")
        let current = metadata(count: 2, day: "2025-12-15")
        let first = KindergartenRepository(remoteLoader: { newer }, localLoader: { old },
            localManifest: { last }, remoteManifest: { current }, cacheURL: file)
        await first.loadInitial()
        XCTAssertEqual(first.origin, .bundled)
        XCTAssertEqual(first.kindergartens.count, 1)
        await first.load()
        XCTAssertEqual(first.origin, .remote)
        XCTAssertEqual(first.lookup.count, 2)

        let corrupt = Data("not JSON".utf8)
        for (response, manifest) in [(old, last), (corrupt, current), (old, current)] {
            let relaunched = KindergartenRepository(remoteLoader: { response }, localLoader: { old },
                localManifest: { last }, remoteManifest: { manifest }, cacheURL: file)
            await relaunched.loadInitial()
            XCTAssertEqual(relaunched.origin, .cached)
            await relaunched.load()
            XCTAssertTrue(relaunched.refreshFailed)
            XCTAssertEqual(relaunched.lookup.count, 2)
            XCTAssertNil(relaunched.error)
        }
        try corrupt.write(to: file)
        let recovered = KindergartenRepository(localLoader: { old }, localManifest: { last }, cacheURL: file)
        await recovered.loadInitial()
        XCTAssertEqual(recovered.origin, .bundled)
    }

    func testPublicDatesUseKoreaAndExpireAtFourteenDays() throws {
        let source = try JSONDecoder().decode(PublicDataManifest.self,
            from: metadata(count: 1, day: "2026-01-01")).catalog
        let now = try XCTUnwrap(PublicDataManifest.timestamp("2026-01-15T00:00:00Z"))
        XCTAssertEqual(source?.needsUpdate(at: now), false)
        XCTAssertEqual(source?.needsUpdate(at: now.addingTimeInterval(1)), true)
        XCTAssertEqual(PublicDataManifest.dateLabel("2026-01-14T23:55:00Z"), "2026-01-15")
        XCTAssertEqual(PublicDataManifest.dateLabel(nil), "확인일 미상")
    }

    func testNoStoredDeviceGPSOrMoreThanTenManualAreas() {
        let persistence = NativeAppPersistence(store: InMemoryNativeAppStore())
        let gps = RecentSearch(label: "현재 위치", coordinates: SearchViewModel.defaultCenter, searchType: .currentLocation)
        persistence.saveRecentSearches([gps])
        let recent = RecentSearchRepository(persistence: persistence)
        XCTAssertTrue(persistence.restore().recentSearches.isEmpty)
        for n in 0...12 { recent.record(RecentSearch(label: "동네 \(n)", searchType: .address)) }
        recent.record(gps)
        XCTAssertEqual(recent.recentSearches.count, 10)
        XCTAssertEqual(recent.recentSearches.first?.label, "동네 12")
    }
}
