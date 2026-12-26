import SwiftUI

public struct OnboardingOverlay: View {
    let onCurrentLocation: () -> Void
    let onChooseArea: () -> Void
    let onSkip: () -> Void

    public init(onCurrentLocation: @escaping () -> Void, onChooseArea: @escaping () -> Void, onSkip: @escaping () -> Void) {
        self.onCurrentLocation = onCurrentLocation
        self.onChooseArea = onChooseArea
        self.onSkip = onSkip
    }

    public var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                HStack {
                    BrandGlyphView(size: 32, cornerRadius: 9).accessibilityHidden(true)
                    Text("우리동네 유치원").font(.subheadline.bold())
                    Spacer()
                    Button("건너뛰기", action: onSkip).frame(minHeight: 44)
                        .accessibilityIdentifier("onboarding.skip")
                }
                Image("WelcomeNeighborhood", bundle: .main)
                    .resizable().scaledToFit()
                    .clipShape(RoundedRectangle(cornerRadius: CornerRadius.large))
                    .accessibilityHidden(true)
                Text("어느 동네에서\n찾아볼까요?")
                    .font(.largeTitle.bold()).accessibilityAddTraits(.isHeader)
                Text("집이나 직장 근처의 유치원을 찾고, 우리 가족의 등·하원 시간에 맞춰 비교해 보세요.")
                    .font(.body).foregroundStyle(slateBlue)
            }.frame(maxWidth: 560).padding(22).frame(maxWidth: .infinity)
        }
        .foregroundStyle(inkBlack)
        .safeAreaInset(edge: .bottom) {
            VStack(spacing: 8) {
                Button(action: onCurrentLocation) {
                    Label("현재 위치로 찾기", systemImage: "location.fill")
                        .frame(maxWidth: .infinity, minHeight: 50)
                        .foregroundStyle(.white).background(jadeDeep, in: RoundedRectangle(cornerRadius: 16))
                }
                Button("동네 직접 선택", action: onChooseArea)
                    .frame(maxWidth: .infinity, minHeight: 46)
            }
            .font(.headline).buttonStyle(.plain).foregroundStyle(jadeDeep)
            .frame(maxWidth: 560).padding(.horizontal, 22).padding(.bottom, 6)
        }
        .background { NativeScreenBackground() }
    }
}
