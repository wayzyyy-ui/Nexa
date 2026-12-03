import test from "node:test";
import assert from "node:assert/strict";
import { readAccounts, saveAccount, removeAccount } from "../src/lib/accountVault.js";
const session = (id, version = 1) => ({ user: { id }, access_token: `test-access-${id}-${version}`, refresh_token: `test-refresh-${id}-${version}` });
const storage = () => { const data = new Map(); return { getItem: (key) => data.get(key), setItem: (key, value) => data.set(key, value) }; };
test("вход не сохраняется отдельно до явного добавления аккаунта", () => {
  const s = storage(); saveAccount(s, session("A")); assert.deepEqual(readAccounts(s), []);
  saveAccount(s, session("A"), true); saveAccount(s, session("B"));
  assert.deepEqual(readAccounts(s).map((a) => a.user.id), ["A", "B"]);
});
test("обновление ключа не создаёт дубль и не вытесняет второй аккаунт", () => {
  const s = storage(); saveAccount(s, session("A"), true); saveAccount(s, session("B")); saveAccount(s, session("A", 2));
  assert.equal(readAccounts(s).length, 2); assert.equal(readAccounts(s).find((a) => a.user.id === "A").refresh_token, "test-refresh-A-2");
  saveAccount(s, session("C"), true); assert.deepEqual(readAccounts(s).map((a) => a.user.id).sort(), ["A", "B"]);
});
test("выход забывает только выбранный аккаунт", () => {
  const s = storage(); saveAccount(s, session("A"), true); saveAccount(s, session("B")); removeAccount(s, "A");
  assert.deepEqual(readAccounts(s), [session("B")]); removeAccount(s, "B"); saveAccount(s, session("C")); assert.deepEqual(readAccounts(s), []);
});
test("испорченные и неполные записи не становятся вариантами входа", () => {
  assert.deepEqual(readAccounts({ getItem: () => "{" }), []);
  assert.deepEqual(readAccounts({ getItem: () => JSON.stringify([null, {}, { user: { id: "A" }, refresh_token: "test" }, session("B")]) }), [session("B")]);
});
