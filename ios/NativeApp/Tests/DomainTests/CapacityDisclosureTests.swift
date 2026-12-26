import Foundation
import Models
import XCTest

final class CapacityDisclosureTests: XCTestCase {
    private func decode(capacity: Int = 55, authorized: Any? = nil) throws -> KindergartenRaw {
        let input = makeTestKindergartenRaw(capacity: capacity, capacityMix: 10, capacitySpecial: 5)
        let encoded = try JSONEncoder().encode(input)
        var data = try XCTUnwrap(try JSONSerialization.jsonObject(with: encoded) as? [String: Any])
        if let authorized { data["authorized_capacity"] = authorized }
        return try JSONDecoder().decode(KindergartenRaw.self, from: JSONSerialization.data(withJSONObject: data))
    }

    func testLegacyDoesNotReconstructAuthorizedCapacity() throws {
        let legacy = Kindergarten(raw: try decode(capacity: 90), distance: 0)
        XCTAssertNil(legacy.authorizedCapacity)
        XCTAssertEqual(legacy.classCapacity, 55)
        XCTAssertEqual(legacy.capacityBreakdown, "인가 총정원 확인 필요 · 학급별 정원 합계 55명")
        XCTAssertNil(try decode(authorized: NSNull()).authorizedCapacity)
        XCTAssertNil(makeTestKindergartenRaw(capacityMix: Int.max).classCapacity)
        XCTAssertNil(makeTestKindergartenRaw(capacityMix: -1).classCapacity)
    }

    func testNewCapacityIncludesMixedAndSpecialClassesAndChecksPublishedBaseline() throws {
        for approved in [40, 55, 90] {
            let school = Kindergarten(raw: try decode(capacity: max(approved, 55), authorized: approved), distance: 0)
            XCTAssertEqual(school.capacityBreakdown, "인가 총정원 \(approved)명 · 학급별 정원 합계 55명")
        }
        XCTAssertThrowsError(try decode(authorized: 56))
        XCTAssertThrowsError(try decode(authorized: 0))
        XCTAssertThrowsError(try decode(authorized: -5))
        XCTAssertThrowsError(try decode(capacity: 60, authorized: NSNull()))
    }
}
