import AppShell
import Foundation
import Models
import Services
import SwiftUI

/// The test-only app is built in a disposable simulator without signing keys,
/// analytics tokens, personal data or a network catalog.
private final class OfflineProtocol: URLProtocol {
    override class func canInit(with request: URLRequest) -> Bool { true }
    override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }
    override func startLoading() {
        client?.urlProtocol(self, didFailWithError: URLError(.notConnectedToInternet))
    }
    override func stopLoading() {}
}

@main
@MainActor
struct NativeQA: App {
    private let session: URLSession

    init() {
        precondition(Bundle.main.bundleIdentifier == "com.solkim.kindergarden.qa")
        if ProcessInfo.processInfo.arguments.contains("-qaSeedRecentPlaces") {
            let persistence = NativeAppPersistence()
            persistence.markAsLaunched()
            persistence.saveRecentSearches([
                RecentSearch(label: "서울시청", coordinates: Coordinates(lat: 37.5665, lng: 126.9780), searchType: .place),
                RecentSearch(label: "부산시청", coordinates: Coordinates(lat: 35.1796, lng: 129.0756), searchType: .place)
            ])
        }
        let config = URLSessionConfiguration.ephemeral
        config.protocolClasses = [OfflineProtocol.self]
        session = URLSession(configuration: config)
    }

    var body: some Scene {
        WindowGroup {
            NativeRootView(configuration: NativeAppConfiguration(kakaoAppKey: nil), remoteSession: session)
        }
    }
}
