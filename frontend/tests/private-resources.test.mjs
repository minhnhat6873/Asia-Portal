import assert from "node:assert/strict";
import { access } from "node:fs/promises";
import test from "node:test";
import nextConfig from "../next.config.ts";

test("old private-document URLs route to authenticated APIs and have no public file copy", async () => {
  const rewrites = await nextConfig.rewrites();
  for (const [source, destination] of [
    ["/Mau_nhap_nhan_vien_AsiaPortal.xlsx", "/admin/resources/employee-template"],
    ["/assets/email-signature/Chu_ky_email_AChau.html", "/user/resources/email-signature"],
  ]) {
    const rule = rewrites.find(rule => rule.source === source);
    assert.ok(rule, `${source} needs an authenticated legacy route`);
    assert.ok(rule.destination.endsWith(destination));
    await assert.rejects(access(new URL(`../public${source}`, import.meta.url)), { code: "ENOENT" });
  }
});
