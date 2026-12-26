import AppShell
import Foundation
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
