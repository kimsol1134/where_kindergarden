import Foundation

public enum SearchSuggestionKind: String, Hashable, Sendable {
    case recent
    case kindergarten
    case address
    case place
}

public struct SearchSuggestion: Identifiable, Hashable, Sendable {
    public let id: String
    public let kind: SearchSuggestionKind
    public let title: String
    public let subtitle: String?
    public let coordinates: Coordinates
    public let kindercode: String?
    public let distanceKM: Double?
    public let outsideRadius: Bool

    public init(
        id: String,
        kind: SearchSuggestionKind,
        title: String,
        subtitle: String?,
        coordinates: Coordinates,
        kindercode: String? = nil,
        distanceKM: Double? = nil,
        outsideRadius: Bool = false
    ) {
        self.id = id
        self.kind = kind
        self.title = title
        self.subtitle = subtitle
        self.coordinates = coordinates
        self.kindercode = kindercode
        self.distanceKM = distanceKM
        self.outsideRadius = outsideRadius
    }
}
