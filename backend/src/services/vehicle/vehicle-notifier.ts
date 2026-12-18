import type { StoredVehicleBooking, VehicleChange } from "../../interfaces/vehicle-booking.interface";
import type { NotificationType } from "../../interfaces/notification.interface";
import { notificationRepository } from "../../repositories/user/notification.repository";
import { vehicleBookingRepository } from "../../repositories/vehicle-booking.repository";
import { emailService } from "../notification/email.service";
import { adminAccountRepository } from "../../repositories/admin/account.repository";

const PURPOSE_LABEL = { guest: "Đón/đưa khách", delivery: "Giao/nhận hàng" } as const;
const TYPE_LABEL = { company: "Xe công ty", external: "Xe ngoài (Grab)" } as const;

export function formatVietnamTime(value: Date | null | undefined): string {
  if (!value) return "";
  return new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", year: "numeric" }).format(value);
}
const shorten = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);
const forOtherText = (trip: StoredVehicleBooking) => (trip.forOther && trip.forOtherName ? `đặt giúp ${trip.forOtherName} · ` : "");
const summary = (trip: StoredVehicleBooking) =>
  shorten(`${PURPOSE_LABEL[trip.purpose]} · ${forOtherText(trip)}${trip.customerName} · ${formatVietnamTime(trip.departAt)} · ${trip.pickup} → ${trip.destination}`, 480);

/** Notifications never block the action that caused them; failures are only logged. */
async function safely(label: string, work: () => Promise<void>): Promise<void> {
  try { await work(); } catch (error) { console.error(`Không thể gửi thông báo đặt xe (${label}).`, error); }
}

const REQUESTER_LINK = "/user/account/trips";
// A change with no items is only a note from HR (nothing in the request was changed).
const changeText = (change: VehicleChange) => (change.items.length
  ? `${change.items.map((item) => `${item.label}: ${item.from} → ${item.to}`).join("; ")} · Lý do: ${change.reason}`
  : `Lời nhắn của HR: ${change.reason}`);
const hrLink = (trip: StoredVehicleBooking) => `/admin/vehicles?id=${String(trip._id)}`;

/** The request as HR needs it in an email. */
const hrRequestRows = (trip: StoredVehicleBooking): [string, string][] => [
  ["Người đặt", `${trip.requester.name} (${trip.requester.department || "—"})`],
  ...(trip.forOther ? [["Đặt giúp cho", `${trip.forOtherName} · ${trip.forOtherPhone}`]] as [string, string][] : []),
  ["Mục đích", PURPOSE_LABEL[trip.purpose]],
  ...(trip.purpose === "delivery"
    ? [["Người gửi", `${trip.senderName} · ${trip.senderPhone}`], ["Người nhận", `${trip.receiverName} · ${trip.receiverPhone}`], ["Hàng hóa", trip.goodsDescription ?? ""], ["Số lượng / khối lượng", trip.goodsQuantity ?? ""]] as [string, string][]
    : [["Khách hàng", trip.customerName], ["Số người", String(trip.passengerCount ?? "")]] as [string, string][]),
  ["Giờ đi", formatVietnamTime(trip.departAt)],
  ["Điểm đón", trip.pickup],
  ["Điểm đến", trip.destination],
];

/** The request as the requester knows it: what, where and when. */
const requesterRequestRows = (trip: StoredVehicleBooking): [string, string][] => [
  ...(trip.forOther ? [["Đặt giúp cho", `${trip.forOtherName} · ${trip.forOtherPhone}`]] as [string, string][] : []),
  ["Mục đích", PURPOSE_LABEL[trip.purpose]],
  [trip.purpose === "delivery" ? "Hàng" : "Khách hàng", trip.purpose === "delivery" ? (trip.goodsDescription ?? "") : trip.customerName],
  ["Giờ đi", formatVietnamTime(trip.departAt)],
  ["Điểm đón", trip.pickup],
  ["Điểm đến", trip.destination],
  ...(trip.extraDestinations ?? []).map((destination, index): [string, string] => [`Điểm đến ${index + 2}`, destination]),
];

/** The trip as the requester needs it in an email: the request and which car. */
const requesterTripRows = (trip: StoredVehicleBooking): [string, string][] => [
  ...requesterRequestRows(trip),
  ["Xe", trip.vehicleType ? TYPE_LABEL[trip.vehicleType] : "HR chưa sắp xếp xe"],
  ...(trip.driverName || trip.driverPhone ? [["Tài xế", [trip.driverName, trip.driverPlate, trip.driverPhone].filter(Boolean).join(" · ")] as [string, string]] : []),
];

/** One email per manager; a failed address does not stop the others. */
async function emailManagers(accounts: { email: string; name: string }[], notice: { subject: string; heading: string; rows: [string, string][]; footer: string }) {
  for (const account of accounts) {
    try {
      await emailService.sendNotice(account.email, { ...notice, greeting: `Xin chào ${account.name},` });
    } catch (error) {
      console.error(`Không gửi được email đặt xe tới ${account.email}.`, error);
    }
  }
}

/** A deleted or locked requester gets nothing more (no web notice, no email). */
async function requesterReachable(trip: StoredVehicleBooking): Promise<boolean> {
  return Boolean(await adminAccountRepository.findActiveById(trip.requester.accountId));
}

export const vehicleNotifier = {
  /** change: HR changed the time or route; the message then says what and why. */
  toRequester(trip: StoredVehicleBooking, type: Extract<NotificationType, "vehicle-arranged" | "vehicle-updated" | "vehicle-completed" | "vehicle-cancelled" | "vehicle-reminder" | "vehicle-pending-overdue">, change: VehicleChange | null = null) {
    return safely(type, async () => {
      if (!(await requesterReachable(trip))) return;
      const titles = {
        "vehicle-arranged": `Đã sắp xếp xe: ${trip.vehicleType ? TYPE_LABEL[trip.vehicleType] : ""}${change?.items.length ? " (có thay đổi giờ/lộ trình)" : change ? " (có lời nhắn của HR)" : ""}`,
        "vehicle-updated": change?.items.length ? "HR đã đổi giờ/lộ trình chuyến xe của bạn" : change ? "HR gửi lời nhắn về chuyến xe của bạn" : "HR đã đổi thông tin xe/tài xế cho chuyến của bạn",
        "vehicle-completed": "Chuyến xe đã hoàn thành",
        "vehicle-cancelled": "Chuyến xe đã bị hủy",
        // Counted, not fixed at 15: HR may arrange the car only a few minutes before departure.
        "vehicle-reminder": `Chuyến xe khởi hành sau ${Math.max(1, Math.ceil((trip.departAt.getTime() - Date.now()) / 60_000))} phút`,
        "vehicle-pending-overdue": "Yêu cầu đặt xe của bạn chưa được HR xử lý",
      } as const;
      const message = type === "vehicle-pending-overdue" ? shorten(`Đã quá giờ đi mà HR chưa xử lý, vui lòng liên hệ HR. · ${summary(trip)}`, 480)
        : change ? shorten(`${changeText(change)} · ${summary(trip)}`, 480)
        : type === "vehicle-cancelled" && trip.cancel?.reason ? shorten(`Lý do: ${trip.cancel.reason} · ${summary(trip)}`, 480) : summary(trip);
      const data = { type, refId: String(trip._id), link: REQUESTER_LINK, title: titles[type], message };
      // Updates replace the previous one so the latest change shows as unread; so do reminders,
      // which come again when the departure time changes.
      if (type === "vehicle-updated" || type === "vehicle-reminder" || type === "vehicle-pending-overdue") await notificationRepository.replaceForAccounts([trip.requester.accountId], data);
      else await notificationRepository.insertForAccounts([trip.requester.accountId], data);
    });
  },

  toHr(trip: StoredVehicleBooking, type: Extract<NotificationType, "vehicle-new" | "vehicle-arrived" | "vehicle-overdue" | "vehicle-pending-soon" | "vehicle-request-updated" | "vehicle-request-cancelled" | "vehicle-requester-removed">) {
    return safely(type, async () => {
      const titles = {
        "vehicle-new": `Yêu cầu đặt xe mới từ ${trip.requester.name}`,
        "vehicle-arrived": `${trip.requester.name} báo đã đi xong, cần chốt chuyến`,
        "vehicle-overdue": "Chuyến xe quá giờ hoàn thành, chưa chốt",
        "vehicle-pending-soon": "Yêu cầu đặt xe sắp đến giờ đi mà chưa được xử lý",
        "vehicle-request-updated": `${trip.requester.name} đã sửa yêu cầu đặt xe`,
        "vehicle-request-cancelled": `${trip.requester.name} đã hủy yêu cầu đặt xe`,
        "vehicle-requester-removed": `Đã tự hủy chuyến của ${trip.requester.name}: tài khoản người đặt không còn hoạt động`,
      } as const;
      const refId = String(trip._id);
      const accounts = (await vehicleBookingRepository.managerAccounts()).map((account) => account.id);
      const cancelled = type === "vehicle-request-cancelled" || type === "vehicle-requester-removed";
      if (cancelled) {
        // Nothing is left to arrange: earlier "new"/"edited"/"departs soon" notices would open a cancelled trip.
        await Promise.all((["vehicle-new", "vehicle-request-updated", "vehicle-pending-soon"] as const).map((notice) => notificationRepository.removeByRef(notice, refId)));
      }
      const message = cancelled && trip.cancel?.reason ? shorten(`Lý do: ${trip.cancel.reason} · ${summary(trip)}`, 480) : summary(trip);
      const data = { type, refId, link: hrLink(trip), title: titles[type], message };
      // Repeated edits (and a reminder for a changed time) replace the previous notice so it shows once, as new and unread.
      if (type === "vehicle-request-updated" || type === "vehicle-pending-soon") await notificationRepository.replaceForAccounts(accounts, data);
      else await notificationRepository.insertForAccounts(accounts, data);
    });
  },

  /** Email to every vehicle manager for a new request (also those who have the admin site open). */
  emailHrNew(trip: StoredVehicleBooking) {
    return safely("email yêu cầu mới", async () => {
      await emailManagers(await vehicleBookingRepository.managerAccounts(), {
        subject: `Yêu cầu đặt xe mới - ${trip.requester.name} (${formatVietnamTime(trip.departAt)})`,
        heading: "Có yêu cầu đặt xe mới",
        rows: hrRequestRows(trip),
        footer: "Vui lòng vào trang quản trị > Quản lý đặt xe để sắp xếp xe.",
      });
    });
  },

  /** Email to every vehicle manager (online or not) when a request departs in 10 minutes and nobody handled it. */
  emailHrPendingSoon(trip: StoredVehicleBooking) {
    return safely("email yêu cầu sắp đến giờ chưa xử lý", async () => {
      await emailManagers(await vehicleBookingRepository.managerAccounts(), {
        subject: `[Sắp đến giờ đi] Yêu cầu đặt xe chưa được xử lý - ${trip.requester.name} (${formatVietnamTime(trip.departAt)})`,
        heading: "Yêu cầu đặt xe sắp đến giờ đi mà chưa được xử lý",
        rows: hrRequestRows(trip),
        footer: "Vui lòng vào trang quản trị > Quản lý đặt xe để sắp xếp xe, hoặc hủy yêu cầu kèm lý do để người đặt kịp chủ động.",
      });
    });
  },

  /** Email to the requester (only them) when HR still has not handled the request 5 minutes after departure. */
  emailRequesterPendingOverdue(trip: StoredVehicleBooking) {
    return safely("email báo người đặt HR chưa xử lý", async () => {
      if (!(await requesterReachable(trip))) return;
      await emailService.sendNotice(trip.requester.email, {
        subject: `Yêu cầu đặt xe lúc ${formatVietnamTime(trip.departAt)} chưa được HR xử lý`,
        heading: "HR chưa xử lý yêu cầu đặt xe của bạn",
        greeting: `Xin chào ${trip.requester.name},`,
        intro: "Đã quá giờ đi 5 phút nhưng HR chưa xử lý yêu cầu đặt xe của bạn, nên hiện chưa có xe được sắp xếp cho chuyến này.",
        rows: requesterRequestRows(trip),
        footer: "Vui lòng liên hệ trực tiếp HR để được hỗ trợ. Nếu không còn cần xe, bạn có thể hủy yêu cầu trong mục Chuyến xe của tôi.",
      });
    });
  },

  /** Email to the requester when HR changed the time or route, with the reason. */
  emailRequesterChange(trip: StoredVehicleBooking, change: VehicleChange) {
    return safely("email báo thay đổi", async () => {
      if (!(await requesterReachable(trip))) return;
      await emailService.sendNotice(trip.requester.email, {
        subject: change.items.length ? `Chuyến xe của bạn có thay đổi (${formatVietnamTime(trip.departAt)})` : `HR gửi lời nhắn về chuyến xe (${formatVietnamTime(trip.departAt)})`,
        heading: change.items.length ? "HR đã thay đổi chuyến xe của bạn" : "Lời nhắn của HR về chuyến xe",
        greeting: `Xin chào ${trip.requester.name},`,
        changes: change.items,
        rows: [
          [change.items.length ? "Lý do" : "Lời nhắn", change.reason],
          ["Giờ đi", formatVietnamTime(trip.departAt)],
          ["Người gửi", change.by.name],
          ["Mục đích", PURPOSE_LABEL[trip.purpose]],
          ["Xe", trip.vehicleType ? TYPE_LABEL[trip.vehicleType] : "HR chưa sắp xếp xe"],
          ...(trip.driverName || trip.driverPhone ? [["Tài xế", [trip.driverName, trip.driverPlate, trip.driverPhone].filter(Boolean).join(" · ")] as [string, string]] : []),
        ],
        footer: change.items.length ? "Nếu thời gian hoặc địa điểm mới không phù hợp, vui lòng liên hệ HR sớm." : "Có thắc mắc, vui lòng liên hệ HR.",
      });
    });
  },

  /**
   * Email to the requester when HR arranges the car. A time/route change or a note made at
   * the same moment goes in this same email (one email per action).
   */
  emailRequesterArranged(trip: StoredVehicleBooking, change: VehicleChange | null) {
    return safely("email đã sắp xếp xe", async () => {
      if (!(await requesterReachable(trip))) return;
      await emailService.sendNotice(trip.requester.email, {
        subject: `Đã sắp xếp xe cho chuyến lúc ${formatVietnamTime(trip.departAt)}`,
        heading: change?.items.length ? "HR đã sắp xếp xe (có thay đổi giờ/lộ trình)" : "HR đã sắp xếp xe cho chuyến của bạn",
        greeting: `Xin chào ${trip.requester.name},`,
        changes: change?.items ?? [],
        rows: [
          ...(change ? [[change.items.length ? "Lý do thay đổi" : "Lời nhắn của HR", change.reason]] as [string, string][] : []),
          ...requesterTripRows(trip),
        ],
        footer: "Vui lòng có mặt ở điểm đón đúng giờ. Có thắc mắc, vui lòng liên hệ HR.",
      });
    });
  },

  /** Email to the requester when HR changes the car or the driver (name, plate, phone) of an arranged trip. */
  emailRequesterVehicleChange(trip: StoredVehicleBooking) {
    return safely("email đổi xe/tài xế", async () => {
      if (!(await requesterReachable(trip))) return;
      await emailService.sendNotice(trip.requester.email, {
        subject: `Thông tin xe đã thay đổi - chuyến lúc ${formatVietnamTime(trip.departAt)}`,
        heading: "HR đã đổi thông tin xe/tài xế",
        greeting: `Xin chào ${trip.requester.name},`,
        rows: requesterTripRows(trip),
        footer: "Thông tin trên là thông tin mới nhất. Có thắc mắc, vui lòng liên hệ HR.",
      });
    });
  },

  /** Email to the requester when HR cancels the trip, with the reason. */
  emailRequesterCancelled(trip: StoredVehicleBooking) {
    return safely("email hủy chuyến", async () => {
      if (!(await requesterReachable(trip))) return;
      await emailService.sendNotice(trip.requester.email, {
        subject: `Chuyến xe lúc ${formatVietnamTime(trip.departAt)} đã bị hủy`,
        heading: "Chuyến xe của bạn đã bị hủy",
        greeting: `Xin chào ${trip.requester.name},`,
        rows: [
          ["Lý do hủy", trip.cancel?.reason ?? ""],
          ["Người hủy", trip.cancel?.by.name ?? "HR"],
          ...requesterTripRows(trip),
        ],
        footer: "Nếu vẫn cần xe, vui lòng đặt yêu cầu mới hoặc liên hệ HR.",
      });
    });
  },

  /** Email to every vehicle manager when a trip stays unclosed 30 minutes after the first reminder. */
  emailHrOverdue(trip: StoredVehicleBooking) {
    return safely("email nhắc HR", async () => {
      await emailManagers(await vehicleBookingRepository.managerAccounts(), {
        subject: `Chuyến xe chưa được chốt - ${trip.customerName}`,
        heading: "Chuyến xe cần chốt",
        rows: [
          ["Người đặt", `${trip.requester.name} (${trip.requester.department || "—"})`],
          ["Mục đích", PURPOSE_LABEL[trip.purpose]],
          ["Khách hàng", trip.customerName],
          ["Giờ đi", formatVietnamTime(trip.departAt)],
          ["Hoàn thành dự kiến", formatVietnamTime(trip.expectedEndAt)],
          ["Xe", trip.vehicleType ? TYPE_LABEL[trip.vehicleType] : "—"],
        ],
        footer: "Vui lòng vào trang quản trị > Quản lý đặt xe để chốt chuyến (xe ngoài cần nhập giá thật).",
      });
    });
  },
};
