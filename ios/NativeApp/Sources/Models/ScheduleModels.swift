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

    public var label: String { "\(Self.clock(start))~\(Self.clock(end))" }

    public static func comparisonSummary(_ hours: [SchoolHours?]) -> String? {
        guard hours.count >= 2 else { return nil }
        let known = hours.compactMap { $0 }
        guard known.count == hours.count, let first = known.first else {
            return "\(hours.count - known.count)곳의 공시 운영시간을 확인할 수 없어요."
        }
        func spread(_ values: [Int]) -> Int { (values.max() ?? 0) - (values.min() ?? 0) }
        let start = spread(known.map(\.start))
        let end = spread(known.map(\.end))
        switch (start, end) {
        case (0, 0): return "모두 공시 운영시간이 같아요. \(clock(first.start))–\(clock(first.end))"
        case (0, _): return "공시 시작 시각은 같고 종료 시각은 최대 \(end)분 차이예요."
        case (_, 0): return "공시 종료 시각은 같고 시작 시각은 최대 \(start)분 차이예요."
        default: return "공시 시작 시각은 최대 \(start)분, 종료 시각은 최대 \(end)분 차이예요."
        }
    }

    public func fitDescription(for request: SchoolHours) -> String {
        guard includes(request) else { return "희망 시간대를 모두 포함하지 않아요." }
        if start == request.start && end == request.end {
            return "등원과 하원이 모두 공시 경계 시각이에요. 두 시각 모두 가능한지 확인하세요."
        }
        if start == request.start { return "등원이 공시 시작과 같아요. 이 시각에 맡길 수 있는지 확인하세요." }
        if end == request.end { return "하원이 공시 종료와 같아요. 이 시각에 데려갈 수 있는지 확인하세요." }
        return "공시 시작 \(request.start - start)분 뒤 등원, 종료 \(end - request.end)분 전 하원이에요."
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
    public enum Kind: String, Codable, CaseIterable, Sendable { case arrival, departure, vacation, care, transport, admission, meal }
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

    public init(schoolID: String, schoolName: String, kind: Kind, hours: SchoolHours? = nil) {
        self.schoolID = schoolID
        self.schoolName = schoolName
        self.kind = kind
        self.isDone = false
        endMinute = kind == .vacation ? hours?.end : nil
        switch kind {
        case .arrival:
            minute = hours?.start
            if let hours {
                let time = SchoolHours.clock(hours.start)
                text = hours.start <= 9 * 60 ? "\(time) 등원 시 아침 돌봄이 있나요?" : "\(time)에 등원할 수 있나요?"
            } else { text = "실제로 가장 일찍 등원할 수 있는 시각은 언제인가요?" }
        case .departure:
            minute = hours?.end
            text = hours.map { "\(SchoolHours.clock($0.end)) 하원은 별도 신청이 필요한가요?" }
                ?? "실제 하원 마감 시각과 늦어질 때의 절차는 어떻게 되나요?"
        case .vacation:
            minute = hours?.start
            text = hours.map {
                "방학에도 \(SchoolHours.clock($0.start)) 등원과 \(SchoolHours.clock($0.end)) 하원이 가능한가요?"
            } ?? "방학 중에도 돌봄을 운영하나요? 쉬는 기간이 있나요?"
        case .care:
            minute = nil
            text = "방과후·연장 돌봄 대상과 신청 방법, 추가 비용은 어떻게 되나요?"
        case .transport:
            minute = nil
            text = "우리 동네에 통학차량이 오나요? 등원·하원 정류장과 시각을 알려주세요."
        case .meal:
            minute = nil
            text = "급식과 간식은 어떻게 제공하나요? 식품 알레르기 대응 방법도 알려주세요."
        case .admission:
            minute = nil
            text = "우리 아이 연령에 지금 지원할 수 있나요? 대기 절차와 필요 서류가 궁금해요."
        }
    }

    public static func choices(for school: Kindergarten, requested: SchoolHours? = nil) -> [Self] {
        let disclosed = SchoolHours(disclosed: school.operationHours)
        var kinds: [Kind] = [.arrival, .departure]
        if let requested, disclosed?.end == requested.end && disclosed?.start != requested.start {
            kinds.reverse()
        }
        kinds.append(.care)
        if school.busAvailability != false { kinds.append(.transport) }
        if school.mealType == .none { kinds.append(.meal) }
        kinds += [.vacation, .admission]
        return kinds.map { Self(schoolID: school.kindercode, schoolName: school.name, kind: $0, hours: requested) }
    }
}
