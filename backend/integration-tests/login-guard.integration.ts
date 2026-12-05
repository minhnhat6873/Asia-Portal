import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";
import mongoose from "mongoose";
import AccountModel from "../src/models/account.model";
import { adminAccountRepository as repository } from "../src/repositories/admin/account.repository";
import { loginGuardService } from "../src/services/admin/login-guard.service";

// Use a disposable database only, never the application's DATABASE/.env.
const now = new Date("2026-12-04T08:00:00Z");
let verifiedTestDatabase = false;

async function account(guard: "null" | "missing" = "null") {
  const result = await AccountModel.collection.insertOne({
    name: "Login guard test", username: "login-guard-test", email: "guard@example.com",
    password: "test-only-hash", role: "user", status: "active", authVersion: 0,
    isDeleted: false, ...(guard === "null" ? { loginGuard: null } : {}),
    createdAt: now, updatedAt: now,
  });
  return result.insertedId;
}

describe("login failure updates on a real MongoDB", () => {
  before(async () => {
    const url = process.env.TEST_DATABASE?.trim();
    if (!url || !new URL(url).pathname.endsWith("_test")) throw new Error("TEST_DATABASE must point to a disposable database ending in _test.");
    await mongoose.connect(url, { serverSelectionTimeoutMS: 5000 });
    verifiedTestDatabase = mongoose.connection.name.endsWith("_test");
    if (!verifiedTestDatabase) throw new Error("Refusing to use a non-test database.");
    await AccountModel.init();
  });
  beforeEach(async () => { await AccountModel.deleteMany({}); });
  after(async () => {
    if (verifiedTestDatabase && mongoose.connection.readyState === 1) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });

  for (const initial of ["null", "missing"] as const) {
    it(`counts the first wrong password when loginGuard is ${initial}`, async () => {
      const id = await account(initial);
      const saved = await repository.addLoginFailure(id, now);
      assert.deepEqual(saved?.loginGuard, { count: 1, level: 0, waitUntil: null, lastFailedAt: now });
      assert.deepEqual(saved?.updatedAt, now);
    });
  }

  it("preserves the round and wait time when incrementing an existing guard", async () => {
    const id = await account();
    const waitUntil = new Date(now.getTime() - 60_000);
    await AccountModel.collection.updateOne({ _id: id }, { $set: { loginGuard: { count: 2, level: 1, waitUntil } } });
    const saved = await repository.addLoginFailure(id, now);
    assert.deepEqual(saved?.loginGuard, { count: 3, level: 1, waitUntil, lastFailedAt: now });
  });

  it("counts again after a successful login clears the guard back to null", async () => {
    const id = await account();
    await repository.addLoginFailure(id, now);
    await repository.clearLoginGuard(id);
    const later = new Date(now.getTime() + 60_000);
    const saved = await repository.addLoginFailure(id, later);
    assert.deepEqual(saved?.loginGuard, { count: 1, level: 0, waitUntil: null, lastFailedAt: later });
  });

  it("does not lose increments when the first failures arrive concurrently", async () => {
    const id = await account();
    const results = await Promise.all(Array.from({ length: 20 }, () => repository.addLoginFailure(id, now)));
    assert.deepEqual(results.map((result) => result!.loginGuard!.count).sort((a, b) => a - b), Array.from({ length: 20 }, (_, index) => index + 1));
    const saved = await AccountModel.findById(id).select("+loginGuard").lean();
    assert.equal(saved?.loginGuard?.count, 20);
  });

  it("returns login errors instead of MongoDB errors and waits ten minutes after five failures", async () => {
    const id = await account();
    const previousTestFlag = process.env.LOGIN_TEST_LOCK_ON_FIRST_FAIL;
    process.env.LOGIN_TEST_LOCK_ON_FIRST_FAIL = "false";
    try {
      for (let i = 0; i < 4; i += 1) {
        await assert.rejects(loginGuardService.recordFailure({ _id: id, status: "active", role: "user" }, now), { statusCode: 401 });
      }
      await assert.rejects(loginGuardService.recordFailure({ _id: id, status: "active", role: "user" }, now), { statusCode: 429 });
      const saved = await AccountModel.findById(id).select("+loginGuard").lean();
      assert.deepEqual(saved?.loginGuard, { count: 0, level: 1, waitUntil: new Date(now.getTime() + 10 * 60_000), lastFailedAt: now });
    } finally {
      if (previousTestFlag === undefined) delete process.env.LOGIN_TEST_LOCK_ON_FIRST_FAIL;
      else process.env.LOGIN_TEST_LOCK_ON_FIRST_FAIL = previousTestFlag;
    }
  });
});
