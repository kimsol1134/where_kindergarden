import Foundation
import Models
import XCTest

final class SchoolContactTests: XCTestCase {
    func testOnlyOneCompleteNumberCanOpenTheDialer() {
        XCTAssertEqual(SchoolContact.phone(" (02) 123-4567 ")?.absoluteString, "tel:021234567")
        XCTAssertEqual(SchoolContact.phone("031)123-4567")?.absoluteString, "tel:0311234567")
        XCTAssertEqual(SchoolContact.phone("070-1234-5678")?.absoluteString, "tel:07012345678")
        for raw in ["123-4567", ".02-123-4567", "02-123-4567~8", "02-123-4567/8", "031-222-3333,2",
                    "031-222-3333-4", "02-1234-567", "#113", "02-1234-5678#", "031-2345-6789 내선 12", "000-000-0000"] {
            XCTAssertNil(SchoolContact.phone(raw))
        }
    }

    func testWebOnlyAndExactRegistryQuery() throws {
        XCTAssertEqual(SchoolContact.homepage("school.example.org")?.host, "school.example.org")
        XCTAssertEqual(SchoolContact.homepage("https://school.example.org")?.scheme, "https")
        XCTAssertEqual(SchoolContact.homepage("http://school.example.org")?.scheme, "http")
        for raw in ["file:///tmp/x", "javascript:alert(1)", "kakaotalk://school.example.org",
                    "http://user:pass@example.org", "htp://school.example.org", "//site.com", "https://127.0.0.1",
                    "학교 홈페이지", "http://", "https://bad.com\\text"] {
            XCTAssertNil(SchoolContact.homepage(raw))
        }
        let url = try XCTUnwrap(SchoolContact.registry(name: "같은 이름 & 원", province: "11", district: "11110"))
        let parts = try XCTUnwrap(URLComponents(url: url, resolvingAgainstBaseURL: false))
        XCTAssertEqual(parts.host, "e-childschoolinfo.moe.go.kr")
        XCTAssertEqual(parts.queryItems?.compactMap(\.value), ["같은 이름 & 원", "11", "11110"])
    }
}
