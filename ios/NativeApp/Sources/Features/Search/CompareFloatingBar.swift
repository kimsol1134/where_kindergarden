import Models
import Services
import SwiftUI

/// One row on the result sheet. No extra copy of the user's saved state.
struct CompareFloatingBar: View {
    let viewModel: SearchViewModel
    @Environment(ConsultationStore.self) private var consultations
    @AppStorage("native.showResume") private var showResume = true

    var body: some View {
        let count = viewModel.compareSelectionIDs.count
        let favorites = viewModel.favorites.count
        let pending = consultations.pendingCount
        if showResume && (count > 0 || favorites > 0 || pending > 0) {
            HStack(spacing: 4) {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 10) {
                        if pending > 0 {
                            Button(action: viewModel.resumeQuestions) {
                                Label("미확인 \(pending)개", systemImage: "checklist")
                            }
                            .accessibilityIdentifier("search.resumeQuestions")
                        }
                        if count > 0 {
                            Button(action: viewModel.navigateToCompare) {
                                Label(count == 1 ? "1곳 담김 · 후보 찾기" : "\(count)곳 비교", systemImage: "rectangle.split.3x1")
                            }
                            .accessibilityIdentifier("search.compareBar")
                        }
                        if favorites > 0 {
                            Button(action: viewModel.resumeFavorites) {
                                Label("찜 \(favorites)곳", systemImage: "heart")
                            }
                            .accessibilityIdentifier("search.resumeFavorites")
                        }
                    }
                    .font(.subheadline.bold()).buttonStyle(.bordered).tint(jadeDeep)
                    .frame(minHeight: 44)
                }
                Button { showResume = false } label: {
                    Image(systemName: "xmark").frame(width: 44, height: 44)
                }
                .buttonStyle(.plain)
                .accessibilityLabel("이어보기 숨기기")
                .accessibilityHint("더보기에서 다시 켤 수 있어요. 저장한 목록은 유지돼요.")
            }
            .padding(.horizontal, 20).padding(.top, 6).padding(.bottom, 4)
            .accessibilityElement(children: .contain)
            .accessibilityLabel("이어보기")
        }
    }
}
