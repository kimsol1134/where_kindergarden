import XCTest
@testable import Services

final class AnalyticsPayloadTests: XCTestCase {
    func testEveryEventHasAnExplicitAllowListAndNeverAcceptsFreeText() {
        let schemas = AnalyticsEventFields.byName
        XCTAssertEqual(Set(schemas.keys), Set(AnalyticsEvent.allCases.map(\.rawValue)))
        for event in AnalyticsEvent.allCases {
            let knownKeys = schemas[event.rawValue] ?? []
            for value in [AnalyticsValue.string("교동 초등학교 근처 상담 메모"), .double(37.987654)] {
                let attempts = Dictionary(uniqueKeysWithValues: knownKeys.map { ($0, value) })
                XCTAssertTrue(AnalyticsPayload.event(event, attempts).isEmpty, event.rawValue)
            }
        }
    }

    func testThirtySearchConsultationAndShareTransmissionsOnlyKeepApprovedValues() {
        let school = UUID().uuidString
        let id = UUID().uuidString
        let samples: [(AnalyticsEvent, AnalyticsProperties)] = [
            (.searchExecuted, ["search_id": .string(id), "trigger": .string("map_area"),
                               "query_length_bucket": .string("4-7"), "elapsed_ms": .int(10),
                               "is_direct": .bool(true), "sigungu_code": .string("11110")]),
            (.consultationQuestionsSaved, ["flow_id": .string(id), "question_count": .int(1),
                                           "matched_comparison": .bool(true), "comparison_id": .string(id)]),
            (.compareShareResult, ["share_id": .string(id), "method": .string("system"),
                                   "result": .string("cancelled"), "compare_count": .int(3)])
        ]
        for i in 0..<30 {
            let (event, expected) = samples[i % samples.count]
            let extra: AnalyticsProperties = [
                "query": .string("서울 우리 동네 \(i)"), "question": .string("하원 상담 \(i)"),
                "lat": .double(37.123456), "longitude": .double(127.123456),
                "share_url": .string("https://example.org?id=\(i)"), "source": .string("비공개 메모"),
                "kindercode": .string(school), "session_id": .string(id),
                "experiment_id": .string("area_v1"), "experiment_arm": .string("A")
            ]
            XCTAssertEqual(AnalyticsPayload.event(event, expected.merging(extra) { _, new in new }), expected)
        }
    }

    func testIDsFixedChoicesDatesAndSessionPropertiesAreValidatedIndependently() {
        let school = UUID().uuidString
        let expected: AnalyticsProperties = ["kindercode": .string(school), "source": .string("search_detail"),
            "data_version": .string("2026-10-08T02:43:54.814Z"), "has_vacancy": .bool(false), "vacancy_count": .int(0)]
        var input = expected
        input["kindergarten_id"] = .string(UUID().uuidString)
        XCTAssertEqual(AnalyticsPayload.event(.vacancyViewed, input), expected)
        XCTAssertEqual(AnalyticsPayload.event(.vacancyViewed, ["data_version": .string("2026-10-08T02:43:54Z\n")]), [:])
        XCTAssertEqual(AnalyticsPayload.event(.searchExecuted, [
            "search_id": .string(school + "\0secret"), "radius": .int(372009),
            "trigger": .string("school?query=foo"), "sigungu_code": .string("１２３４５"),
            "result_count": .string("100"), "sort": .string("서울"), "elapsed_ms": .double(1.23)
        ]), [:])
        let session: AnalyticsProperties = [
            "days_since_install": .int(5), "session_id": .string(UUID().uuidString), "analytics_schema": .int(2)
        ]
        XCTAssertEqual(AnalyticsPayload.session(session.merging(["source": .string("location")]) { _, x in x }), session)
        XCTAssertEqual(AnalyticsPayload.session(["days_since_install": .int(-1), "analytics_schema": .int(1),
                                                  "session_id": .string("11")]), [:])
    }
}

@MainActor
final class SharePrivacyTests: XCTestCase {
    private final class Recorder: AnalyticsTracking {
        var isCollectionEnabled = true
        var events: [AnalyticsEvent] = []
        func track(event: AnalyticsEvent, properties: AnalyticsProperties) { events.append(event) }
        func updateSuperProperties(_ properties: AnalyticsProperties) {}
    }

    func testDisabledAndRevokedHandoffsStillWorkWithoutReplayingAfterReenable() {
        let recorder = Recorder()
        let store = InMemoryNativeAppStore()
        let tracker = ShareTracker(analytics: recorder, store: store)
        recorder.isCollectionEnabled = false
        let disabled = tracker.begin(.system, count: 2)
        XCTAssertNil(store.data(forKey: "native.pendingShare"))
        recorder.isCollectionEnabled = true
        XCTAssertTrue(tracker.finish(disabled, .completed))
        XCTAssertTrue(recorder.events.isEmpty)
        let revoked = tracker.begin(.kakao, count: 3)
        XCTAssertNotNil(store.data(forKey: "native.pendingShare"))
        recorder.isCollectionEnabled = false
        ShareTracker.discardReceipt(in: store)
        recorder.isCollectionEnabled = true
        XCTAssertTrue(tracker.finish(revoked, .handoffSucceeded))
        _ = ShareTracker(analytics: recorder, store: store)
        XCTAssertEqual(recorder.events, [.compareShareInitiated])
    }

    func testSceneReinitializationDoesNotEndAnActiveShareAndOptOutCleansUp() {
        let recorder = Recorder()
        let store = InMemoryNativeAppStore()
        let run = UUID()
        let tracker = ShareTracker(analytics: recorder, store: store, process: run)
        let request = tracker.begin(.system, count: 2)
        _ = ShareTracker(analytics: recorder, store: store, process: run)
        XCTAssertEqual(recorder.events, [.compareShareInitiated])
        XCTAssertTrue(tracker.finish(request, .completed))
        XCTAssertEqual(recorder.events, [.compareShareInitiated, .compareShareResult, .compareShared])
        _ = tracker.begin(.system, count: 2)
        recorder.isCollectionEnabled = false
        _ = ShareTracker(analytics: recorder, store: store)
        XCTAssertNil(store.data(forKey: "native.pendingShare"))
        XCTAssertEqual(recorder.events.count, 4)
    }
}
