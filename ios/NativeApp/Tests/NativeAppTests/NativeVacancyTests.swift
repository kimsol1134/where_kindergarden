import XCTest
@testable import Features
@testable import Models
@testable import Services

final class NativeVacancyTests: XCTestCase {
    private let published = """
        {
          "version": "2026-03-19T00:00:00Z",
          "source": "https://www.go-firstschool.go.kr/PAMS_SS", "aidYear": "2026",
          "publicationPeriod": {
            "opensOn": "2026-03-03", "closesOn": "2026-10-08",
            "source": "https://www.go-firstschool.go.kr/PAMS_SS/selectHm10mGridList.do"
          },
          "quality": {
            "status": "complete", "startedAt": "2026-03-18T23:55:00Z", "completedAt": "2026-03-19T00:00:00Z",
            "regionsRequested": 261, "regionsSucceeded": 261, "regionsFailed": 0, "listCompleteness": 1,
            "detailRequested": 1, "detailSucceeded": 1, "detailFailed": 0, "detailCoverage": 1, "failures": []
          },
          "totalCount": 1, "positiveCount": 1,
          "items": {
            "A001": {
              "kindercode": "A001", "aidYear": "2026", "vacancyCount": 2, "updatedAt": "2026-03-19",
              "name": "역삼유치원", "address": "서울 강남구 역삼로 123", "phone": "02-1234-5678",
              "detail": [{"rowNo":1, "age":"3세", "course":"일반", "vacancyCount": 2}]
            }
          }
        }
        """

    @MainActor
    func testVacancyRepositoryFallsBackToLocalDataWhenRemoteFails() async throws {
        let localJSON = published

        let repository = VacancyRepository(
            remoteLoader: {
                throw NativeAppDataError.invalidHTTPStatus(500)
            },
            now: { Date(timeIntervalSince1970: 1_773_878_400) },
            localLoader: {
                Data(localJSON.utf8)
            }
        )

        await repository.load()
        let dataset = try XCTUnwrap(repository.vacancyData)

        XCTAssertEqual(dataset.version, "2026-03-19T00:00:00Z")
        XCTAssertEqual(dataset.items["A001"]?.vacancyCount, 2)
        XCTAssertEqual(repository.publicationLabel(for: "A001"), "2명")
        let stale = VacancyRepository(now: { Date(timeIntervalSince1970: 1_774_500_000) }, localLoader: { Data(localJSON.utf8) })
        await stale.load()
        XCTAssertNil(stale.vacancy(for: "A001"))
        XCTAssertEqual(stale.publicationLabel(for: "A001"), "갱신 필요")
        let zero = localJSON.replacingOccurrences(of: "\"vacancyCount\": 2", with: "\"vacancyCount\": 0")
            .replacingOccurrences(of: "\"positiveCount\": 1", with: "\"positiveCount\": 0")
            .replacingOccurrences(of: "\"detailRequested\": 1", with: "\"detailRequested\": 0")
            .replacingOccurrences(of: "\"detailSucceeded\": 1", with: "\"detailSucceeded\": 0")
        let registered = VacancyRepository(now: { Date(timeIntervalSince1970: 1_773_878_400) }, localLoader: { Data(zero.utf8) })
        await registered.load()
        XCTAssertEqual(registered.publicationLabel(for: "A001"), "0명")
        XCTAssertEqual(registered.publicationLabel(for: "none"), "정보 없음")
        let broken = VacancyRepository(localLoader: { Data("{}".utf8) })
        await broken.load()
        XCTAssertEqual(broken.publicationLabel(for: "A001"), "확인 필요")
        XCTAssertNil(repository.observationProperties(for: "missing")["vacancy_count"])
    }

    @MainActor
    func testPublicationClosureIsDistinctFromZeroSeatsAndMissingSchool() async throws {
        let json = """
        {"version":"2026-10-08","source":"official","aidYear":"2026","totalCount":0,"positiveCount":0,
         "availability":{"status":"outside_publication_period","nextOpensOn":"2027-03-02"},"items":{}}
        """
        let repository = VacancyRepository(localLoader: { Data(json.utf8) })
        await repository.load()
        XCTAssertEqual(repository.vacancyData?.availability?.nextOpensOn, "2027-03-02")
        let day = try XCTUnwrap(PublicDataManifest.timestamp("2027-03-02"))
        XCTAssertEqual(repository.publicationLabel(for: "school", at: day.addingTimeInterval(-1)), "공개 기간 종료")
        XCTAssertEqual(repository.publicationLabel(for: "school", at: day), "공개 재개 확인 중")
        XCTAssertEqual(repository.observationProperties(for: "school")["load_state"], .string("outside_publication_period"))
        XCTAssertNil(repository.observationProperties(for: "school")["has_vacancy"])
    }

    @MainActor
    func testPublicationClosureBeatsOldListingsEvenAfterOfflineRestart() async throws {
        let cache = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: cache) }
        let earlier = Data(published.replacingOccurrences(of: "2026-03-19", with: "2026-10-07")
            .replacingOccurrences(of: "2026-03-18", with: "2026-10-06")
            .replacingOccurrences(of: "A001", with: "A").utf8)
        let closed = Data("""
        {"version":"2026-10-08","source":"official","aidYear":"2026","totalCount":0,"positiveCount":0,
         "availability":{"status":"outside_publication_period","nextOpensOn":"2027-03-02"},"items":{}}
        """.utf8)
        let date = try XCTUnwrap(PublicDataManifest.timestamp("2026-10-09"))
        let initial = VacancyRepository(cacheURL: cache, remoteLoader: { closed }, now: { date }, localLoader: { earlier })
        await initial.load()
        XCTAssertEqual(initial.publicationLabel(for: "A", at: date), "공개 기간 종료")
        for incoming in [Data(), earlier, Data(String(decoding: earlier, as: UTF8.self)
            .replacingOccurrences(of: "2026-10-07", with: "2099-12-01").utf8)] {
            let restart = VacancyRepository(cacheURL: cache, remoteLoader: { incoming },
                                            now: { date }, localLoader: { earlier })
            await restart.load()
            XCTAssertNotNil(restart.error)
            XCTAssertNil(restart.vacancy(for: "A"))
            XCTAssertEqual(restart.publicationLabel(for: "A", at: date), "공개 기간 종료")
            XCTAssertEqual(try Data(contentsOf: cache), closed)
        }
    }

    @MainActor
    func testUnverifiedRemoteReopeningNeverPublishesOrGetsCached() async throws {
        let invalid = [
            (#""quality""#, #""ignored""#),
            (#""publicationPeriod""#, #""invalid""#),
            ("www.go-firstschool.go.kr/PAMS_SS/select", "example.org/select"),
            ("2026-03-03", "2026-03-20"),
            ("2026-10-08", "2026-09-31"),
            ("2026-03-18T23:55:00Z", "2026-03-18T14:59:00Z"),
            (#""regionsSucceeded": 261"#, #""regionsSucceeded": 260"#),
            (#""detailSucceeded": 1"#, #""detailSucceeded": 0"#),
            (#""complete""#, #""partial""#),
            (#""updatedAt": "2026-03-19""#, #""updatedAt": "2026-03-20""#),
            (#""vacancyCount": 2}]"#, #""vacancyCount": 1}]"#),
            (#""vacancyCount": 2"#, #""vacancyCount": 100001"#)
        ]
        let closed = Data("""
        {"version":"2025-10-08","source":"official","aidYear":"2025","totalCount":0,"positiveCount":0,
         "availability":{"status":"outside_publication_period","nextOpensOn":"2026-03-03"},"items":{}}
        """.utf8)
        let cache = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: cache) }
        let observed = Date(timeIntervalSince1970: 1_773_878_400)
        for (before, after) in invalid {
            XCTAssertTrue(published.contains(before))
            let candidate = Data(published.replacingOccurrences(of: before, with: after).utf8)
            let repo = VacancyRepository(cacheURL: cache, remoteLoader: { candidate },
                                         now: { observed }, localLoader: { closed })
            await repo.load()
            XCTAssertNotNil(repo.error, before)
            XCTAssertNil(repo.vacancy(for: "A001"), before)
            XCTAssertFalse(FileManager.default.fileExists(atPath: cache.path), before)
        }
        let current = Data(published.utf8)
        let repo = VacancyRepository(cacheURL: cache, remoteLoader: { current },
                                     now: { observed }, localLoader: { closed })
        await repo.load()
        XCTAssertNil(repo.error)
        XCTAssertEqual(repo.vacancy(for: "A001")?.vacancyCount, 2)
        XCTAssertEqual(try Data(contentsOf: cache), current)
    }

    func testCheckDeadlineAccountsForExpiryClosureAndOutages() throws {
        let data = try JSONDecoder().decode(VacancyDataset.self, from: Data(published.utf8))
        let instant = try XCTUnwrap(PublicDataManifest.timestamp(data.version))
        let lastHour = instant.addingTimeInterval(71 * 3_600)
        XCTAssertEqual(VacancyDataset.nextCheck(for: data, checkedAt: lastHour, failed: false)
            .timeIntervalSince(instant), 72 * 3_600 + 0.001, accuracy: 0.0001)
        XCTAssertEqual(VacancyDataset.nextCheck(for: data, checkedAt: instant, failed: false)
            .timeIntervalSince(instant), 6 * 3_600)
        XCTAssertEqual(VacancyDataset.nextCheck(for: nil, checkedAt: instant, failed: true)
            .timeIntervalSince(instant), 900)
        let end = try XCTUnwrap(PublicDataManifest.timestamp("2026-10-09"))
        XCTAssertEqual(VacancyDataset.nextCheck(for: data, checkedAt: end.addingTimeInterval(-10), failed: false), end)
    }

    @MainActor
    func testLastPublicationDayEndsAtKoreanMidnightBeforeThe72HourLimit() async throws {
        let data = Data(published.replacingOccurrences(of: "2026-10-08", with: "2026-03-20").utf8)
        let end = try XCTUnwrap(PublicDataManifest.timestamp("2026-03-21"))
        for delta in [-0.1, 0, 1] {
            let repo = VacancyRepository(now: { end.addingTimeInterval(delta) }, localLoader: { data })
            await repo.load()
            XCTAssertEqual(repo.vacancy(for: "A001")?.vacancyCount, delta < 0 ? 2 : nil)
            XCTAssertEqual(repo.isExpired, delta >= 0)
        }
    }
}
