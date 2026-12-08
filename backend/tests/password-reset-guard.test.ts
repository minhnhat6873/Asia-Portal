import { passwordResetGuard as guard, waitText } from "../src/services/user/password-reset-guard.service";
import { ResetCodeError } from "../src/utils/otp/reset-privacy";
import { useMemoryResetGuard } from "./helpers/password-reset-guard-memory";

const email = "member@asiafnb.com";
const MINUTE = 60_000, HOUR = 60 * MINUTE;
let memory: ReturnType<typeof useMemoryResetGuard>;
let previousSecret: string | undefined;

beforeEach(() => {
  previousSecret = process.env.OTP_SECRET; process.env.OTP_SECRET = "reset-guard-test-only";
  memory = useMemoryResetGuard();
});
afterEach(() => {
  jest.restoreAllMocks();
  if (previousSecret === undefined) delete process.env.OTP_SECRET; else process.env.OTP_SECRET = previousSecret;
});

/** Asks for codes one after another, each after the 60-second wait. */
async function claimCodes(count: number) {
  for (let i = 0; i < count; i++) {
    await expect(guard.claimCode(email, "admin")).resolves.toMatchObject({ issue: true });
    memory.age(MINUTE);
  }
}

it("the first code is sent: 3 minutes to use it, 60 seconds before another", async () => {
  await expect(guard.claimCode(email, "admin")).resolves.toEqual({ issue: true, expiresInSeconds: 180, resendAfterSeconds: 60 });
  expect([...memory.guards.keys()][0]).not.toContain(email);
});

it("within 60 seconds no new code is sent and the current one stays, with the real times left", async () => {
  await guard.claimCode(email, "admin");
  memory.age(20_000);
  await expect(guard.claimCode(email, "admin")).resolves.toEqual({ issue: false, expiresInSeconds: 160, resendAfterSeconds: 40 });
  expect(memory.guards.values().next().value!.sent).toBe(1);
});

it("at most 5 codes in 2 hours; the 6th is refused with the time left, then it starts over", async () => {
  await claimCodes(5);
  const refused = await guard.claimCode(email, "admin").catch((error) => error);
  expect(refused).toMatchObject({ statusCode: 429 });

  expect(refused.message).toContain("1 giờ 55 phút");
  expect(refused.message).toContain("bộ phận IT");
  memory.age(2 * HOUR);
  await expect(guard.claimCode(email, "admin")).resolves.toMatchObject({ issue: true });
  expect(memory.guards.values().next().value!.sent).toBe(1);
});

it("both portals share the 5 codes of an email", async () => {
  await claimCodes(3);
  await expect(guard.claimCode(email, "user")).resolves.toMatchObject({ issue: true });
  await expect(guard.claimCode(email, "user")).resolves.toMatchObject({ issue: false });
  memory.age(MINUTE);
  await expect(guard.claimCode(email, "user")).resolves.toMatchObject({ issue: true });
  await expect(guard.claimCode(email, "admin")).rejects.toMatchObject({ statusCode: 429 });
});

it("each code has its own 5 entries; a new code starts again from 5", async () => {
  await guard.claimCode(email, "admin");
  let state = await guard.assertCodeOpen(email, "admin");
  await expect(guard.recordWrong(email, "admin", state)).rejects.toMatchObject({ statusCode: 400, message: "Mã xác thực không đúng. Bạn còn 4 lần thử." });
  state = await guard.assertCodeOpen(email, "admin");
  await expect(guard.recordWrong(email, "admin", state)).rejects.toMatchObject({ message: "Mã xác thực không đúng. Bạn còn 3 lần thử." });
  memory.age(MINUTE);
  await guard.claimCode(email, "admin");
  state = await guard.assertCodeOpen(email, "admin");
  await expect(guard.recordWrong(email, "admin", state)).rejects.toMatchObject({ message: "Mã xác thực không đúng. Bạn còn 4 lần thử." });
});

it("20 parallel wrong codes count exactly 5, then the code is cancelled and a new one may be asked for at once", async () => {
  await guard.claimCode(email, "admin");
  const state = await guard.assertCodeOpen(email, "admin");
  const results = await Promise.allSettled(Array.from({ length: 20 }, () => guard.recordWrong(email, "admin", state)));
  expect(results.every((result) => result.status === "rejected" && result.reason instanceof ResetCodeError)).toBe(true);
  expect(memory.only("admin")!.wrong).toBe(5);
  await expect(guard.assertCodeOpen(email, "admin")).rejects.toMatchObject({ statusCode: 410, message: expect.stringContaining("nhập sai 5 lần nên mã này đã bị hủy") });
  // No 60-second wait after a cancelled code.
  await expect(guard.claimCode(email, "admin")).resolves.toMatchObject({ issue: true, resendAfterSeconds: 60 });
});

it("an expired code, or none at all, says so (410)", async () => {
  await expect(guard.assertCodeOpen(email, "admin")).rejects.toMatchObject({ statusCode: 410, message: expect.stringContaining("hết hạn") });
  await guard.claimCode(email, "admin");
  memory.age(3 * MINUTE);
  await expect(guard.assertCodeOpen(email, "admin")).rejects.toMatchObject({ statusCode: 410, message: expect.stringContaining("hết hạn") });
});

it("of 10 parallel requests for a code only one sends it", async () => {
  const results = await Promise.all(Array.from({ length: 10 }, () => guard.claimCode(email, "admin")));
  expect(results.filter((result) => result.issue)).toHaveLength(1);
  expect(memory.guards.values().next().value!.sent).toBe(1);
});

it("a successful reset starts the count over", async () => {
  await claimCodes(5);
  await guard.clear(email);
  await expect(guard.claimCode(email, "admin")).resolves.toMatchObject({ issue: true });
});

it("says the wait in hours and minutes", () => {
  expect(waitText(30_000)).toBe("1 phút");
  expect(waitText(45 * MINUTE)).toBe("45 phút");
  expect(waitText(2 * HOUR)).toBe("2 giờ");
  expect(waitText(HOUR + 5 * MINUTE)).toBe("1 giờ 5 phút");
});
