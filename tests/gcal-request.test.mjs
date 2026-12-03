import test from "node:test";
import assert from "node:assert/strict";
import { calendarRequest } from "../src/lib/gcalRequest.js";
import { userFrom } from "../api/_lib/extauth.js";

const session = (token, uid = "owner") => ({ data: { session: { access_token: token, user: { id: uid } } } });
test("календарь повторяет 401 с обновлённым входом один раз", async () => {
  const headers = [];
  const r = await calendarRequest({ getSession: async () => session("old"), refreshSession: async () => session("new") }, "/calendar", { action: "start" }, async (_, options) => {
    headers.push(options.headers.Authorization);
    return { status: headers.length === 1 ? 401 : 200, json: async () => ({ url: "https://example.test/consent" }) };
  });
  assert.equal(r.code, 200); assert.deepEqual(headers, ["Bearer old", "Bearer new"]);
});
test("календарь не повторяет запрос от другого аккаунта", async () => {
  let count = 0;
  const r = await calendarRequest({ getSession: async () => session("old"), refreshSession: async () => session("new", "other") }, "/calendar", {}, async () => { count++; return { status: 401, json: async () => ({}) }; });
  assert.equal(r.code, 401); assert.equal(count, 1);
});
test("без входа и при 503 нет бесконечного обновления сессии", async () => {
  assert.equal((await calendarRequest(null, "/calendar", {})).code, 401);
  const r = await calendarRequest({ getSession: async () => session("valid"), refreshSession: async () => assert.fail("не нужно") }, "/calendar", {}, async () => ({ status: 503, json: async () => ({ reason: "not_configured" }) }));
  assert.equal(r.code, 503);
});
test("фото профиля в JWT не мешает серверной проверке входа", async () => {
  const token = "a".repeat(13000);
  assert.deepEqual(await userFrom({ headers: { authorization: `Bearer ${token}` } }, { auth: { getUser: async (actual) => { assert.equal(actual, token); return { data: { user: { id: "owner" } } }; } } }), { id: "owner" });
  assert.equal(await userFrom({ headers: { authorization: "a".repeat(32769) } }, { auth: { getUser: () => assert.fail("слишком большой токен") } }), null);
});
