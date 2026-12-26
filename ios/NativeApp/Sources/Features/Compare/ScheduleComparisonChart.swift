import Models
import SwiftUI

struct ScheduleComparisonChart: View {
    @Environment(\.dynamicTypeSize) private var typeSize
    private var row: AnyLayout {
        typeSize.isAccessibilitySize
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: 6))
            : AnyLayout(HStackLayout(alignment: .firstTextBaseline))
    }
    let candidates: [ScheduleCandidate]
    let requested: SchoolHours
    let canReplace: Bool
    let onReplace: (String) -> Void

    private var firstMinute: Int { ((candidates.map(\.hours.start).min() ?? requested.start) / 60) * 60 }
    private var lastMinute: Int { (((candidates.map(\.hours.end).max() ?? requested.end) + 59) / 60) * 60 }

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            ForEach(candidates) { candidate in
                if candidate.id != candidates.first?.id { Divider() }
                VStack(alignment: .leading, spacing: 8) {
                    row {
                        Text(candidate.school.name).font(.title3.bold()).foregroundStyle(inkBlack)
                            .accessibilityAddTraits(.isHeader)
                        if !typeSize.isAccessibilitySize { Spacer() }
                        Text("\(candidate.school.distance, specifier: "%.1f")km")
                            .font(.caption).foregroundStyle(slateSoft)
                    }
                    row {
                        Text("공시 운영시간 \(SchoolHours.clock(candidate.hours.start)) – \(SchoolHours.clock(candidate.hours.end))")
                            .font(.subheadline.weight(.medium)).monospacedDigit()
                            .accessibilityLabel("\(candidate.school.name) 공시 시작 \(SchoolHours.clock(candidate.hours.start)), 종료 \(SchoolHours.clock(candidate.hours.end)). 희망 등원 \(SchoolHours.clock(requested.start)), 하원 \(SchoolHours.clock(requested.end))")
                        if !typeSize.isAccessibilitySize { Spacer() }
                        if canReplace {
                            Button("원 교체") { onReplace(candidate.id) }
                                .font(.caption.weight(.semibold)).frame(minHeight: 44)
                                .accessibilityLabel("\(candidate.school.name) 대신 비교할 원 선택")
                        }
                    }
                    Text(candidate.hours.fitDescription(for: requested))
                        .font(.footnote).foregroundStyle(slateBlue)
                        .fixedSize(horizontal: false, vertical: true)
                    GeometryReader { geo in
                        let unit = geo.size.width / CGFloat(lastMinute - firstMinute)
                        ZStack(alignment: .leading) {
                            Capsule().fill(lineSoft).frame(height: 2)
                            RoundedRectangle(cornerRadius: 3).fill(jadeGreen.opacity(0.22))
                                .frame(width: CGFloat(requested.end - requested.start) * unit, height: 22)
                                .offset(x: CGFloat(requested.start - firstMinute) * unit)
                            Capsule().fill(jadeDeep)
                                .frame(width: CGFloat(candidate.hours.end - candidate.hours.start) * unit, height: 5)
                                .offset(x: CGFloat(candidate.hours.start - firstMinute) * unit)
                        }.frame(height: 24)
                    }.frame(height: 24).accessibilityHidden(true)
                }
            }
            HStack {
                Text(SchoolHours.clock(firstMinute))
                Spacer()
                HStack(spacing: 5) {
                    RoundedRectangle(cornerRadius: 2).fill(jadeGreen.opacity(0.22))
                        .frame(width: 14, height: 10)
                    Text("희망 시간대")
                }
                Spacer()
                Text(SchoolHours.clock(lastMinute))
            }
            .font(.caption).foregroundStyle(slateSoft).monospacedDigit()
            .accessibilityHidden(true)
        }.padding(18).solidPanel(cornerRadius: 20)
    }
}
