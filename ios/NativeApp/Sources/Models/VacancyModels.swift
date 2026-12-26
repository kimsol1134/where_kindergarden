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
        public let status: String
        public let completedAt: String
        public let regionsFailed: Int
        public let detailFailed: Int
    }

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
        self.totalCount = totalCount
        self.positiveCount = positiveCount
        self.items = items
    }
}

public extension VacancyDataset {
    var isConsistent: Bool {
        if let availability {
            return availability.isOutsidePublicationPeriod && totalCount == 0 && positiveCount == 0 && items.isEmpty
        }
        if let quality, quality.status != "complete" || quality.completedAt != version ||
            quality.regionsFailed != 0 || quality.detailFailed != 0 { return false }
        guard items.count == totalCount, totalCount > 0,
              items.values.filter({ $0.vacancyCount > 0 }).count == positiveCount else { return false }
        return items.allSatisfy { key, row in
            row.kindercode == key && row.aidYear == aidYear && (0...100_000).contains(row.vacancyCount)
                && row.detail.allSatisfy { (0...100_000).contains($0.vacancyCount) }
                && (row.detail.isEmpty || row.detail.reduce(0) { $0 + $1.vacancyCount } == row.vacancyCount)
        }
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
