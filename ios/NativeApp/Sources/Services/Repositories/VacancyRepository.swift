import Foundation
import Observation
import Models
import Domain

@Observable
@MainActor
public final class VacancyRepository: VacancyProviding, @unchecked Sendable {
    public private(set) var vacancyData: VacancyDataset?
    public private(set) var isLoading = false
    public private(set) var error: String?

    private let now: @Sendable () -> Date
    private var observationDate: Date?
    public var isExpired: Bool {
        guard let data = vacancyData, data.availability == nil, !data.items.isEmpty else { return false }
        guard let observationDate else { return true }
        let age = now().timeIntervalSince(observationDate)
        return age < -300 || age > 72 * 3_600
    }

    private let decoder: JSONDecoder
    private let remoteLoader: (@Sendable () async throws -> Data)?
    private let localLoader: @Sendable () throws -> Data

    public init(
        decoder: JSONDecoder = JSONDecoder(),
        remoteLoader: (@Sendable () async throws -> Data)? = nil,
        now: @escaping @Sendable () -> Date = { Date() },
        localLoader: @escaping @Sendable () throws -> Data
    ) {
        self.now = now
        self.decoder = decoder
        self.remoteLoader = remoteLoader
        self.localLoader = localLoader
    }

    public func vacancy(for kindercode: String) -> VacancySummary? {
        guard !isExpired, vacancyData?.availability?.isOutsidePublicationPeriod != true else { return nil }
        return vacancyData?.items[kindercode]
    }

    public func vacancyCount(for kindercode: String) -> Int {
        vacancy(for: kindercode)?.vacancyCount ?? 0
    }

    public func load() async {
        guard !isLoading else { return }
        isLoading = true
        error = nil
        defer { isLoading = false }

        if let remoteLoader, let data = try? await remoteLoader(), let remote = try? await validated(data) {
            if remote.availability != nil || observationDate == nil ||
                (PublicDataManifest.timestamp(remote.version) ?? .distantPast) >= (observationDate ?? .distantPast) {
                replace(with: remote)
                return
            }
        }
        guard vacancyData == nil else { return }
        do {
            let data = try await Task.detached { [localLoader] in try localLoader() }.value
            replace(with: try await validated(data))
        } catch {
            self.error = "공식 결원 자료를 확인할 수 없어요. 원에 문의해 주세요."
        }
    }

    private func validated(_ data: Data) async throws -> VacancyDataset {
        try await Task.detached { [decoder] in
            let dataset = try decoder.decode(VacancyDataset.self, from: data)
            guard dataset == .empty || dataset.isConsistent else { throw ValidationError.inconsistent }
            return dataset
        }.value
    }

    private func replace(with data: VacancyDataset) {
        observationDate = PublicDataManifest.timestamp(data.version)
        vacancyData = data
    }

    private enum ValidationError: Error { case inconsistent }
}

public extension VacancyRepository {
    @MainActor
    static let empty = VacancyRepository(
        localLoader: {
            try JSONEncoder().encode(VacancyDataset.empty)
        }
    )
}
