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
    private var publicationWindow: Range<Date>?
    public var isExpired: Bool {
        // Re-evaluate mounted comparison/detail/list views as a refresh starts,
        // even when a network error will leave the underlying snapshot unchanged.
        _ = isLoading
        guard let data = vacancyData, data.availability == nil, !data.items.isEmpty else { return false }
        let instant = now()
        guard let observationDate, publicationWindow?.contains(instant) == true else { return true }
        let age = instant.timeIntervalSince(observationDate)
        return age < -300 || age > 72 * 3_600
    }

    private let cacheURL: URL?
    private let decoder: JSONDecoder
    private let remoteLoader: (@Sendable () async throws -> Data)?
    private let localLoader: @Sendable () throws -> Data

    public init(
        decoder: JSONDecoder = JSONDecoder(),
        cacheURL: URL? = nil,
        remoteLoader: (@Sendable () async throws -> Data)? = nil,
        now: @escaping @Sendable () -> Date = { Date() },
        localLoader: @escaping @Sendable () throws -> Data
    ) {
        self.cacheURL = cacheURL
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

        if vacancyData == nil {
            let instant = now()
            let local = await Task.detached(priority: .utility) { [cacheURL, localLoader, decoder] in
                let bundled = try? Self.validated(localLoader(), using: decoder, now: instant)
                guard let cacheURL, let cached = try? Self.validated(Data(contentsOf: cacheURL), using: decoder, now: instant),
                      Self.canReplace(bundled, with: cached) else { return bundled }
                return cached
            }.value
            if let local { replace(with: local) }
        }

        if let remoteLoader {
            do {
                let data = try await remoteLoader()
                let instant = now()
                let previous = vacancyData
                let next = try await Task.detached(priority: .utility) { [cacheURL, decoder] in
                    let candidate = try Self.validated(data, using: decoder, now: instant)
                    guard Self.canReplace(previous, with: candidate) else { throw ValidationError.inconsistent }
                    if let cacheURL { try? data.write(to: cacheURL, options: .atomic) }
                    return candidate
                }.value
                replace(with: next)
            } catch {
                if vacancyData != nil { self.error = "결원을 갱신하지 못해 이전 자료를 표시해요. 원에 확인해 주세요." }
            }
        }
        if vacancyData == nil { error = "공식 결원 자료를 확인할 수 없어요. 원에 문의해 주세요." }
    }

    nonisolated private static func canReplace(_ previous: VacancyDataset?, with next: VacancyDataset) -> Bool {
        guard let date = PublicDataManifest.timestamp(next.version) else { return false }
        guard let previousDate = PublicDataManifest.timestamp(previous?.version) else { return true }
        // A cached positive count must never supersede an equally dated closure.
        if previous?.availability != nil && next.availability == nil && date == previousDate { return false }
        return date >= previousDate
    }

    nonisolated private static func validated(_ data: Data, using decoder: JSONDecoder, now: Date) throws -> VacancyDataset {
        let dataset = try decoder.decode(VacancyDataset.self, from: data)
        if dataset == .empty { return dataset }
        guard dataset.isConsistent, let date = PublicDataManifest.timestamp(dataset.version),
              date.timeIntervalSince(now) <= 300 else { throw ValidationError.inconsistent }
        return dataset
    }

    private func replace(with data: VacancyDataset) {
        observationDate = PublicDataManifest.timestamp(data.version)
        if let period = data.publicationPeriod, let start = PublicDataManifest.timestamp(period.opensOn),
           let last = PublicDataManifest.timestamp(period.closesOn), start < last {
            // The portal publishes through the inclusive last Korean calendar day.
            publicationWindow = start..<last.addingTimeInterval(86_400)
        } else {
            publicationWindow = nil
        }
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
