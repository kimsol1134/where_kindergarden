import SwiftUI
#if canImport(UIKit)
import UIKit

// MARK: - Public SwiftUI API

struct NativeBottomSheet<Content: View>: UIViewControllerRepresentable {
    let detents: [SearchResultsSheetDetentKind: CGFloat]
    @Binding var selectedDetent: SearchResultsSheetDetentKind
    var currentHeight: Binding<CGFloat>?
    let cornerRadius: CGFloat
    @ViewBuilder let content: () -> Content

    func makeCoordinator() -> Coordinator {
        Coordinator(selectedDetent: $selectedDetent, currentHeight: currentHeight)
    }

    func makeUIViewController(context: Context) -> NativeBottomSheetController<Content> {
        let controller = NativeBottomSheetController<Content>(
            cornerRadius: cornerRadius,
            coordinator: context.coordinator
        )
        let hosting = UIHostingController(rootView: content())
        controller.setContent(hosting)
        controller.updateDetents(detents, animated: false)
        controller.snapToDetent(selectedDetent, animated: false)
        return controller
    }

    func updateUIViewController(_ controller: NativeBottomSheetController<Content>, context: Context) {
        controller.coordinator = context.coordinator
        controller.updateDetents(detents, animated: true)

        if controller.currentDetent != selectedDetent && !controller.isDragging {
            controller.snapToDetent(selectedDetent, animated: true)
        }

        controller.updateContent(content())
    }

    final class Coordinator {
        var selectedDetent: Binding<SearchResultsSheetDetentKind>
        var currentHeight: Binding<CGFloat>?

        init(selectedDetent: Binding<SearchResultsSheetDetentKind>, currentHeight: Binding<CGFloat>?) {
            self.selectedDetent = selectedDetent
            self.currentHeight = currentHeight
        }
    }
}

private final class ResultsGrabber: UIView {
    var adjust: ((Bool) -> Void)?

    // VoiceOver uses screen coordinates. Resolve them as the sheet moves.
    override var accessibilityFrame: CGRect {
        get {
            guard let container = superview else { return super.accessibilityFrame }
            let handle = CGRect(x: 0, y: 0, width: container.bounds.width, height: 24)
            return UIAccessibility.convertToScreenCoordinates(handle, in: container)
        }
        set { super.accessibilityFrame = newValue }
    }

    override func accessibilityIncrement() { adjust?(true) }
    override func accessibilityDecrement() { adjust?(false) }
}

private final class PassthroughContainerView: UIView {
    override func point(inside point: CGPoint, with event: UIEvent?) -> Bool {
        subviews.contains { subview in
            !subview.isHidden
                && subview.alpha > 0.01
                && subview.isUserInteractionEnabled
                && subview.frame.contains(point)
        }
    }
}

final class NativeBottomSheetController<Content: View>: UIViewController, UIGestureRecognizerDelegate {

    // MARK: Properties

    fileprivate var coordinator: NativeBottomSheet<Content>.Coordinator?
    fileprivate private(set) var currentDetent: SearchResultsSheetDetentKind = .peek
    fileprivate private(set) var isDragging = false

    private let sheetCornerRadius: CGFloat
    private var detentHeights: [SearchResultsSheetDetentKind: CGFloat] = [:]

    private let shadowHost = UIView()
    private let containerView = UIView()
    private let grabberView = ResultsGrabber()
    private var hostingController: UIHostingController<Content>?
    private var heightConstraint: NSLayoutConstraint!

    private var panGesture: UIPanGestureRecognizer!
    private weak var trackedScrollView: UIScrollView?
    private var runningAnimator: UIViewPropertyAnimator?

    private var dragStartHeight: CGFloat = 0
    private var isTransitioningFromScroll = false

    // MARK: Init

    init(cornerRadius: CGFloat, coordinator: NativeBottomSheet<Content>.Coordinator?) {
        self.sheetCornerRadius = cornerRadius
        self.coordinator = coordinator
        super.init(nibName: nil, bundle: nil)
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) { fatalError() }

    // MARK: Lifecycle

    override func loadView() {
        view = PassthroughContainerView()
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .clear
        setupContainer()
        setupGrabber()
        setupPanGesture()
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        discoverScrollView()
    }

    // MARK: Setup

    private func setupContainer() {
        shadowHost.translatesAutoresizingMaskIntoConstraints = false
        shadowHost.backgroundColor = .clear
        shadowHost.layer.shadowColor = UIColor.black.cgColor
        shadowHost.layer.shadowOpacity = 0.08
        shadowHost.layer.shadowRadius = 12
        shadowHost.layer.shadowOffset = CGSize(width: 0, height: -4)

        containerView.translatesAutoresizingMaskIntoConstraints = false
        containerView.backgroundColor = UIColor(paperWhite).withAlphaComponent(0.97)
        containerView.layer.cornerRadius = sheetCornerRadius
        containerView.layer.maskedCorners = [.layerMinXMinYCorner, .layerMaxXMinYCorner]
        containerView.layer.cornerCurve = .continuous
        containerView.clipsToBounds = true

        view.addSubview(shadowHost)
        shadowHost.addSubview(containerView)

        heightConstraint = shadowHost.heightAnchor.constraint(equalToConstant: 200)

        NSLayoutConstraint.activate([
            shadowHost.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            shadowHost.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            shadowHost.bottomAnchor.constraint(equalTo: view.bottomAnchor),
            heightConstraint,

            containerView.topAnchor.constraint(equalTo: shadowHost.topAnchor),
            containerView.leadingAnchor.constraint(equalTo: shadowHost.leadingAnchor),
            containerView.trailingAnchor.constraint(equalTo: shadowHost.trailingAnchor),
            containerView.bottomAnchor.constraint(equalTo: shadowHost.bottomAnchor),
        ])
    }

    private func setupGrabber() {
        grabberView.translatesAutoresizingMaskIntoConstraints = false
        grabberView.backgroundColor = UIColor(slateSoft).withAlphaComponent(0.35)
        grabberView.layer.cornerRadius = 2.5

        containerView.addSubview(grabberView)
        NSLayoutConstraint.activate([
            grabberView.topAnchor.constraint(equalTo: containerView.topAnchor, constant: 10),
            grabberView.centerXAnchor.constraint(equalTo: containerView.centerXAnchor),
            grabberView.widthAnchor.constraint(equalToConstant: 40),
            grabberView.heightAnchor.constraint(equalToConstant: 5),
        ])

        grabberView.isAccessibilityElement = true
        grabberView.accessibilityTraits = .adjustable
        grabberView.accessibilityLabel = "검색 결과 높이 조절"
        grabberView.accessibilityIdentifier = "search.resultsGrabber"
        grabberView.adjust = { [weak self] larger in
            guard let self else { return }
            let next = self.currentDetent.step(larger: larger)
            guard next != self.currentDetent else { return }
            self.coordinator?.selectedDetent.wrappedValue = next
            self.snapToDetent(next, animated: false)
        }
    }

    private func setupPanGesture() {
        panGesture = UIPanGestureRecognizer(target: self, action: #selector(handlePan(_:)))
        panGesture.delegate = self
        containerView.addGestureRecognizer(panGesture)
    }

    // MARK: Content

    func setContent(_ hosting: UIHostingController<Content>) {
        loadViewIfNeeded()

        hostingController = hosting
        hosting.view.backgroundColor = .clear

        addChild(hosting)
        containerView.addSubview(hosting.view)
        hosting.didMove(toParent: self)

        hosting.view.translatesAutoresizingMaskIntoConstraints = false
        NSLayoutConstraint.activate([
            hosting.view.topAnchor.constraint(equalTo: grabberView.bottomAnchor, constant: 8),
            hosting.view.leadingAnchor.constraint(equalTo: containerView.leadingAnchor),
            hosting.view.trailingAnchor.constraint(equalTo: containerView.trailingAnchor),
            hosting.view.bottomAnchor.constraint(equalTo: containerView.safeAreaLayoutGuide.bottomAnchor),
        ])
    }

    func updateContent(_ content: Content) {
        hostingController?.rootView = content
    }

    // MARK: Detents

    func updateDetents(_ detents: [SearchResultsSheetDetentKind: CGFloat], animated: Bool) {
        let previousHeight = detentHeights[currentDetent]
        detentHeights = detents
        if let previousHeight, !isDragging, previousHeight != detents[currentDetent] {
            snapToDetent(currentDetent, animated: animated)
        }
    }

    func snapToDetent(_ detent: SearchResultsSheetDetentKind, animated: Bool) {
        guard let targetHeight = detentHeights[detent] else { return }

        runningAnimator?.stopAnimation(true)
        runningAnimator = nil

        currentDetent = detent
        grabberView.accessibilityValue = detent.spokenSize
        updateScrollEnabled()
        // SwiftUI can change detents during updateUIViewController. Publish height after that pass.
        DispatchQueue.main.async { [weak self] in
            guard let self, !self.isDragging, self.currentDetent == detent,
                  self.detentHeights[detent] == targetHeight else { return }
            self.coordinator?.currentHeight?.wrappedValue = targetHeight
        }

        if animated && !UIAccessibility.isReduceMotionEnabled {
            let animator = UIViewPropertyAnimator(
                duration: 0.45,
                dampingRatio: 0.82
            ) { [self] in
                heightConstraint.constant = targetHeight
                view.superview?.layoutIfNeeded()
            }
            animator.addCompletion { [weak self] _ in
                self?.runningAnimator = nil
            }
            runningAnimator = animator
            animator.startAnimation()
        } else {
            heightConstraint.constant = targetHeight
        }
    }

    private func heightForDetent(_ detent: SearchResultsSheetDetentKind) -> CGFloat {
        detentHeights[detent] ?? 200
    }

    private var peekHeight: CGFloat { heightForDetent(.peek) }
    private var expandedHeight: CGFloat { heightForDetent(.expanded) }

    // MARK: Scroll View Discovery

    private func discoverScrollView() {
        guard let hostingView = hostingController?.view else { return }
        if let trackedScrollView, trackedScrollView.isDescendant(of: hostingView),
           !trackedScrollView.alwaysBounceHorizontal,
           trackedScrollView.contentSize.width <= trackedScrollView.bounds.width + 1 { return }
        trackedScrollView?.isScrollEnabled = true
        trackedScrollView = findScrollView(in: hostingView)
        updateScrollEnabled()
    }

    private func findScrollView(in view: UIView) -> UIScrollView? {
        for subview in view.subviews {
            // The resume strip is horizontal. Its gestures must never be disabled with the list.
            if let scrollView = subview as? UIScrollView {
                if !scrollView.alwaysBounceHorizontal && scrollView.bounds.width > 0 &&
                    scrollView.contentSize.width <= scrollView.bounds.width + 1 {
                    return scrollView
                }
                continue
            }
            if let found = findScrollView(in: subview) {
                return found
            }
        }
        return nil
    }

    private func updateScrollEnabled() {
        trackedScrollView?.isScrollEnabled = (currentDetent == .expanded)
    }

    // MARK: Pan Gesture

    func gestureRecognizerShouldBegin(_ gestureRecognizer: UIGestureRecognizer) -> Bool {
        guard gestureRecognizer === panGesture else { return true }
        let velocity = panGesture.velocity(in: containerView)
        return abs(velocity.y) > abs(velocity.x)
    }

    func gestureRecognizer(
        _ gestureRecognizer: UIGestureRecognizer,
        shouldRecognizeSimultaneouslyWith otherGestureRecognizer: UIGestureRecognizer
    ) -> Bool {
        otherGestureRecognizer.view is UIScrollView
    }

    @objc private func handlePan(_ gesture: UIPanGestureRecognizer) {
        switch gesture.state {
        case .began:
            handlePanBegan(gesture)
        case .changed:
            handlePanChanged(gesture)
        case .ended, .cancelled:
            handlePanEnded(gesture)
        default:
            break
        }
    }

    private func handlePanBegan(_ gesture: UIPanGestureRecognizer) {
        runningAnimator?.stopAnimation(true)
        runningAnimator = nil

        isDragging = true
        dragStartHeight = heightConstraint.constant
        isTransitioningFromScroll = false
    }

    private func handlePanChanged(_ gesture: UIPanGestureRecognizer) {
        let translationY = gesture.translation(in: containerView).y

        if let scrollView = trackedScrollView, currentDetent == .expanded {
            let scrollOffset = scrollView.contentOffset.y
            let velocityY = gesture.velocity(in: containerView).y

            if !isTransitioningFromScroll && scrollOffset <= 0 && velocityY > 0 {
                isTransitioningFromScroll = true
                dragStartHeight = heightConstraint.constant
                gesture.setTranslation(.zero, in: containerView)
                scrollView.contentOffset = .zero
                scrollView.isScrollEnabled = false
                return
            }

            if !isTransitioningFromScroll && scrollOffset > 0 {
                return
            }
        }

        let rawHeight = dragStartHeight - translationY
        let clampedHeight = rubberBand(rawHeight, min: peekHeight, max: expandedHeight)
        heightConstraint.constant = clampedHeight
        coordinator?.currentHeight?.wrappedValue = clampedHeight
    }

    private func handlePanEnded(_ gesture: UIPanGestureRecognizer) {
        isDragging = false

        let velocityY = gesture.velocity(in: containerView).y
        let currentHeight = heightConstraint.constant

        let projectedHeight = currentHeight - velocityY * 0.15
        let targetDetent = nearestDetent(for: projectedHeight)

        coordinator?.selectedDetent.wrappedValue = targetDetent
        snapToDetent(targetDetent, animated: true)
    }

    // MARK: Helpers

    private func rubberBand(_ value: CGFloat, min minVal: CGFloat, max maxVal: CGFloat) -> CGFloat {
        let limit: CGFloat = 60

        if value < minVal {
            let offset = minVal - value
            return minVal - limit * (1 - exp(-offset / limit))
        }

        if value > maxVal {
            let offset = value - maxVal
            return maxVal + limit * (1 - exp(-offset / limit))
        }

        return value
    }

    private func nearestDetent(for height: CGFloat) -> SearchResultsSheetDetentKind {
        let maxValue = expandedHeight / SearchResultsSheetPolicy.expandedFraction
        return SearchResultsSheetPolicy.nearestDetent(for: height, maximumDetentValue: maxValue)
    }
}
#endif
