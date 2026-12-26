import Models

@MainActor
public protocol VacancyProviding: AnyObject, Sendable {
    var vacancyData: VacancyDataset? { get }
    var isExpired: Bool { get }
    var isLoading: Bool { get }
    var error: String? { get }
    func load() async
    func vacancy(for kindercode: String) -> VacancySummary?
    func vacancyCount(for kindercode: String) -> Int
}

public extension VacancyProviding {
    var isExpired: Bool { false }
}
