import Foundation

public struct VacancyDetailRow: Codable, Hashable, Sendable, Identifiable {
    public let rowNo: Int
    public let age: String
    public let course: String
    public let vacancyCount: Int

    public var id: String {
        "\(rowNo)-\(age)-\(course)"
    }

    public init(rowNo: Int, age: String, course: String, vacancyCount: Int) {
        self.rowNo = rowNo
        self.age = age
        self.course = course
        self.vacancyCount = vacancyCount
    }
}

public struct VacancySummary: Codable, Hashable, Sendable, Identifiable {
    public let kindercode: String
    public let aidYear: String
    public let vacancyCount: Int
    public let updatedAt: String?
    public let preschCd: String?
    public let upperEduOfficeCd: String?
    public let eduOfficeCd: String?
    public let foundType: String?
    public let name: String
    public let address: String
    public let phone: String?
    public let detail: [VacancyDetailRow]

    public var id: String { kindercode }

    public init(
        kindercode: String,
        aidYear: String,
        vacancyCount: Int,
        updatedAt: String?,
        preschCd: String?,
        upperEduOfficeCd: String?,
        eduOfficeCd: String?,
        foundType: String?,
        name: String,
        address: String,
        phone: String?,
        detail: [VacancyDetailRow]
    ) {
        self.kindercode = kindercode
        self.aidYear = aidYear
        self.vacancyCount = vacancyCount
        self.updatedAt = updatedAt
        self.preschCd = preschCd
        self.upperEduOfficeCd = upperEduOfficeCd
        self.eduOfficeCd = eduOfficeCd
        self.foundType = foundType
        self.name = name
        self.address = address
        self.phone = phone
        self.detail = detail
    }
}

public struct VacancyAvailability: Codable, Hashable, Sendable {
    public let status: String
    public let nextOpensOn: String?

    public var isOutsidePublicationPeriod: Bool { status == "outside_publication_period" }

    public func statusLabel(at now: Date = Date()) -> String {
        if let nextOpensOn, PublicDataManifest.koreanDate(now) >= nextOpensOn {
            return "공개 재개 확인 중"
        }
        return "공개 기간 종료"
    }

    public func announcement(at now: Date = Date()) -> String {
        guard let nextOpensOn else { return "다음 공개일은 아직 확인되지 않았어요." }
        return PublicDataManifest.koreanDate(now) < nextOpensOn
            ? "다음 공개 예정일 \(nextOpensOn)" : "공개 예정일이 지났어요. 재개 여부를 확인 중입니다."
    }
}

public struct VacancyDataset: Codable, Hashable, Sendable {
    public let version: String
    public let source: String
    public let aidYear: String
    public struct Quality: Codable, Hashable, Sendable {
        public struct Failure: Codable, Hashable, Sendable { let stage: String }
        public let status: String
        public let startedAt: String
        public let completedAt: String
        public let regionsRequested: Int
        public let regionsSucceeded: Int
        public let regionsFailed: Int
        public let listCompleteness: Double
        public let detailRequested: Int
        public let detailSucceeded: Int
        public let detailFailed: Int
        public let detailCoverage: Double
        public let failures: [Failure]
    }

    public struct PublicationPeriod: Codable, Hashable, Sendable {
        public let opensOn: String
        public let closesOn: String
        public let source: String
    }

    public let publicationPeriod: PublicationPeriod?

    public let quality: Quality?
    public let availability: VacancyAvailability?
    public let totalCount: Int
    public let positiveCount: Int
    public let items: [String: VacancySummary]

    public init(
        version: String,
        source: String,
        aidYear: String,
        totalCount: Int,
        positiveCount: Int,
        items: [String: VacancySummary],
        availability: VacancyAvailability? = nil
    ) {
        self.version = version
        self.source = source
        self.aidYear = aidYear
        self.availability = availability
        self.quality = nil
        self.publicationPeriod = nil
        self.totalCount = totalCount
        self.positiveCount = positiveCount
        self.items = items
    }
}

public extension VacancyDataset {
    // The release test compares this with the official district table. A
    // change in the registry requires reviewing support for the new scope.
    static let expectedRegions = 261

    var isConsistent: Bool {
        if let availability {
            return availability.isOutsidePublicationPeriod && totalCount == 0 && positiveCount == 0 &&
                items.isEmpty && quality == nil && publicationPeriod == nil
        }
        guard let q = quality, q.status == "complete", q.completedAt == version, q.failures.isEmpty,
              q.regionsRequested == Self.expectedRegions, q.regionsSucceeded == q.regionsRequested,
              q.regionsFailed == 0, q.listCompleteness == 1, q.detailRequested == positiveCount,
              q.detailSucceeded == q.detailRequested, q.detailFailed == 0, q.detailCoverage == 1,
              let start = PublicDataManifest.timestamp(q.startedAt),
              let observed = PublicDataManifest.timestamp(version), start <= observed,
              let period = publicationPeriod,
              period.source == "https://www.go-firstschool.go.kr/PAMS_SS/selectHm10mGridList.do",
              let opens = PublicDataManifest.timestamp(period.opensOn), let closes = PublicDataManifest.timestamp(period.closesOn),
              PublicDataManifest.koreanDate(opens) == period.opensOn,
              PublicDataManifest.koreanDate(closes) == period.closesOn, opens < closes,
              period.opensOn.hasPrefix(aidYear + "-"), period.closesOn.hasPrefix(aidYear + "-") else { return false }
        let day = PublicDataManifest.koreanDate(observed)
        guard PublicDataManifest.koreanDate(start) == day, period.opensOn <= day, day <= period.closesOn,
              items.count == totalCount, totalCount > 0,
              items.values.filter({ $0.vacancyCount > 0 }).count == positiveCount else { return false }
        // Most rows share the same updatedAt. Parse a distinct date once.
        for value in Set(items.values.compactMap(\.updatedAt)) {
            guard let updated = PublicDataManifest.timestamp(value), updated <= observed,
                  value.count != 10 || PublicDataManifest.koreanDate(updated) == value else { return false }
        }
        return items.allSatisfy { key, row in
            row.kindercode == key && row.aidYear == aidYear &&
                !row.name.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty &&
                !row.address.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty &&
                (0...100_000).contains(row.vacancyCount) &&
                row.detail.allSatisfy { (0...100_000).contains($0.vacancyCount) } &&
                row.detail.reduce(0) { $0 + $1.vacancyCount } == row.vacancyCount
        }
    }

    /// Only while the app is visible. On foreground, a missed deadline is due immediately.
    static func nextCheck(for data: VacancyDataset?, checkedAt: Date, failed: Bool) -> Date {
        var next = checkedAt.addingTimeInterval(failed ? 900 : 6 * 3_600)
        func include(_ date: Date) {
            if date > checkedAt { next = min(next, date) }
        }
        if let opens = PublicDataManifest.timestamp(data?.availability?.nextOpensOn) { include(opens) }
        if let period = data?.publicationPeriod, let closes = PublicDataManifest.timestamp(period.closesOn) {
            include(closes.addingTimeInterval(86_400))
            if let version = PublicDataManifest.timestamp(data?.version) {
                include(version.addingTimeInterval(72 * 3_600 + 0.001))
            }
        }
        return next
    }

    static let empty = VacancyDataset(
        version: "",
        source: "",
        aidYear: "",
        totalCount: 0,
        positiveCount: 0,
        items: [:]
    )
}
