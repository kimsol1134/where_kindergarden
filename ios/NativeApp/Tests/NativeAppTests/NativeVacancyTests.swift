import XCTest
@testable import Features
@testable import Models
@testable import Services

final class NativeVacancyTests: XCTestCase {
    @MainActor
    func testVacancyRepositoryFallsBackToLocalDataWhenRemoteFails() async throws {
        let localJSON = """
        {
          "version": "2026-03-19",
          "source": "local",
          "aidYear": "2026",
          "totalCount": 1,
          "positiveCount": 1,
          "items": {
            "A001": {
              "kindercode": "A001",
              "aidYear": "2026",
              "vacancyCount": 2,
              "updatedAt": "2026-03-19T00:00:00Z",
              "preschCd": null,
              "upperEduOfficeCd": null,
              "eduOfficeCd": null,
              "foundType": "국공립",
              "name": "역삼유치원",
              "address": "서울 강남구 역삼로 123",
              "phone": "02-1234-5678",
              "detail": []
            }
          }
        }
        """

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

        XCTAssertEqual(dataset.version, "2026-03-19")
        XCTAssertEqual(dataset.items["A001"]?.vacancyCount, 2)
        XCTAssertEqual(repository.publicationLabel(for: "A001"), "2명")
        let stale = VacancyRepository(now: { Date(timeIntervalSince1970: 1_774_500_000) }, localLoader: { Data(localJSON.utf8) })
        await stale.load()
        XCTAssertNil(stale.vacancy(for: "A001"))
        XCTAssertEqual(stale.publicationLabel(for: "A001"), "갱신 필요")
        let zero = localJSON.replacingOccurrences(of: "\"vacancyCount\": 2", with: "\"vacancyCount\": 0")
            .replacingOccurrences(of: "\"positiveCount\": 1", with: "\"positiveCount\": 0")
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
        XCTAssertEqual(repository.publicationLabel(for: "school"), "공개 기간 종료")
        XCTAssertEqual(repository.observationProperties(for: "school")["load_state"], .string("outside_publication_period"))
        XCTAssertNil(repository.observationProperties(for: "school")["has_vacancy"])
    }
}
