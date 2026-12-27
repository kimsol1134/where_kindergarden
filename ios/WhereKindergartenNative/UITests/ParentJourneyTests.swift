import XCTest

/// One journey per new QA installation. The runner uses two device widths and
/// two text sizes. Screenshots in xcresult are for local human review only.
final class ParentJourneyTests: XCTestCase {
    private let app = XCUIApplication()

    private func move(_ direction: CGFloat) {
        let share = app.buttons["compare.shareButton"].firstMatch
        let bottom = share.exists && share.isHittable
            ? min(0.69, (share.frame.minY - 25) / app.frame.height) : 0.69
        let start = app.coordinate(withNormalizedOffset: CGVector(dx: 0.48, dy: direction > 0 ? bottom : 0.25))
        let end = start.withOffset(CGVector(dx: 0, dy: direction * -min(0.31, bottom - 0.20) * app.frame.height))
        start.press(forDuration: 0.05, thenDragTo: end, withVelocity: .slow, thenHoldForDuration: 0.12)
    }

    private func visible(_ element: XCUIElement) -> Bool {
        guard element.exists, element.isHittable else { return false }
        var viewport = app.frame.insetBy(dx: 0, dy: 55)
        // A partially visible control can still be hittable behind the fixed share button.
        if element.identifier.hasSuffix(".compare") || element.identifier == "compare.differences" {
            let share = app.buttons["compare.shareButton"].firstMatch
            if share.exists {
                viewport.size.height = max(0, share.frame.minY - 8 - viewport.minY)
            }
        }
        return viewport.contains(CGPoint(x: element.frame.midX, y: element.frame.midY))
    }

    private func tap(_ element: XCUIElement, scroll: Bool = true,
                     file: StaticString = #filePath, line: UInt = #line) {
        if scroll {
            _ = element.waitForExistence(timeout: 2)
            // At the largest text size the comparison matrix occupies many screens.
            let steps = element.exists && element.identifier == "questions.pick.compare" ? 90 : 16
            for direction in [CGFloat(1), -1] {
                for _ in 0..<steps {
                    if visible(element) { element.tap(); return }
                    move(direction)
                }
            }
        }
        guard element.waitForExistence(timeout: 6), element.isHittable else {
            XCTFail("Unavailable element \(element)", file: file, line: line)
            return
        }
        element.tap()
    }

    private func button(_ prefix: String, excluding id: String = "") -> XCUIElement {
        app.buttons.matching(NSPredicate(format: "identifier BEGINSWITH %@ AND identifier != %@", prefix, id)).firstMatch
    }

    private func snapshot(_ name: String) {
        let image = XCTAttachment(screenshot: app.screenshot())
        image.name = name
        image.lifetime = .keepAlways
        add(image)
    }

    func testFindCompareConsultAndPreviewFamilyLink() {
        continueAfterFailure = false
        app.launchArguments = ["-AppleLanguages", "(ko)", "-AppleLocale", "ko_KR"]
        app.launch()
        tap(app.buttons["onboarding.skip"], scroll: false)
        let mode = app.buttons["search.switchLayout"]
        XCTAssertTrue(mode.waitForExistence(timeout: 10))
        if mode.label.contains("목록만") { tap(mode, scroll: false) }
        // With accessibility sizes the header fills the screen. Scroll until the
        // lazy results list creates a real row, then check it before capturing.
        let school = button("search.school.")
        for _ in 0..<12 {
            if visible(school) { break }
            move(1)
        }
        XCTAssertTrue(school.waitForExistence(timeout: 8))
        snapshot("00-school-list")
        // This step also exercises the separately hosted results sheet on standard type.
        tap(button("search.school."))
        XCTAssertTrue(app.buttons["detail.close"].waitForExistence(timeout: 4))
        snapshot("01-school-detail")
        tap(app.buttons["detail.close"], scroll: false)

        let first = button("search.compareToggle.")
        for _ in 0..<10 {
            if first.exists { break }
            move(1)
        }
        XCTAssertTrue(first.waitForExistence(timeout: 5))
        let code = first.identifier
        tap(first)
        tap(button("search.compareToggle.", excluding: code))
        tap(app.tabBars.buttons["비교"], scroll: false)
        let differences = app.descendants(matching: .any)["compare.differences"]
        tap(differences)
        XCTAssertFalse(app.buttons["compare.dismissPreview"].exists)
        snapshot("02-compare")

        tap(app.buttons["questions.pick.compare"])
        tap(button("questions.choice."))
        tap(app.buttons["questions.save"], scroll: false)
        tap(app.buttons["questions.open.compare"])
        XCTAssertFalse(app.buttons["compare.dismissPreview"].exists)
        let question = button("questions.toggle.")
        for _ in 0..<8 {
            if question.exists { break }
            move(1)
        }
        XCTAssertTrue(question.waitForExistence(timeout: 5))
        tap(question)
        XCTAssertTrue(app.buttons["questions.undo"].waitForExistence(timeout: 4))
        snapshot("03-consultation")
        tap(app.buttons["questions.undo"], scroll: false)
        XCTAssertEqual(question.value as? String, "미확인")

        tap(app.tabBars.buttons["비교"], scroll: false)
        tap(app.buttons["compare.shareButton"], scroll: false)
        XCTAssertTrue(app.buttons["compare.dismissPreview"].waitForExistence(timeout: 5))
        XCTAssertTrue(app.buttons["compare.systemShareButton"].exists)
        XCTAssertTrue(app.buttons["compare.copyLink"].exists)
        snapshot("04-share-preview")
        tap(app.buttons["compare.dismissPreview"], scroll: false)
        XCTAssertTrue(app.buttons["compare.shareButton"].waitForExistence(timeout: 5))
        // Do not open a third-party app, modify the clipboard or send a message.
        app.terminate()
        app.launchArguments.append("-qaSeedRecentPlaces")
        app.launch()
        let area = app.descendants(matching: .any)["search.areaSummary"]
        XCTAssertTrue(area.waitForExistence(timeout: 8))
        XCTAssertTrue(area.label.contains("서울시청"))
        tap(app.tabBars.buttons["찜한곳"], scroll: false)
        let busan = app.buttons.matching(NSPredicate(format: "identifier == %@ AND label CONTAINS %@",
                                                      "saved.recent", "부산시청")).firstMatch
        tap(busan)
        XCTAssertTrue(area.waitForExistence(timeout: 5))
        XCTAssertTrue(area.label.contains("부산시청"))
        XCTAssertTrue(app.tabBars.buttons["탐색"].isSelected)
    }
}
