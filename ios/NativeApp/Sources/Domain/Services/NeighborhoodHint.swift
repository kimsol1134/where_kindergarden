import Foundation
import Models

/// An approximate label taken from public schools, never a reverse geocode of a person's address.
/// Do not persist this result or use it as the official administrative district.
public enum NeighborhoodHint {
    public static func nearby(_ location: Coordinates, schools: [KindergartenRaw]) -> String? {
        let distances = DistanceCalculator()
        var nearest: (school: KindergartenRaw, km: Double)?
        var second: (school: KindergartenRaw, km: Double)?
        for row in schools {
            guard abs(row.lat - location.lat) <= 0.02, abs(row.lng - location.lng) <= 0.03 else { continue }
            let distance = distances.kilometers(from: location, to: Coordinates(lat: row.lat, lng: row.lng))
            guard distance <= 2 else { continue }
            if distance < (nearest?.km ?? .infinity) {
                second = nearest
                nearest = (row, distance)
            } else if distance < (second?.km ?? .infinity) {
                second = (row, distance)
            }
        }
        guard let first = nearest?.school, let other = second?.school,
              first.kindercode != other.kindercode, first.sigunguCode.count == 5,
              first.sigunguCode == other.sigunguCode,
              let label = district(first.address), label == district(other.address)
        else { return nil }
        return label + " 인근"
    }

    static func district(_ address: String) -> String? {
        let tokens = address.split(whereSeparator: \.isWhitespace).prefix(3).map(String.init)
        guard let province = tokens.first else { return nil }
        if province == "세종특별자치시" || province == "세종" { return "세종" }
        guard tokens.count >= 2,
              let suffix = tokens[1].last, "시군구".contains(suffix), tokens[1].allSatisfy(\.isLetter)
        else { return nil }
        let region = province == "전남광주통합특별시" ? "전남광주" : SchoolSearchKey.region(province)
        guard region.count <= 4, region.allSatisfy(\.isLetter) else { return nil }
        if tokens.count > 2, suffix == "시", tokens[2].hasSuffix("구"), tokens[2].allSatisfy(\.isLetter) {
            return tokens[1] + " " + tokens[2]
        }
        return region + " " + tokens[1]
    }
}
