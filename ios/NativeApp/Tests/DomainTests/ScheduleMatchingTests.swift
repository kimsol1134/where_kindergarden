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
}
