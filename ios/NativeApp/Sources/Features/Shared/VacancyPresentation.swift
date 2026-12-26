import Domain
import Foundation
import Models
import Services

@MainActor
extension VacancyProviding {
    func publicationLabel(for id: String, at now: Date = Date()) -> String {
        if let availability = vacancyData?.availability, availability.isOutsidePublicationPeriod {
            return availability.statusLabel(at: now)
        }
        if isExpired { return "갱신 필요" }
        if let record = vacancy(for: id) { return "\(record.vacancyCount)명" }
        if isLoading { return "확인 중" }
        return error == nil ? "정보 없음" : "확인 필요"
    }

    func observationProperties(for id: String) -> AnalyticsProperties {
        var fields: AnalyticsProperties = ["data_version": .string(vacancyData?.version ?? "unknown")]
        if isLoading { fields["load_state"] = .string("loading") }
        else if error != nil { fields["load_state"] = .string("error") }
        else if isExpired { fields["load_state"] = .string("expired") }
        else if vacancyData?.availability?.isOutsidePublicationPeriod == true {
            fields["load_state"] = .string("outside_publication_period")
        } else if let record = vacancy(for: id) {
            fields["load_state"] = .string("loaded")
            fields["vacancy_count"] = .int(record.vacancyCount)
            fields["has_vacancy"] = .bool(record.vacancyCount > 0)
        } else {
            fields["load_state"] = .string("unavailable")
        }
        return fields
    }
}
