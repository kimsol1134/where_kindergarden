import Foundation
import XCTest
@testable import Models
@testable import Services

final class ReviewEvidenceTests: XCTestCase {
    private func review(extra: String = "", id: String = "first", url: String = "https://example.org/post") throws -> ReviewLink {
        let data = Data("""
        {"id":"\(id)", "title":"활동", "kindergartenId":"A", "source":"naver_blog", "url":"\(url)",
         "snippet":"내용", "collectedAt":"2026-12-01T01:00:00Z"\(extra)}
        """.utf8)
        return try JSONDecoder().decode(ReviewLink.self, from: data)
    }

    func testIdentityUncertaintyAndConflictingDates() throws {
        let renamed = try review(extra: #", "date":"2026-12-03", "structuredFields":{"institutionName":"종전유치원"}"#)
        XCTAssertEqual(renamed.dateLabel, "작성일 확인 필요 · 수집 2026-12-01")
        XCTAssertNil(renamed.writtenDay)
        XCTAssertTrue(renamed.identityNote(schoolName: "현재유치원")?.contains("공시명") == true)
        let abbreviated = try review(extra: #", "structuredFields":{"kindergartenName":"가람초 병설유치원 "}"#)
        XCTAssertNil(abbreviated.identityNote(schoolName: "가람초등학교병설유치원"))
        let derived = abbreviated.markingSharedDestination()
        XCTAssertTrue(derived.identityNote(schoolName: "가람초등학교병설유치원")?.contains("여러 원") == true)
        XCTAssertFalse(try JSONDecoder().decode(ReviewLink.self, from: JSONEncoder().encode(derived)).sharedDestination)
    }

    func testCafeLinksUseHTTPSPreserveArticleQueryAndDeduplicateBeforeDisplay() throws {
        let address = "cafe.naver.com/ArticleRead.nhn?clubid=20&articleid=137"
        let legacy = try review(url: "http://" + address)
        let secure = try review(id: "other", url: "https://" + address)
        XCTAssertEqual(legacy.originalURL?.absoluteString, secure.url)
        XCTAssertEqual(ReviewLink.visible([legacy, secure], for: "A").map(\.url), [secure.url])
        XCTAssertTrue(legacy.url.hasPrefix("http:"))
        XCTAssertNil(try review(url: "http://example.org/test").originalURL)
        XCTAssertNil(try review(url: "http://cafe.naver.com.example.org/test").originalURL)
    }

    func testLegacyLinksAccessAndExperienceDates() throws {
        let old = try review()
        XCTAssertEqual(old.access, .unknown)
        XCTAssertEqual(old.dateLabel, "시점 미상 · 수집 2026-12-01")
        let attended = try review(extra: #", "accessMode":"login", "structuredFields":{"attendanceYear":2018}, "evidenceType":"native_review_page""#)
        XCTAssertEqual(attended.access.label, "로그인 필요")
        XCTAssertEqual(attended.dateLabel, "재원 2018년 · 수집 2026-12-01")
        XCTAssertEqual(attended.evidenceLabel, "재원 경험 후기")
        let authored = try review(extra: #", "accessMode":"public", "date":"2025-05-14", "structuredFields":{"attendanceYear":"2019"}"#)
        XCTAssertEqual(authored.access, .open)
        XCTAssertEqual(authored.dateLabel, "재원 2019년 · 작성 2025-05-14 · 수집 2026-12-01")
        let restricted = try review(extra: #", "accessMode":"partner", "date":"2025-02-29", "structuredFields":{"attendanceYear":"not-known"}"#)
        XCTAssertEqual(restricted.access, .partner)
        XCTAssertEqual(restricted.dateLabel, old.dateLabel)
        XCTAssertEqual(try review(extra: #", "accessMode":"unrecognized""#).access, .unknown)
        XCTAssertEqual(try review(extra: #", "structuredFields":{"snippetOnly":true}"#).evidenceLabel, "검색 목록 발췌 · 홍보 글 포함 가능")
    }

    func testPublicFirstOnlySafeApprovedAndMatchedOriginals() throws {
        let old = try review()
        let open = try review(extra: #", "accessMode":"public""#, id: "second")
        let login = try review(extra: #", "accessMode":"login""#, id: "third", url: "https://example.org/login")
        let unsafe = try review(id: "unsafe", url: "javascript:alert(1)")
        let hidden = try review(extra: #", "approvalStatus":"rejected""#, id: "rejected", url: "https://example.org/bad")
        XCTAssertNil(unsafe.originalURL)
        XCTAssertNil(try review(url: "https://user:pass@example.com").originalURL)
        XCTAssertEqual(ReviewLink.visible([login, old, open, unsafe, hidden, open], for: "A").map(\.id), ["second", "third"])
        XCTAssertTrue(ReviewLink.visible([open], for: "B").isEmpty)
    }

    @MainActor
    func testBadRemoteKeepsPreviousVerifiedCache() async throws {
        let cache = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: cache) }
        let good = try JSONEncoder().encode(ReviewsData(version: "2026-11-03", totalCount: 1,
                                                       kindergartenCount: 1, reviews: ["A": [try review()]]))
        let repo = ReviewRepository(cacheURL: cache, remoteLoader: { good }, localLoader: { Data() })
        await repo.load()
        XCTAssertEqual(repo.reviews(for: "A").count, 1)
        let broken = try JSONEncoder().encode(ReviewsData(version: "2026-11-04", totalCount: 21,
                                                         kindergartenCount: 1, reviews: ["A": [try review()]]))
        let restored = ReviewRepository(cacheURL: cache, remoteLoader: { broken }, localLoader: { Data() })
        await restored.load()
        XCTAssertEqual(restored.reviewsData?.version, "2026-11-03")
        XCTAssertFalse(restored.reviews(for: "A").isEmpty)
        XCTAssertNotNil(restored.error)
        XCTAssertEqual(try Data(contentsOf: cache), good)
    }

    @MainActor
    func testPublishedArchiveAndAllLegacyRows() async throws {
        let root = ProcessInfo.processInfo.environment["SCHOOL_REGRESSION_ROOT"]
            .map { URL(fileURLWithPath: $0) } ??
            (0..<5).reduce(URL(fileURLWithPath: #filePath)) { path, _ in path.deletingLastPathComponent() }
        let url = root.appendingPathComponent("public/data/reviews.json")
        guard FileManager.default.fileExists(atPath: url.path) else { throw XCTSkip("Requires the public archive") }
        let repo = ReviewRepository(localLoader: { try Data(contentsOf: url) })
        await repo.load()
        let data = try XCTUnwrap(repo.reviewsData)
        let rows = data.reviews.values.flatMap { $0 }
        XCTAssertEqual(rows.count, data.totalCount)
        XCTAssertGreaterThan(rows.count, 100)
        let uses = Dictionary(grouping: rows, by: \.url)
        XCTAssertTrue(rows.allSatisfy { $0.sharedDestination == ((uses[$0.url]?.count ?? 0) > 1) })
        XCTAssertTrue(data.reviews.values.allSatisfy { Set($0.map(\.url)).count == $0.count })
        XCTAssertTrue(rows.filter { $0.date == nil && $0.attendanceYear == nil }.allSatisfy { $0.dateLabel.hasPrefix("시점 미상") })
        XCTAssertTrue(rows.filter { $0.accessMode == nil }.allSatisfy { $0.access == .unknown })
        print("Review presentation \(rows.count) links across \(data.kindergartenCount) schools")
    }
}
