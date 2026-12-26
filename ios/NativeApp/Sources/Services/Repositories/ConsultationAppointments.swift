import Foundation
import Observation

/// Only a school code and the minute of a user-confirmed save are kept locally.
/// This ledger does not read calendars or create events itself.
@MainActor @Observable
public final class ConsultationAppointments {
    public enum Access { case editorAvailable, denied, restricted }
    public enum Outcome { case saved, cancelled, failed }
    public enum Request: Equatable {
        case ready(Ticket), past, unavailable, duplicate, busy
    }

    public struct Ticket: Identifiable, Equatable, Sendable {
        public let id = UUID()
        public let schoolID: String
        public let start: Date
        public var end: Date { start.addingTimeInterval(30 * 60) }
    }

    public nonisolated static let timeZone = TimeZone(identifier: "Asia/Seoul") ?? TimeZone(secondsFromGMT: 9 * 3600)!
    private let storage: CodableStoredValue<[String: [Date]]>
    private let now: () -> Date
    private var saved: [String: [Date]]
    private var active: Ticket?

    public init(store: NativeAppDataStoring = UserDefaults.standard, now: @escaping () -> Date = Date.init) {
        let storage = CodableStoredValue<[String: [Date]]>(key: .consultationAppointments, store: store)
        self.storage = storage
        self.now = now
        let today = now()
        saved = storage.load(defaultValue: [:]).mapValues { $0.filter { $0 >= today } }.filter { !$0.value.isEmpty }
        storage.save(saved)
    }

    private static func minute(_ date: Date) -> Date {
        Date(timeIntervalSince1970: floor(date.timeIntervalSince1970 / 60) * 60)
    }

    public func upcoming(schoolID: String) -> [Date] {
        (saved[schoolID] ?? []).filter { $0 >= now() }.sorted()
    }

    public func request(schoolID: String, start: Date, access: Access) -> Request {
        guard active == nil else { return .busy }
        guard access == .editorAvailable, !schoolID.isEmpty else { return .unavailable }
        let start = Self.minute(start)
        guard start > now() else { return .past }
        guard !(saved[schoolID] ?? []).contains(start) else { return .duplicate }
        let ticket = Ticket(schoolID: schoolID, start: start)
        active = ticket
        return .ready(ticket)
    }

    /// Record the final time shown by the system editor if the user changed it.
    @discardableResult
    public func finish(_ ticket: Ticket, outcome: Outcome, editedStart: Date? = nil) -> Bool {
        guard active == ticket else { return false }
        active = nil
        guard outcome == .saved else { return false }
        let actual = Self.minute(editedStart ?? ticket.start)
        var times = Set(saved[ticket.schoolID] ?? [])
        times.insert(actual)
        saved[ticket.schoolID] = times.sorted()
        storage.save(saved)
        return true
    }

    public func forget(_ schoolID: String) {
        saved[schoolID] = nil
        if active?.schoolID == schoolID { active = nil }
        storage.save(saved)
    }

    public func forgetAll() {
        saved = [:]
        active = nil
        storage.save(saved)
    }
}
