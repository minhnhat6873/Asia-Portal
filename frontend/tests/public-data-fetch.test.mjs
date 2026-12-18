import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";

const moduleUrl = code => `data:text/javascript;base64,${Buffer.from(code).toString("base64")}`;
const compile = source => ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const apiUrl = moduleUrl(compile(await readFile(new URL("../src/services/api.ts", import.meta.url), "utf8")));
async function loadService(name) {
  const source = await readFile(new URL(`../src/services/${name}.service.ts`, import.meta.url), "utf8");
  const js = compile(source).replace('"./api"', JSON.stringify(apiUrl))
    .replace(/import \{ getEmployeeDepartmentLabel \} from "[^\"]+";/, "const getEmployeeDepartmentLabel = value => value;")
    .replace(/import \{ stripHtml \} from "[^\"]+";/, "const stripHtml = value => value;");
  return import(moduleUrl(js));
}
const reply = data => new Response(JSON.stringify({ success: true, data }));

test("employee reads always request the server and errors do not return a cached response", async () => {
  const original = globalThis.fetch;
  try {
    const service = await loadService("employee");
    let calls = 0;
    globalThis.fetch = async (_url, init) => {
      assert.equal(init.cache, "no-store");
      calls++;
      if (calls === 3) return new Response(JSON.stringify({ success: false }), { status: 500 });
      return reply({ items: [{ _id: "e1", name: `Employee ${calls}` }], pagination: { totalPages: 1 } });
    };
    assert.equal((await service.getPublicEmployees({ page: 1 })).items[0].name, "Employee 1");
    assert.equal((await service.getPublicEmployees({ page: 1 })).items[0].name, "Employee 2");
    await assert.rejects(service.getPublicEmployees({ page: 1 }));
    assert.equal(calls, 3);
  } finally { globalThis.fetch = original; }
});

test("media lists and article details request fresh data on every read", async () => {
  const original = globalThis.fetch;
  try {
    const service = await loadService("media");
    let calls = 0;
    globalThis.fetch = async (url, init) => {
      assert.equal(init.cache, "no-store");
      const post = { _id: "p1", title: `Post ${++calls}`, summary: "Summary", publishDate: "2026-12-18", authorDepartment: "IT" };
      return reply(url.endsWith("/p1") ? post : { items: [post], pagination: { totalPages: 1 } });
    };
    assert.equal((await service.getPublicMedia()).items[0].title, "Post 1");
    assert.equal((await service.getPublicMedia()).items[0].title, "Post 2");
    assert.equal((await service.getPublicMediaById("p1")).title, "Post 3");
    assert.equal((await service.getPublicMediaById("p1")).title, "Post 4");
    assert.equal(calls, 4);
  } finally { globalThis.fetch = original; }
});
