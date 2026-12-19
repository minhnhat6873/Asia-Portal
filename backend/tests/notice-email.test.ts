import path from "node:path";
import nodemailer from "nodemailer";
import { emailService } from "../src/services/notification/email.service";

const sendMail = jest.fn();
beforeEach(() => {
  jest.replaceProperty(process, "env", { ...process.env, SMTP_HOST: "smtp.example.com", SMTP_PORT: "587", SMTP_USER: "sender@example.com", SMTP_PASSWORD: "test-only", SMTP_FROM: "sender@example.com" });
  sendMail.mockReset().mockResolvedValue({ accepted: ["recipient@example.com"], rejected: [] });
  jest.spyOn(nodemailer, "createTransport").mockReturnValue({ sendMail } as never);
});
afterEach(() => jest.restoreAllMocks());

it("strikes through the previous departure and emphasizes the replacement, with a readable plain-text alternative", async () => {
  await emailService.sendNotice("recipient@example.com", {
    subject: "Chuyến xe có thay đổi", heading: "HR đã thay đổi chuyến xe", greeting: "Xin chào An,",
    changes: [{ label: "Giờ đi", from: "15:00 04/12/2026", to: "15:00 05/12/2026" }],
    rows: [["Lý do", "Đổi lịch đón khách"]], footer: "Liên hệ HR nếu cần.",
  });
  const { html, text } = sendMail.mock.calls[0]![0];
  expect(html).toContain('<s style="text-decoration:line-through;color:#71817d;">15:00 04/12/2026</s> → <strong>15:00 05/12/2026</strong>');
  expect(text).toContain("Giờ đi: 15:00 04/12/2026 → 15:00 05/12/2026.");
});

it("escapes change labels and values instead of accepting HTML from trip details", async () => {
  await emailService.sendNotice("recipient@example.com", {
    subject: "Thay đổi", heading: "Thay đổi", greeting: "Xin chào",
    changes: [{ label: "<b>Điểm đón</b>", from: '<img src=x onerror="alert(1)">', to: "Kho A & B" }],
    rows: [], footer: "",
  });
  const { html } = sendMail.mock.calls[0]![0];
  expect(html).toContain("&lt;b&gt;Điểm đón&lt;/b&gt;");
  expect(html).toContain("&lt;img");
  expect(html).toContain("Kho A &amp; B");
  expect(html).not.toContain("<img");
});

it("keeps ordinary notices unchanged when no trip fields changed", async () => {
  await emailService.sendNotice("recipient@example.com", {
    subject: "Lời nhắn", heading: "Lời nhắn", greeting: "Xin chào",
    rows: [["Lời nhắn", "Tài xế sẽ gọi trước"]], footer: "",
  });
  const { html } = sendMail.mock.calls[0]![0];
  expect(html).toContain("Tài xế sẽ gọi trước");
  expect(html).not.toContain("<s ");
});

it("shows an intro paragraph before the rows, escaped, in both versions", async () => {
  await emailService.sendNotice("recipient@example.com", {
    subject: "Chưa xử lý", heading: "Chưa xử lý", greeting: "Xin chào An,", intro: "Chưa có xe <b>nào</b>.",
    rows: [["Giờ đi", "10:00"]], footer: "Liên hệ HR.",
  });
  const { html, text } = sendMail.mock.calls[0]![0];
  expect(html).toContain("Chưa có xe &lt;b&gt;nào&lt;/b&gt;.");
  expect(html.indexOf("Chưa có xe")).toBeLessThan(html.indexOf("Giờ đi"));
  expect(text).toBe("Xin chào An, Chưa có xe <b>nào</b>. Giờ đi: 10:00. Liên hệ HR.");
});

it("the password reset code carries the logo from the backend's own files (also in Docker)", async () => {
  await emailService.sendPasswordResetOtp("recipient@example.com", "123456", "an.nguyen");
  const { html, attachments } = sendMail.mock.calls[0]![0];
  expect(html).toContain('src="cid:asia-fnb-logo"');
  expect(attachments).toEqual([expect.objectContaining({ cid: "asia-fnb-logo", path: path.resolve(process.cwd(), "private-assets", "email-logo.png") })]);
});
