jest.mock("../src/repositories/vehicle-booking.repository", () => ({ vehicleBookingRepository: { managerAccounts: jest.fn() } }));
jest.mock("../src/repositories/user/notification.repository", () => ({ notificationRepository: { insertForAccounts: jest.fn(), replaceForAccounts: jest.fn() } }));
jest.mock("../src/services/notification/email.service", () => ({ emailService: { sendNotice: jest.fn() } }));
jest.mock("../src/repositories/admin/account.repository", () => ({ adminAccountRepository: { findActiveById: jest.fn() } }));

import { EventEmitter } from "node:events";
import type { Request, Response } from "express";
import { Types } from "mongoose";

import { vehicleBookingRepository } from "../src/repositories/vehicle-booking.repository";
import { adminAccountRepository } from "../src/repositories/admin/account.repository";
import { notificationRepository } from "../src/repositories/user/notification.repository";
import { emailService } from "../src/services/notification/email.service";
import { vehicleNotifier } from "../src/services/vehicle/vehicle-notifier";
import { openNotificationStream } from "../src/utils/notification/notificationEvents";
import type { StoredVehicleBooking } from "../src/interfaces/vehicle-booking.interface";

const managers = [
  { id: "hr-a", email: "a@asiafnb.com", name: "HR A" },
  { id: "hr-b", email: "b@asiafnb.com", name: "HR B" },
];
const trip = {
  _id: new Types.ObjectId(), purpose: "guest", customerName: "Công ty ABC", passengerCount: 3,
  requester: { accountId: "u1", name: "Nguyễn Văn An", email: "an@asiafnb.com", department: "Sales" },
  departAt: new Date("2026-11-25T03:00:00Z"), pickup: "Văn phòng", destination: "Sân bay", status: "pending",
} as unknown as StoredVehicleBooking;

/** Opens an admin stream for the account, like a browser with /admin open; returns how to close it. */
function openAdmin(accountId: string) {
  const request = new EventEmitter() as unknown as Request;
  const response = { status: jest.fn().mockReturnThis(), setHeader: jest.fn(), flushHeaders: jest.fn(), write: jest.fn(), end: jest.fn() } as unknown as Response;
  openNotificationStream(request, response, accountId, "admin");
  return () => (request as unknown as EventEmitter).emit("close");
}

// Each test starts well after the previous one, so a stream closed there no longer counts as open.
let clock = Date.parse("2026-11-25T01:00:00Z");
beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers();
  clock += 10 * 60_000;
  jest.setSystemTime(clock);
  jest.mocked(vehicleBookingRepository.managerAccounts).mockResolvedValue(managers);
  // The requester still has a working account unless a test says otherwise.
  jest.mocked(adminAccountRepository.findActiveById).mockResolvedValue({ _id: "u1" } as never);
});
afterEach(() => jest.useRealTimers());

describe("email to HR for a new request", () => {
  it("goes to every vehicle manager, also those who have the admin site open", async () => {
    const close = openAdmin("hr-b");
    await vehicleNotifier.emailHrNew(trip);
    expect(emailService.sendNotice).toHaveBeenCalledTimes(2);
    expect(emailService.sendNotice).toHaveBeenCalledWith("a@asiafnb.com", expect.objectContaining({ greeting: "Xin chào HR A,", heading: "Có yêu cầu đặt xe mới" }));
    close();
  });

  it("one failed address does not stop the others or break the request", async () => {
    jest.mocked(emailService.sendNotice).mockRejectedValueOnce(new Error("SMTP down"));
    const log = jest.spyOn(console, "error").mockImplementation(() => undefined);
    await expect(vehicleNotifier.emailHrNew(trip)).resolves.toBeUndefined();
    expect(emailService.sendNotice).toHaveBeenCalledWith("b@asiafnb.com", expect.anything());
    log.mockRestore();
  });
});

describe("request nobody handled yet", () => {
  it("10 minutes before departure: emails every vehicle manager, even those with the site open", async () => {
    const close = openAdmin("hr-a");
    await vehicleNotifier.emailHrPendingSoon(trip);
    expect(emailService.sendNotice).toHaveBeenCalledTimes(2);
    expect(emailService.sendNotice).toHaveBeenCalledWith("b@asiafnb.com", expect.objectContaining({ subject: "[Sắp đến giờ đi] Yêu cầu đặt xe chưa được xử lý - Nguyễn Văn An (10:00 25/11/2026)", heading: "Yêu cầu đặt xe sắp đến giờ đi mà chưa được xử lý" }));
    close();
  });

  it("5 minutes after departure: emails the requester only, without a car row", async () => {
    await vehicleNotifier.emailRequesterPendingOverdue({ ...trip, forOther: true, forOtherName: "Hoàng Thị E", forOtherPhone: "0987654321" } as StoredVehicleBooking);
    expect(emailService.sendNotice).toHaveBeenCalledTimes(1);
    const [to, notice] = jest.mocked(emailService.sendNotice).mock.calls[0]!;
    expect(to).toBe("an@asiafnb.com");
    expect(notice).toMatchObject({ subject: "Yêu cầu đặt xe lúc 10:00 25/11/2026 chưa được HR xử lý", intro: expect.stringContaining("quá giờ đi 5 phút") });
    expect(notice.rows).toEqual([["Đặt giúp cho", "Hoàng Thị E · 0987654321"], ["Mục đích", "Đón/đưa khách"], ["Khách hàng", "Công ty ABC"], ["Giờ đi", "10:00 25/11/2026"], ["Điểm đón", "Văn phòng"], ["Điểm đến", "Sân bay"]]);
  });

  it("the departure reminder says how many minutes are really left", async () => {
    jest.setSystemTime(trip.departAt.getTime() - 7.5 * 60_000);
    await vehicleNotifier.toRequester(trip, "vehicle-reminder");
    expect(notificationRepository.replaceForAccounts).toHaveBeenCalledWith(["u1"], expect.objectContaining({ title: "Chuyến xe khởi hành sau 8 phút" }));
  });

  it("tells the requester on the website to contact HR", async () => {
    await vehicleNotifier.toRequester(trip, "vehicle-pending-overdue");
    expect(notificationRepository.replaceForAccounts).toHaveBeenCalledWith(["u1"], expect.objectContaining({
      type: "vehicle-pending-overdue", title: "Yêu cầu đặt xe của bạn chưa được HR xử lý",
      message: expect.stringContaining("vui lòng liên hệ HR"),
    }));
  });
});

describe("email about an HR change", () => {
  it("passes old and new departure times to the formatted email template", async () => {
    const items = [{ label: "Giờ đi", from: "15:00 04/12/2026", to: "15:00 05/12/2026" }];
    await vehicleNotifier.emailRequesterChange(trip, { at: new Date(), by: { accountId: "h1", name: "HR", email: "hr@asiafnb.com" }, reason: "Đổi lịch", items });
    expect(emailService.sendNotice).toHaveBeenCalledWith(trip.requester.email, expect.objectContaining({ changes: items, rows: expect.arrayContaining([["Lý do", "Đổi lịch"]]) }));
  });
});

describe("emails to the requester about the car", () => {
  const arranged = { ...trip, status: "arranged", vehicleType: "company", driverName: "Anh Tài", driverPlate: "51A-12345", driverPhone: "0901234567" } as unknown as StoredVehicleBooking;
  const by = { accountId: "h1", name: "Chị HR", email: "hr@asiafnb.com" };

  it("arranged: says which car and driver, and lists a change made at the same time", async () => {
    await vehicleNotifier.emailRequesterArranged(arranged, null);
    expect(emailService.sendNotice).toHaveBeenLastCalledWith("an@asiafnb.com", expect.objectContaining({
      heading: "HR đã sắp xếp xe cho chuyến của bạn", changes: [],
      rows: expect.arrayContaining([["Xe", "Xe công ty"], ["Tài xế", "Anh Tài · 51A-12345 · 0901234567"]]),
    }));
    const items = [{ label: "Giờ đi", from: "10:00 25/11/2026", to: "10:30 25/11/2026" }];
    await vehicleNotifier.emailRequesterArranged(arranged, { at: new Date(), by, reason: "Xe 10:30 mới rảnh", items });
    expect(emailService.sendNotice).toHaveBeenLastCalledWith("an@asiafnb.com", expect.objectContaining({
      changes: items, rows: expect.arrayContaining([["Lý do thay đổi", "Xe 10:30 mới rảnh"]]),
    }));
  });

  it("cancelled: gives the reason", async () => {
    const cancelled = { ...arranged, status: "cancelled", cancel: { by, byRequester: false, reason: "Khách dời lịch", at: new Date() } } as unknown as StoredVehicleBooking;
    await vehicleNotifier.emailRequesterCancelled(cancelled);
    expect(emailService.sendNotice).toHaveBeenCalledWith("an@asiafnb.com", expect.objectContaining({
      heading: "Chuyến xe của bạn đã bị hủy", rows: expect.arrayContaining([["Lý do hủy", "Khách dời lịch"]]),
    }));
  });
});

describe("requester whose account was deleted or locked", () => {
  it("gets no web notice and no email any more", async () => {
    jest.mocked(adminAccountRepository.findActiveById).mockResolvedValue(null);
    await vehicleNotifier.toRequester(trip, "vehicle-reminder");
    await vehicleNotifier.emailRequesterPendingOverdue(trip);
    await vehicleNotifier.emailRequesterArranged(trip, null);
    await vehicleNotifier.emailRequesterVehicleChange(trip);
    await vehicleNotifier.emailRequesterCancelled(trip);
    await vehicleNotifier.emailRequesterChange(trip, { at: new Date(), by: { accountId: "h1", name: "HR", email: "hr@asiafnb.com" }, reason: "Đổi giờ", items: [] });
    expect(notificationRepository.insertForAccounts).not.toHaveBeenCalled();
    expect(notificationRepository.replaceForAccounts).not.toHaveBeenCalled();
    expect(emailService.sendNotice).not.toHaveBeenCalled();
  });
});
