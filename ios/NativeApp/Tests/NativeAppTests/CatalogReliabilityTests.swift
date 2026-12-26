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

    func testRecentUndoCannotReplayGpsDuplicatesOrDisplaceNewerSearches() {
        let persistence = NativeAppPersistence(store: InMemoryNativeAppStore())
        let legacy = RecentSearch(label: "현재 위치", coordinates: SearchViewModel.defaultCenter)
        let invalid = RecentSearch(label: "잘못된 곳", coordinates: Coordinates(lat: 100, lng: 181))
        let gps = RecentSearch(label: "현재", coordinates: SearchViewModel.defaultCenter, searchType: .currentLocation)
        let old = RecentSearch(label: "동네", searchType: .address)
        persistence.saveRecentSearches([old, old, legacy, invalid, gps])
        let repo = RecentSearchRepository(persistence: persistence)
        XCTAssertEqual(repo.recentSearches, [old])
        let removed = repo.deleteAll()
        let latest = RecentSearch(label: "동네", searchType: .address)
        repo.record(latest)
        repo.restore(removed + [IndexedRecentSearch(value: gps, index: 0)])
        XCTAssertEqual(repo.recentSearches, [latest])
        for n in 1...9 { repo.record(RecentSearch(label: "동네 \(n)")) }
        let ten = repo.deleteAll()
        repo.record(RecentSearch(label: "새 장소"))
        repo.restore(ten)
        XCTAssertEqual(repo.recentSearches.count, 10)
        XCTAssertTrue(repo.recentSearches.contains { $0.label == "새 장소" })
        XCTAssertEqual(persistence.restore().recentSearches, repo.recentSearches)
    }

    func testSavedItemsSurviveTwelveFaultsAndSuccessfulRetryWithoutDuplication() async throws {
        let stable = try JSONEncoder().encode(Array(NativePreviewFixtures.kindergartens.prefix(1)))
        let restored = try JSONEncoder().encode(Array(NativePreviewFixtures.kindergartens.prefix(2)))
        var row = try XCTUnwrap((JSONSerialization.jsonObject(with: stable) as? [[String: Any]])?.first)
        let duplicate = try JSONSerialization.data(withJSONObject: [row, row])
        row["lat"] = 91
        let invalidLatitude = try JSONSerialization.data(withJSONObject: [row])
        let stableMeta = metadata(count: 1, day: "2025-10-01")
        let healthyMeta = metadata(count: 2, day: "2025-10-02")
        let old = metadata(count: 1, day: "2025-01-01")
        let future = metadata(count: 2, day: "2099-01-01")
        let corrupt = Data("{".utf8)
        let question = ConsultationQuestion(schoolID: "a", schoolName: "A", kind: .departure,
                                             hours: try XCTUnwrap(SchoolHours(start: 510, end: 1110)))
        let favorite = FavoriteItem(kindercode: "a", name: "A", address: "서울", type: .public)

        for fault in 1...12 {
            let store = InMemoryNativeAppStore()
            let persistence = NativeAppPersistence(store: store)
            persistence.saveFavorites([favorite])
            persistence.saveCompareSelection(CompareSelection(ids: ["a", "b"]))
            let notes = ConsultationStore(store: store)
            notes.save([question], flowID: "test")
            notes.toggleDone(id: question.id)
            let file = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
            defer { try? FileManager.default.removeItem(at: file) }
            if fault == 10 { try corrupt.write(to: file) }
            let failed = KindergartenRepository(remoteLoader: {
                switch fault {
                case 1: throw URLError(.notConnectedToInternet)
                case 2: throw URLError(.timedOut)
                case 3: throw NativeAppDataError.invalidHTTPStatus(503)
                case 4: return corrupt
                case 5: return duplicate
                case 6: return invalidLatitude
                case 7, 8: return stable
                case 9, 11: return restored
                case 10: throw URLError(.networkConnectionLost)
                default: return Data("[]".utf8)
                }
            }, localLoader: { stable }, localManifest: { stableMeta }, remoteManifest: {
                switch fault {
                case 6: return stableMeta
                case 8: return old
                case 9: return future
                case 11: return corrupt
                default: return healthyMeta
                }
            }, cacheURL: file)
            await failed.loadInitial()
            await failed.load()
            XCTAssertTrue(failed.refreshFailed, "case \(fault)")
            XCTAssertEqual(failed.lookup.count, 1)
            XCTAssertEqual(failed.origin, .bundled)
            XCTAssertEqual(failed.manifest?.catalog?.checkedAt, "2025-10-01T00:00:00.000Z")

            let retry = KindergartenRepository(remoteLoader: { restored }, localLoader: { stable },
                localManifest: { stableMeta }, remoteManifest: { healthyMeta }, cacheURL: file)
            await retry.load()
            await retry.load()
            XCTAssertFalse(retry.refreshFailed)
            XCTAssertEqual(retry.lookup.count, 2)
            let items = NativeAppPersistence(store: store).restore()
            XCTAssertEqual(items.favorites, [favorite])
            XCTAssertEqual(items.compareSelection.ids, ["a", "b"])
            let recovered = ConsultationStore(store: store)
            XCTAssertEqual(recovered.save([question], flowID: "test"), 0)
            XCTAssertEqual(recovered.questions.map(\.id), [question.id])
            XCTAssertTrue(recovered.questions[0].isDone)
        }
    }

    func testDamagedLocalValuesRepairOnlyTheCurrentSnapshotAndNeverReviveDeletions() throws {
        let store = InMemoryNativeAppStore()
        let persistence = NativeAppPersistence(store: store)
        let question = ConsultationQuestion(schoolID: "a", schoolName: "A", kind: .arrival,
                                             hours: try XCTUnwrap(SchoolHours(start: 510, end: 1110)))
        let favorite = FavoriteItem(kindercode: "a", name: "A", address: "서울", type: .public)
        persistence.saveFavorites([favorite])
        persistence.saveCompareSelection(CompareSelection(ids: ["a", "b"]))
        let notes = ConsultationStore(store: store)
        notes.save([question], flowID: "test")
        let keys: [NativeAppStorageKey] = [.favorites, .compareSelection, .consultationQuestions]
        for key in keys { store.set(Data("{".utf8), forKey: key.rawValue) }
        XCTAssertEqual(persistence.restore().favorites, [favorite])
        XCTAssertEqual(persistence.restore().compareSelection.ids, ["a", "b"])
        XCTAssertEqual(ConsultationStore(store: store).questions.map(\.id), [question.id])
        for key in keys {
            XCTAssertEqual(store.data(forKey: key.rawValue), store.data(forKey: key.rawValue + ".mirror"))
        }
        persistence.saveFavorites([])
        persistence.saveCompareSelection(CompareSelection())
        notes.deleteAll()
        for key in keys { store.set(Data(), forKey: key.rawValue) }
        XCTAssertTrue(persistence.restore().favorites.isEmpty)
        XCTAssertTrue(persistence.restore().compareSelection.ids.isEmpty)
        XCTAssertTrue(ConsultationStore(store: store).questions.isEmpty)
        persistence.saveFavorites([favorite])
        store.set(nil, forKey: "native.favorites")
        XCTAssertTrue(persistence.restore().favorites.isEmpty)
        XCTAssertNil(store.data(forKey: "native.favorites.mirror"))
    }

    #if canImport(CryptoKit)
    func testMismatchedCatalogDigestDoesNotReplaceTheBundledRows() async throws {
        let initial = try JSONEncoder().encode(Array(NativePreviewFixtures.kindergartens.prefix(1)))
        let candidate = try JSONEncoder().encode(Array(NativePreviewFixtures.kindergartens.suffix(1)))
        let checked = metadata(count: 1, day: "2025-12-01")
        let invalid = Data("""
        {"sources":{"kindergartens":{"status":"complete","checkedAt":"2025-12-02T00:00:00Z",
         "totalCount":1,"checksumSha256":"\(String(repeating: "0", count: 64))"}}}
        """.utf8)
        let repo = KindergartenRepository(remoteLoader: { candidate }, localLoader: { initial },
            localManifest: { checked }, remoteManifest: { invalid })
        await repo.loadInitial()
        await repo.load()
        XCTAssertTrue(repo.refreshFailed)
        XCTAssertEqual(repo.origin, .bundled)
        XCTAssertEqual(repo.lookup.count, 1)
    }
    #endif
}
