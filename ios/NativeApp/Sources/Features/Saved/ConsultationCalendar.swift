import Foundation
import Services
import SwiftUI
#if canImport(EventKitUI) && canImport(UIKit)
import EventKit
import EventKitUI

struct ConsultationCalendar: View {
    let schoolID: String
    let name: String
    @Environment(ConsultationStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    @State private var when = Date().addingTimeInterval(3600)
    @State private var ticket: ConsultationAppointments.Ticket?
    @State private var message: String?
    @State private var confirmForget = false

    private var access: ConsultationAppointments.Access {
        switch EKEventStore.authorizationStatus(for: .event) {
        case .restricted: return .restricted
        case .denied: return .denied
        default: return .editorAvailable
        }
    }

    var body: some View {
        let book = store.appointments
        let upcoming = book.upcoming(schoolID: schoolID)
        NavigationStack {
            Form {
                Section(name) {
                    DatePicker("상담 시작", selection: $when, in: Date()..., displayedComponents: [.date, .hourAndMinute])
                    Text("한국 시각 기준 30분 일정으로 편집기를 열어요. 제목과 시간만 채우며 질문·위치·전화번호는 넣지 않아요. 저장 여부와 알림은 캘린더에서 정해 주세요.")
                        .font(.footnote).foregroundStyle(.secondary)
                    Button("캘린더 편집기 열기") {
                        switch book.request(schoolID: schoolID, start: when, access: access) {
                        case .ready(let ticket): message = nil; self.ticket = ticket
                        case .past: message = "현재 시각보다 나중으로 설정해 주세요."
                        case .unavailable: message = "캘린더 사용이 제한되어 있어요. 저장한 질문은 계속 사용할 수 있어요."
                        case .duplicate: message = "이 원에서 같은 시각으로 저장한 기록이 있어요. 캘린더를 먼저 확인해 주세요."
                        case .busy: message = "열려 있는 편집기를 먼저 닫아 주세요."
                        }
                    }
                    if let message { Text(message).font(.subheadline).accessibilityIdentifier("calendar.status") }
                }
                if !upcoming.isEmpty {
                    Section("이 앱에서 저장한 기록") {
                        ForEach(upcoming, id: \.self) { start in
                            Text(start, format: .dateTime.year().month().day().hour().minute())
                        }
                        Text("캘린더에서 수정하거나 삭제한 내용은 앱에 반영되지 않아요.")
                            .font(.footnote)
                        Button("앱의 저장 기록 지우기", role: .destructive) { confirmForget = true }
                            .confirmationDialog("이 원의 일정 저장 기록을 지울까요?", isPresented: $confirmForget,
                                                titleVisibility: .visible) {
                                Button("기록 지우기", role: .destructive) { book.forget(schoolID); message = nil }
                            } message: {
                                Text("캘린더에 저장한 일정은 남아 있어요.")
                            }
                    }
                }
            }
            .navigationTitle("상담 일정").navigationBarTitleDisplayMode(.inline)
            .toolbar { Button("닫기") { dismiss() } }
        }
        .environment(\.timeZone, ConsultationAppointments.timeZone)
        .sheet(item: $ticket) { current in
            AppointmentEditor(ticket: current, schoolName: name) { result, edited in
                let saved = book.finish(current, outcome: result, editedStart: edited)
                ticket = nil
                message = saved ? "캘린더에 일정을 저장했어요." : "일정을 저장하지 않았어요. 질문은 그대로 유지돼요."
            }
            .interactiveDismissDisabled()
            .onDisappear { book.finish(current, outcome: .cancelled) }
        }
    }
}

/// On iOS 17 the system editor handles user consent and saving. No event-store
/// access request, direct write, alarm creation or calendar enumeration.
private struct AppointmentEditor: UIViewControllerRepresentable {
    let ticket: ConsultationAppointments.Ticket
    let schoolName: String
    let complete: (ConsultationAppointments.Outcome, Date?) -> Void

    final class Coordinator: NSObject, EKEventEditViewDelegate {
        let store = EKEventStore()
        let complete: (ConsultationAppointments.Outcome, Date?) -> Void

        init(complete: @escaping (ConsultationAppointments.Outcome, Date?) -> Void) {
            self.complete = complete
        }

        func eventEditViewController(_ controller: EKEventEditViewController,
                                     didCompleteWith action: EKEventEditViewAction) {
            complete(action == .saved ? .saved : .cancelled, controller.event?.startDate)
        }
    }

    func makeCoordinator() -> Coordinator { Coordinator(complete: complete) }
    func makeUIViewController(context: Context) -> EKEventEditViewController {
        let controller = EKEventEditViewController()
        controller.eventStore = context.coordinator.store
        let event = EKEvent(eventStore: context.coordinator.store)
        event.title = "\(schoolName) 상담"
        event.timeZone = ConsultationAppointments.timeZone
        event.startDate = ticket.start
        event.endDate = ticket.end
        controller.event = event
        controller.editViewDelegate = context.coordinator
        return controller
    }

    func updateUIViewController(_ controller: EKEventEditViewController, context: Context) {}
}
#endif
