import XCTest
import Models
import Domain

final class ScheduleMatchingTests: XCTestCase {
    func testBoundaryCoverageAndUnusableDisclosures() throws {
        let request = try XCTUnwrap(SchoolHours(start: 510, end: 1110))
        XCTAssertTrue(try XCTUnwrap(SchoolHours(disclosed: "08:30~18:30")).includes(request))
        XCTAssertFalse(try XCTUnwrap(SchoolHours(disclosed: "08:31~18:30")).includes(request))
        XCTAssertFalse(try XCTUnwrap(SchoolHours(disclosed: "08:30~18:29")).includes(request))
        for raw in [nil, "", "09:00~09:00", "18:00~08:00", "08:60~19:00", "08:00~24:30",
                    "08:00~12:00 / 14:00~19:00", "평일 08:00~19:00"] as [String?] {
            XCTAssertNil(SchoolHours(disclosed: raw))
        }
    }

    func testCandidatesUseTheRequestedRadiusAndDistanceOrder() throws {
        let request = try XCTUnwrap(SchoolHours(start: 510, end: 1110))
        let center = Coordinates(lat: 37.5, lng: 127)
        let schools = [
            makeTestKindergartenRaw(kindercode: "far", lat: 37.508, lng: 127, operationHours: "07:30~19:00"),
            makeTestKindergartenRaw(kindercode: "outside", lat: 37.6, lng: 127, operationHours: "08:30~18:30"),
            makeTestKindergartenRaw(kindercode: "early-close", lat: 37.5, lng: 127, operationHours: "07:30~18:29"),
            makeTestKindergartenRaw(kindercode: "near", lat: 37.501, lng: 127, operationHours: "08:30~18:30"),
        ]
        XCTAssertEqual(SearchUseCase().scheduleCandidates(catalog: schools, near: center, radius: 1, hours: request).map(\.id),
                       ["near", "far"])
    }

    func testDisclosureParsingBoundariesAndDedicatedDescriptions() throws {
        let requested = try XCTUnwrap(SchoolHours(start: 510, end: 1110))
        let valid: [(String, Bool)] = [
            ("8:30~18:30", true), ("08:30–18:45", true), (" 08:00 - 18:30 ", true),
            ("00:00~23:59", true), ("08:31~18:30", false), ("08:30~18:29", false),
            ("8:00~19:00", true), ("00:00~00:01", false), ("18:29~18:30", false),
        ]
        for (clock, includes) in valid {
            XCTAssertEqual(try XCTUnwrap(SchoolHours(disclosed: clock)).includes(requested), includes)
        }
        for clock in ["24:00~24:01", "08:61~17:00", "08:1~18:00", "08:30~08:30", "-1:00~19:00",
                      "08:30~19:00~19:30", "08:00~12:00,13:00~18:30", "확인 필요", ""] {
            XCTAssertNil(SchoolHours(disclosed: clock), clock)
        }
        XCTAssertTrue(requested.fitDescription(for: requested).contains("두 시각"))
        XCTAssertTrue(try XCTUnwrap(SchoolHours(disclosed: "08:30~19:00")).fitDescription(for: requested).contains("시작과 같"))
        XCTAssertTrue(try XCTUnwrap(SchoolHours(disclosed: "08:00~18:30")).fitDescription(for: requested).contains("종료와 같"))
        XCTAssertTrue(try XCTUnwrap(SchoolHours(disclosed: "08:00~19:00")).fitDescription(for: requested).contains("종료 30분 전"))
    }

    func testHourComparisonRequiresEveryDisclosureAndExplainsTies() {
        let request = SchoolHours(disclosed: "08:30~18:30")
        let early = SchoolHours(disclosed: "08:00~18:30")
        let late = SchoolHours(disclosed: "08:30~19:15")
        XCTAssertNil(SchoolHours.comparisonSummary([request]))
        XCTAssertEqual(SchoolHours.comparisonSummary([request, SchoolHours(disclosed: "8:30 - 18:30")]),
                       "모두 공시 운영시간이 같아요. 08:30–18:30")
        XCTAssertEqual(SchoolHours.comparisonSummary([request, late]),
                       "공시 시작 시각은 같고 종료 시각은 최대 45분 차이예요.")
        XCTAssertEqual(SchoolHours.comparisonSummary([request, early]),
                       "공시 종료 시각은 같고 시작 시각은 최대 30분 차이예요.")
        XCTAssertEqual(SchoolHours.comparisonSummary([late, request, early]),
                       "공시 시작 시각은 최대 30분, 종료 시각은 최대 45분 차이예요.")
        XCTAssertEqual(SchoolHours.comparisonSummary([request, request, nil]), "1곳의 공시 운영시간을 확인할 수 없어요.")
        XCTAssertEqual(SchoolHours.comparisonSummary([nil, nil]), "2곳의 공시 운영시간을 확인할 수 없어요.")
    }

    func testScheduleRecoveryNeverChangesTheInputAndAllPreviewsMatchTheSearch() throws {
        let center = Coordinates(lat: 37.5, lng: 127)
        let catalog = [
            makeTestKindergartenRaw(kindercode: "late", lat: center.lat, lng: center.lng, operationHours: "08:45~19:00"),
            makeTestKindergartenRaw(kindercode: "early", lat: center.lat, lng: center.lng, operationHours: "08:30~18:00"),
            makeTestKindergartenRaw(kindercode: "both", lat: center.lat, lng: center.lng, operationHours: "09:00~18:00"),
            makeTestKindergartenRaw(kindercode: "unknown", lat: center.lat, lng: center.lng, operationHours: nil),
            makeTestKindergartenRaw(kindercode: "outside", lat: 37.513, lng: center.lng, operationHours: "08:00~19:00")
        ]
        let hours = try XCTUnwrap(SchoolHours(disclosed: "08:30~18:30"))
        let useCase = SearchUseCase()
        let preview = useCase.scheduleRecovery(catalog: catalog, near: center, radius: 1, hours: hours)
        XCTAssertTrue(useCase.scheduleCandidates(catalog: catalog, near: center, radius: 1, hours: hours).isEmpty)
        XCTAssertEqual(preview.unknownCount, 1)
        XCTAssertEqual(preview.widerRadius, 2)
        XCTAssertEqual(preview.widerCount, 1)
        XCTAssertEqual(preview.adjustments.map(\.count), [1, 0, 1, 1, 1, 3])
        for alternative in preview.adjustments {
            XCTAssertEqual(alternative.count, useCase.scheduleCandidates(catalog: catalog, near: center, radius: 1,
                                                                         hours: alternative.hours).count)
        }
        let short = try XCTUnwrap(SchoolHours(start: 1, end: 15))
        let narrow = useCase.scheduleRecovery(catalog: catalog, near: center, radius: 10, hours: short)
        XCTAssertNil(narrow.widerRadius)
        XCTAssertTrue(narrow.adjustments.isEmpty)
    }
}
