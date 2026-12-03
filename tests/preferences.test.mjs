import test from "node:test";
import assert from "node:assert/strict";
import { isPreferenceKey, restorePreferences } from "../src/lib/preferenceStore.js";

test("копия настроек исключает вход, переписки, геопозицию и содержимое буфера", () => {
  for (const key of ["sb-project-auth-token", "nexa-notes@abc", "nexa-clip-items@abc", "nexa-memory@abc", "nexa-e2e@abc", "nexa-chats@abc", "nexa-devices@abc"]) assert.equal(isPreferenceKey(key), false, key);
  for (const key of ["nexa-theme", "nexa-lite", "nexa-note-prefs", "nexa-clip@abc", "nexa-flow@abc", "nexa-memory-on@abc"]) assert.equal(isPreferenceKey(key), true, key);
});
test("после обновления восстанавливаем только отсутствующие настройки и сохраняем явное выключение", () => {
  const data = new Map([["nexa-theme", "light"], ["nexa-clip@abc", '{"on":false}']]);
  const storage = { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
  restorePreferences(storage, { "nexa-theme": "dark", "nexa-clip@abc": '{"on":true}', "nexa-lite": "off", "nexa-note-prefs": "{}", "sb-token": "secret", "nexa-memory@abc": "private" });
  assert.equal(data.get("nexa-theme"), "light"); assert.equal(data.get("nexa-clip@abc"), '{"on":false}');
  assert.equal(data.get("nexa-lite"), "off"); assert.equal(data.has("sb-token"), false); assert.equal(data.has("nexa-memory@abc"), false);
});
