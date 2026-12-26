import SwiftUI

extension View {
    @MainActor
    func comparisonControls(_ actions: ComparisonActions, active: Bool = true) -> some View {
        confirmationDialog(
            "세 곳을 모두 담았어요. 어느 원과 교체할까요?",
            isPresented: Binding(get: { active && actions.request != nil },
                                 set: { if !$0 && active { actions.request = nil } }),
            titleVisibility: .visible, presenting: actions.request
        ) { proposal in
            ForEach(proposal.slots) { slot in
                Button("\(slot.title) 빼고 담기") { actions.replace(slot, in: proposal) }
            }
            Button("취소", role: .cancel) {}
        } message: { proposal in
            Text("새로 담을 원은 \(proposal.candidate.name)입니다.")
        }
        .safeAreaInset(edge: .bottom, spacing: 0) {
            if active && actions.canUndo {
                HStack {
                    Text("비교할 원을 교체했어요.").font(.subheadline)
                    Spacer()
                    Button("실행 취소", action: actions.undo)
                        .font(.subheadline.bold()).frame(minHeight: 44)
                        .accessibilityIdentifier("compare.undoReplacement")
                    Button(action: actions.discardUndo) {
                        Image(systemName: "xmark").frame(width: 44, height: 44)
                    }.accessibilityLabel("교체 안내 닫기")
                }
                .padding(.horizontal, 16).background(.regularMaterial)
            }
        }
    }
}
