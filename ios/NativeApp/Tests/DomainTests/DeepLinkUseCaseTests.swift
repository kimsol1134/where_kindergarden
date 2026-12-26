import Foundation
import Testing
import Models
@testable import Domain

struct DeepLinkUseCaseTests {
    let sut = DeepLinkUseCase()

    @Test func resolve_compareURL_returnsCompareDestination() {
        let url = URL(string: "wherekindergarten://compare?ids=A001,A002")!

        let destination = sut.resolve(url)

        #expect(destination == .compare(ids: ["A001", "A002"]))
    }

    @Test func resolve_searchURL_returnsSearchDestination() {
        let url = URL(string: "wherekindergarten://search?q=test")!

        let destination = sut.resolve(url)

        #expect(destination == .search(query: "test"))
    }

    @Test func schoolPagesKeepIdentityAcrossWebAndCustomSchemes() throws {
        let host = "https://where-kindergarden.vercel.app"
        let code = "1ecec08c-f652-b044-e053-0a32095ab044"
        for route in [host + "/kindergarten/" + code + "/", host + "/kindergarten/" + code,
                      host + "/search/?school=" + code, "wherekindergarten://school?id=" + code] {
            let url = try #require(URL(string: route))
            #expect(sut.resolve(url) == .school(id: code))
        }
        let valid = try #require(URL(string: host + "/compare/?ids=A,B"))
        #expect(sut.resolve(valid) == .compare(ids: ["A", "B"]))
        for route in [host + "/kindergarten/a%2Fb", host + "/kindergarten/a/b",
                      host + "/kindergarten/a//", host + "/kindergarten/",
                      host + "/search/?school=A&q=other", host + "/search/?school=A&school=B",
                      host + "/search?q=" + String(repeating: "x", count: 101),
                      "https://where-kindergarden.vercel.app.evil.test/kindergarten/A/",
                      "https://name@where-kindergarden.vercel.app/kindergarten/B",
                      host + ":8989/kindergarten/A", "wherekindergarten://school?id=1&id=2",
                      "wherekindergarten://school?id=%2F", "wherekindergarten://other/compare?ids=A",
                      "wherekindergarten://school/other?id=A", "wherekindergarten://school"] {
            let url = try #require(URL(string: route))
            #expect(sut.resolve(url) == nil)
        }
    }

    @Test func resolve_invalidURL_returnsNil() {
        let url = URL(string: "https://example.com/unknown")!

        let destination = sut.resolve(url)

        #expect(destination == nil)
    }

    @Test func rejectInvalidOrAmbiguousSharedIDs() throws {
        for query in ["ids=", "ids=a,b,c,d", "ids=a,a", "ids=a,,c", "ids=one&ids=two",
                      "ids=A%26memo%3Dprivate", "ids=A,123.45", "ids=../../test"] {
            let url = try #require(URL(string: "https://where-kindergarden.vercel.app/compare?" + query))
            #expect(sut.resolve(url) == nil)
        }
        #expect(DeepLinkBuilder().compareURL(ids: ["ok", "other&memo=x"]) == nil)
    }
}
