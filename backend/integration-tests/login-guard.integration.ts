import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import AccountModel from "../src/models/account.model";
import { adminAccountRepository as repository } from "../src/repositories/admin/account.repository";
import { loginGuardService } from "../src/services/admin/login-guard.service";
import { adminAuthService } from "../src/services/admin/auth.service";
import { userAuthService } from "../src/services/user/auth.service";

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

  it("30 concurrent failures cannot skip either wait or increment the lock version twice", async () => {
    const id = await account();
    let at = now;
    for (const [level, minutes] of [[1, 10], [2, 30]] as const) {
      const results = await Promise.all(Array.from({ length: 30 }, () => repository.addLoginFailure(id, at)));
      assert.equal(results.filter(Boolean).length, 5);
      const saved = await repository.findLoginGuard(id);
      const until = new Date(at.getTime() + minutes * 60_000);
      assert.deepEqual(saved?.loginGuard, {count: 0, level, waitUntil: until, lastFailedAt: at});
      assert.equal(saved?.status, "active");
      assert.equal(await repository.clearLoginGuard(id, at), null, "correct password cannot clear a newly applied wait");
      assert.equal(await repository.addLoginFailure(id, new Date(until.getTime() - 1)), null);
      at = until; // The next round can start exactly at the deadline.
    }
    const results = await Promise.all(Array.from({ length: 30 }, () => repository.addLoginFailure(id, at)));
    assert.equal(results.filter(Boolean).length, 5);
    const saved = await AccountModel.findById(id).select("+loginGuard +authVersion").lean();
    assert.equal(saved?.status, "inactive");
    assert.equal(saved?.lock?.kind, "login-failed");
    assert.equal(saved?.loginGuard, null);
    assert.equal(saved?.authVersion, 1);
    assert.equal(await repository.clearLoginGuard(id, at), null);
  });

  it("resets an old round atomically after 24 hours", async () => {
    const id = await account();
    await AccountModel.collection.updateOne({_id: id}, {$set: {loginGuard: {
      count: 4, level: 2, lastFailedAt: new Date(now.getTime() - 86400001), waitUntil: null,
    }}});
    const saved = await repository.addLoginFailure(id, now);
    assert.deepEqual(saved?.loginGuard, {count: 1, level: 0, waitUntil: null, lastFailedAt: now});
  });

  it("shares one atomic limit between concurrent admin and user logins", async () => {
    const id = await account();
    await AccountModel.collection.updateOne({_id: id}, {$set: {password: await bcrypt.hash("Correct-pass1!", 4)}});
    const results = await Promise.allSettled(Array.from({length: 30}, (_, i) =>
      (i % 2 ? adminAuthService : userAuthService).login({username: "login-guard-test", password: "Wrong-pass1!"}),
    ));
    const codes = results.map(result => {
      assert.equal(result.status, "rejected");
      return (result as PromiseRejectedResult).reason.statusCode;
    });
    assert.equal(codes.filter(code => code === 401).length, 4);
    assert.equal(codes.filter(code => code === 429).length, 26);
    const saved = await repository.findLoginGuard(id);
    assert.equal(saved?.status, "active");
    assert.equal(saved?.loginGuard?.level, 1);
    assert.equal(saved?.loginGuard?.count, 0);
  });

  it("refuses a correct-password check started before another request applied the wait", async () => {
    const id = await account();
    const snapshot = {_id: id, status: "active", password: "test-only-hash", authVersion: 0, loginGuard: null};
    const at = new Date();
    for (let i = 0; i < 5; i++) await repository.addLoginFailure(id, at, snapshot);
    await assert.rejects(loginGuardService.clear(snapshot), {statusCode: 429});
    assert.equal((await repository.findLoginGuard(id))?.loginGuard?.level, 1);
  });

  it("ignores in-flight checks after a password change or session revocation", async () => {
    const id = await account();
    const snapshot = {password: "test-only-hash", authVersion: 0};
    await AccountModel.collection.updateOne({_id: id}, {$set: {password: "new-hash", authVersion: 1}});
    assert.equal(await repository.addLoginFailure(id, now, snapshot), null);
    assert.equal(await repository.clearLoginGuard(id, now, snapshot), null);
    assert.equal(await repository.addLoginFailure(id, now, {password: "new-hash", authVersion: 0}), null);
    assert.equal((await repository.findLoginGuard(id))?.loginGuard, null);
  });

  for (const change of [{status: "pending"}, {status: "inactive"}, {isDeleted: true}]) {
    it("does not change a disabled, pending or deleted account: " + JSON.stringify(change), async () => {
      const id = await account();
      await AccountModel.collection.updateOne({_id: id}, {$set: change});
      assert.equal(await repository.addLoginFailure(id, now), null);
      assert.equal(await repository.clearLoginGuard(id, now), null);
      assert.equal((await repository.findLoginGuard(id))?.loginGuard, null);
    });
  }

  it("returns login errors instead of MongoDB errors and waits ten minutes after five failures", async () => {
    const id = await account();
    for (let i = 0; i < 4; i += 1) {
      await assert.rejects(loginGuardService.recordFailure({ _id: id, status: "active", role: "user" }, now), { statusCode: 401 });
    }
    await assert.rejects(loginGuardService.recordFailure({ _id: id, status: "active", role: "user" }, now), { statusCode: 429 });
    const saved = await AccountModel.findById(id).select("+loginGuard").lean();
    assert.deepEqual(saved?.loginGuard, { count: 0, level: 1, waitUntil: new Date(now.getTime() + 10 * 60_000), lastFailedAt: now });
  });
});
