import Foundation

/// A continuous, same-day interval in local clock minutes.
public struct SchoolHours: Equatable, Sendable {
    public let start: Int
    public let end: Int

    public init?(start: Int, end: Int) {
        guard (0..<1440).contains(start), (0..<1440).contains(end), start < end else { return nil }
        self.start = start
        self.end = end
    }

    public init?(disclosed: String?) {
        guard let disclosed else { return nil }
        let parts = disclosed.components(separatedBy: CharacterSet(charactersIn: "~-–"))
        guard parts.count == 2, let start = Self.minutes(parts[0]), let end = Self.minutes(parts[1]) else { return nil }
        self.init(start: start, end: end)
    }

    private static func minutes(_ clock: String) -> Int? {
        let parts = clock.trimmingCharacters(in: .whitespaces).components(separatedBy: ":")
        guard parts.count == 2, (1...2).contains(parts[0].count), parts[1].count == 2,
              parts.allSatisfy({ !$0.isEmpty && $0.utf8.allSatisfy { (48...57).contains($0) } }),
              let h = Int(parts[0]), let m = Int(parts[1]), h < 24, m < 60 else { return nil }
        return h * 60 + m
    }

    public static func clock(_ minutes: Int) -> String {
        String(format: "%02d:%02d", minutes / 60, minutes % 60)
    }

    public func includes(_ requested: SchoolHours) -> Bool {
        start <= requested.start && requested.end <= end
    }
}

public struct ScheduleCandidate: Identifiable, Sendable {
    public let school: Kindergarten
    public let hours: SchoolHours
    public var id: String { school.kindercode }

    public init?(school: Kindergarten, requested: SchoolHours) {
        guard let hours = SchoolHours(disclosed: school.operationHours), hours.includes(requested) else { return nil }
        self.school = school
        self.hours = hours
    }
}

public struct ConsultationQuestion: Identifiable, Codable, Hashable, Sendable {
    public enum Kind: String, Codable, CaseIterable, Sendable { case arrival, departure, vacation }
    public let schoolID: String
    public let schoolName: String
    public let kind: Kind
    public let minute: Int?
    public let endMinute: Int?
    public let text: String
    public var isDone: Bool
    public var id: String {
        let base = "\(schoolID)/\(kind.rawValue)/\(minute.map(String.init) ?? "-")"
        return endMinute.map { "\(base)/\($0)" } ?? base
    }

    public init(schoolID: String, schoolName: String, kind: Kind, hours: SchoolHours) {
        self.schoolID = schoolID
        self.schoolName = schoolName
        self.kind = kind
        self.isDone = false
        endMinute = kind == .vacation ? hours.end : nil
        switch kind {
        case .arrival:
            minute = hours.start
            let time = SchoolHours.clock(hours.start)
            text = hours.start <= 9 * 60 ? "\(time) 등원 시 아침 돌봄이 있나요?" : "\(time)에 등원할 수 있나요?"
        case .departure:
            minute = hours.end
            text = "\(SchoolHours.clock(hours.end)) 하원은 별도 신청이 필요한가요?"
        case .vacation:
            minute = hours.start
            text = "방학에도 \(SchoolHours.clock(hours.start)) 등원과 \(SchoolHours.clock(hours.end)) 하원이 가능한가요?"
        }
    }
}
