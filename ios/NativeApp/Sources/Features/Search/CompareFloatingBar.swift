import Models
import SwiftUI

struct CompareFloatingBar: View {
    let count: Int
    let onNavigateToCompare: () -> Void

    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    private var isCtaEnabled: Bool { count >= 2 }
    var body: some View {
        Group {
            if isCtaEnabled {
                Button(action: onNavigateToCompare) {
                    Label("담은 \(count)곳 비교하기", systemImage: "rectangle.split.3x1")
                        .font(.subheadline.bold()).frame(maxWidth: .infinity, minHeight: 44)
                        .foregroundStyle(.white)
                        .background(jadeDeep, in: RoundedRectangle(cornerRadius: 14))
                }
                .buttonStyle(.plain).accessibilityIdentifier("search.compareBar")
            } else {
                Label("1곳 담김 · 한 곳 더 담으면 비교할 수 있어요", systemImage: "checkmark.circle")
                    .font(.footnote).foregroundStyle(jadeDeep)
                    .frame(maxWidth: .infinity, alignment: .leading)
            }
        }
        .transition(reduceMotion ? .opacity : .move(edge: .bottom).combined(with: .opacity))
    }
}
