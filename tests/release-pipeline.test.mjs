import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { artifactPaths, metadata, nextVersion, notesFrom, verifyUpdates, versionCode } from "../scripts/lib/release-core.mjs";
import { replaceBatch, restore, snapshot } from "../scripts/lib/release-files.mjs";

const old = { version: "0.21.0", versionCode: 2100, desktop: { version: "0.21.2" }, web: { version: "0.21.3" } };
test("Общий номер выше установщика, APK и OTA", () => {
  assert.equal(nextVersion("0.21.0", old), "0.21.4");
  assert.equal(nextVersion("0.22.1", old), "0.22.1");
  assert.equal(nextVersion("0.21.0", old, "1.0.0"), "1.0.0");
  assert.equal(nextVersion("0.99.99", { version: "0.99.99", versionCode: 9999 }), "1.0.0");
  assert.equal(versionCode("1.0.0"), 10000);
  assert.throws(() => nextVersion("0.21.0", old, "0.21.3"));
  for (const bad of ["0.0.0", "1.0.100", "0.099.1", "1.100.0", "0.1.1-beta", "../1.0.0", "v2"]) assert.throws(() => versionCode(bad));
});

test("Описание выпуска нельзя случайно перенести из старой версии", () => {
  for (const text of ["", "# пусто", "- Обновление 0.1.0\n- Починилось: баг", "- текст",
    "- Улучшилось: запуск\n- Улучшилось: запуск", Array.from({length: 12}, (_, i) => "- Добавилось: " + i).join("\n")]) {
    assert.throws(() => notesFrom(text, "1.0.0"));
  }
});

test("Один список синхронно меняет обе версии lock, код, историю, changelog и notes", () => {
  const files = {
    "package.json": '{"version":"0.21.0","name":"nexa"}',
    "package-lock.json": '{"version":"0.21.0","packages":{"":{"version":"0.21.0"}}}',
    "src/version.js": 'export const VERSION = "0.21.0";',
    "src/lib/releaseHistory.js": 'export const ABOUT_UPDATES = [{ v: "0.21.0", items: [] }];',
    "CHANGELOG.md": "## 0.21.0",
  };
  const notes = notesFrom('- Обновление 0.22.0\n- Добавилось: "Сегодня" и $&', "0.22.0");
  const changed = metadata(files, "0.22.0", notes);
  assert.equal(JSON.parse(changed["package.json"]).version, "0.22.0");
  const lock = JSON.parse(changed["package-lock.json"]);
  assert.equal(lock.version, lock.packages[""].version);
  assert.equal(lock.version, "0.22.0");
  assert.match(changed["src/version.js"], /0\.22\.0/);
  assert.ok(changed["src/lib/releaseHistory.js"].includes(JSON.stringify(notes[0])));
  assert.ok(changed["CHANGELOG.md"].includes(notes[0]));
  assert.match(changed["CHANGELOG.md"], /0\.21\.0/);
  assert.deepEqual(notesFrom(changed["release-notes.md"], "0.22.0"), notes);
  assert.throws(() => metadata(changed, "0.22.0", notes));
});

test("Откат восстанавливает даже двоичные файлы и останавливается при новых правках", t => {
  const dir = mkdtempSync(join(tmpdir(), "nexa-release-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const files = ["a", "new", "old"];
  writeFileSync(join(dir, "a"), Buffer.from([255,0,1]));
  writeFileSync(join(dir, "old"), "old");
  const backup = join(dir, "backup");
  const items = snapshot(dir, backup, files);
  replaceBatch(dir, backup, items, { a: "after", new: "release", old: null });
  writeFileSync(join(dir, "new"), "пользователь");
  assert.throws(() => restore(dir, backup, files));
  assert.equal(readFileSync(join(dir, "a"), "utf8"), "after");
  writeFileSync(join(dir, "new"), "release");
  restore(dir, backup, files);
  assert.equal(existsSync(join(dir, "new")), false);
  assert.equal(readFileSync(join(dir, "old"), "utf8"), "old");
  assert.deepEqual(readFileSync(join(dir, "a")), Buffer.from([255,0,1]));
  restore(dir, backup, files);
});

test("Манифесты с разными номерами блокируют весь комплект", () => {
  assert.ok(artifactPaths("1.0.0").includes("ota/web-1.0.0.zip"));
  assert.throws(() => verifyUpdates(() => '{"version":"0.9.9"}', "", "", "1.0.0", ""), /Разошлись/);
});
