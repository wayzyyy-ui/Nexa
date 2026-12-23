import test from "node:test";
import assert from "node:assert/strict";
import { dbTestPassed } from "../scripts/lib/db-test-result.mjs";

test("база: каждый формат полного успешного отчёта принимается", () => {
  for (const out of ["[new] пройдено 33, не пройдено 0", "[migrate] пройдено 30, не пройдено 0", "✔ notes.sql: 25 проверок прошло, 0 не прошло", "27 из 27", "Друзья: 34 проверок пройдено"]) {
    assert.equal(dbTestPassed({ code: 0, out }), true, out);
  }
});

test("база: сброшенный код ошибки без итога не пропускает выпуск", () => {
  assert.equal(dbTestPassed({ code: 0, out: "Postgres ready", err: "error: inconsistent types deduced for parameter $2" }), false);
  assert.equal(dbTestPassed({ code: 0, out: "" }), false);
});

test("база: ошибка, обрыв и неполный набор останавливают выпуск", () => {
  for (const r of [{code: 1, out: "27 из 27"}, {code: null, out: "27 из 27"}, {code: 0, out: "26 из 27"}, {code: 0, out: "[new] пройдено 32, не пройдено 1"}, {code: 0, out: "✘ чужой файл доступен\n27 из 27"}]) assert.equal(dbTestPassed(r), false);
});
