import Domain
import Foundation
import Models
import Observation
import Services

/// All three tabs share the persisted selection. A confirmation or an undo
/// offered in another view must never overwrite edits made in the meantime.
@Observable
@MainActor
final class ComparisonActions {
    struct Slot: Identifiable {
        let id: String
        let title: String
    }
    struct Request {
        let original: CompareSelection
        let candidate: Kindergarten
        let slots: [Slot]
        let source: String
    }
    private struct Change {
        let before: CompareSelection
        let after: CompareSelection
        let added: String
        let removed: String
    }

    var request: Request?
    private var lastChange: Change?
    private let compare: any CompareStoring
    private let catalog: any KindergartenProviding
    private let analytics: AnalyticsTracking?
    private let router: AppRouter

    init(compare: any CompareStoring, catalog: any KindergartenProviding,
         analytics: AnalyticsTracking?, router: AppRouter) {
        self.compare = compare
        self.catalog = catalog
        self.analytics = analytics
        self.router = router
    }

    var canUndo: Bool { lastChange?.after == compare.selection }

    func toggle(_ item: Kindergarten, source: String) {
        let id = item.kindercode
        request = nil
        switch compare.toggle(id: id) {
        case .added:
            lastChange = nil
            track(id: id, added: true, source: source)
            router.showToast(.success("비교할 원 \(compare.selection.ids.count)곳을 담았어요"))
        case .removed:
            lastChange = nil
            track(id: id, added: false, source: source)
            router.showToast(.success("비교에서 뺐어요"))
        case .limitReached:
            let lookup = catalog.lookup
            let slots = compare.selection.ids.enumerated().map { i, code in
                Slot(id: code, title: lookup[code]?.name ?? "확인할 수 없는 원 \(i + 1)")
            }
            request = Request(original: compare.selection, candidate: item, slots: slots, source: source)
        }
    }

    func replace(_ slot: Slot, in proposal: Request) {
        request = nil
        var ids = proposal.original.ids
        let added = proposal.candidate.kindercode
        guard proposal.original == compare.selection, !ids.contains(added),
              let index = ids.firstIndex(of: slot.id), catalog.lookup[added] != nil else {
            router.showToast(.warning("비교 목록이나 기관 정보가 바뀌었어요. 다시 선택해 주세요."))
            return
        }
        ids[index] = added
        let next = CompareSelection(ids: ids)
        compare.replace(with: next)
        lastChange = Change(before: proposal.original, after: next, added: added, removed: slot.id)
        track(id: slot.id, added: false, source: "replace")
        track(id: added, added: true, source: proposal.source, replacement: true)
    }

    func discardUndo() { lastChange = nil }

    func undo() {
        defer { lastChange = nil }
        guard let change = lastChange, change.after == compare.selection else { return }
        compare.replace(with: change.before)
        track(id: change.added, added: false, source: "replace_undo")
        track(id: change.removed, added: true, source: "replace_undo", replacement: true)
        router.showToast(.success("교체 전 비교 목록으로 되돌렸어요"))
    }

    private func track(id: String, added: Bool, source: String, replacement: Bool = false) {
        var properties: AnalyticsProperties = [
            "kindergarten_id": .string(id), "kindercode": .string(id),
            "source": .string(source), "compare_count": .int(compare.selection.ids.count)
        ]
        if added {
            properties["is_replacement"] = .bool(replacement)
            properties["detail_seen_in_run"] = .bool(router.hasSeenDetail(id))
        }
        analytics?.track(event: added ? .comparisonAdded : .comparisonRemoved, properties: properties)
    }
}
