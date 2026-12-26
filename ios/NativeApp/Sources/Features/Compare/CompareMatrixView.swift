import Models
import SwiftUI

struct CompareMatrixView: View {
    let items: [Kindergarten]
    let distanceLabels: [String]
    let distanceOrigin: String?
    let reviewLabels: [String]
    let vacancyLabels: [String]

    @State private var differencesOnly = false
    @State private var expanded = false
    @Environment(\.dynamicTypeSize) private var typeSize

    private struct Row: Identifiable {
        let title: String
        let values: [String]
        let pinned: Bool
        var differs: Bool { Set(values).count > 1 }
        var id: String { title }
        init(_ title: String, _ values: [String], pinned: Bool = false) {
            self.pinned = pinned
            self.title = title
            self.values = values
        }
    }

    private var hours: [SchoolHours?] {
        items.map { SchoolHours(disclosed: $0.operationHours) }
    }

    private var rows: [Row] {
        var list = [
            Row("공시 운영시간", hours.map { $0?.label ?? "확인 필요" }, pinned: true),
            Row("직선거리", distanceLabels, pinned: true),
            Row("기관 유형", items.map { $0.type.label }),
            Row("통학차량", items.map(\.busLabel), pinned: true),
            Row("방과후", items.map { $0.hasAfterSchool ? "운영" : "운영 표기 없음" }),
            Row("공식 결원", vacancyLabels, pinned: true),
            Row("후기 원문", reviewLabels)
        ]
        if expanded {
            list += [
                Row("현원 / 비교 기준 정원", items.map { "\($0.currentCount) / \($0.capacity)명" }),
                Row("교사 대 원아", items.map { $0.teacherCount > 0 ? String(format: "1:%.1f", Double($0.currentCount) / Double($0.teacherCount)) : "확인 필요" }),
                Row("직위별 교사 수 합계", items.map(\.teacherCountLabel)),
                Row("이 원에서 4년 이상 근무한 교사", items.map(\.tenureCountLabel)),
                Row("정원 1인당 교실 면적", items.map { $0.areaPerChild > 0 ? String(format: "%.1f㎡", $0.areaPerChild) : "확인 필요" }),
                Row("급식", items.map {
                    switch $0.mealType { case .direct: "직영"; case .outsourced: "위탁"; case .none: "확인 필요" }
                }),
                Row("실내체육장", items.map(\.gymLabel)),
                Row("실외놀이터 면적", items.map(\.outdoorAreaLabel)),
                Row("CCTV", items.map(\.cameraCountLabel)),
                Row("설립 연도", items.map { $0.establishDate.count >= 4 ? String($0.establishDate.prefix(4)) + "년" : "확인 필요" }),
                Row("전화", items.map { $0.phone ?? "확인 필요" })
            ]
        }
        return differencesOnly ? list.filter { $0.pinned || $0.differs } : list
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            Toggle("차이점만 보기", isOn: $differencesOnly).font(.subheadline.bold())
                .accessibilityIdentifier("compare.differences")
            if differencesOnly {
                Label("시간·거리·차량·결원은 같은 값도 표시해요.", systemImage: "pin")
                    .font(.footnote).foregroundStyle(slateBlue)
            }
            if let summary = SchoolHours.comparisonSummary(hours) {
                Text(summary).font(.subheadline.bold()).accessibilityIdentifier("compare.hours")
            }
            Text("공시 시간과 실제 돌봄 자격, 차량 시간은 다를 수 있어요. 현재 모집 여부는 원에 확인하세요.")
                .font(.footnote).foregroundStyle(slateBlue)
            if let distanceOrigin {
                Text("직선거리는 \(distanceOrigin) 기준이에요.").font(.footnote).foregroundStyle(slateBlue)
            }
            VStack(alignment: .leading, spacing: 0) {
                if rows.isEmpty {
                    Text("표시한 항목은 모두 같아요.").font(.subheadline).padding()
                }
                ForEach(rows) { row in
                    VStack(alignment: .leading, spacing: 8) {
                        HStack(spacing: 6) {
                            if differencesOnly && row.pinned {
                                Image(systemName: "pin.fill").accessibilityLabel("고정")
                            }
                            Text(row.title)
                            if row.differs { Text("· 차이 있음") }
                        }.font(.caption.bold()).foregroundStyle(slateBlue)
                        let layout = typeSize.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading)) : AnyLayout(HStackLayout(spacing: 8))
                        layout {
                            ForEach(items.indices, id: \.self) { index in
                                VStack(alignment: .leading, spacing: 3) {
                                    if typeSize.isAccessibilitySize {
                                        Text("\(index + 1). \(items[index].name)").font(.caption).foregroundStyle(slateBlue)
                                    }
                                    value(for: row, index: index)
                                }
                                .frame(maxWidth: .infinity, alignment: .leading)
                                .accessibilityElement(children: .combine)
                                .accessibilityLabel("\(index + 1)번 \(items[index].name), \(row.title), \(row.values[index])")
                            }
                        }
                    }.padding(.vertical, 12)
                    Divider()
                }
            }.padding(.horizontal, 12).solidPanel(cornerRadius: 16)
            if expanded {
                Text(Kindergarten.capacityRule).font(.footnote).foregroundStyle(slateBlue)
            }
            Button(expanded ? "상세 항목 접기" : "교사·시설 등 상세 항목 보기") { expanded.toggle() }
                .font(.subheadline.bold()).frame(maxWidth: .infinity, minHeight: 44)
        }
        .accessibilityElement(children: .contain)
        .accessibilityLabel("비교표. \(items.count)곳 비교")
    }

    @ViewBuilder private func value(for row: Row, index: Int) -> some View {
        if row.title == "전화", let phone = items[index].phone, !phone.filter(\.isNumber).isEmpty,
           let url = URL(string: "tel:\(phone.filter(\.isNumber))") {
            Link(phone, destination: url).font(.footnote)
        } else {
            Text(row.values[index]).font(.subheadline.weight(.medium)).foregroundStyle(inkBlack)
        }
    }
}
