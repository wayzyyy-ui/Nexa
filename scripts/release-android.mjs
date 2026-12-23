/* Выпуск новой версии Android-приложения одной командой:
     npm run release:android

   Что делает по шагам:
   1) собирает сайт для приложения и копирует его в android/ (build:android);
   2) собирает APK через Gradle: есть android/keystore.properties — подписанный
      release (assembleRelease), нет — debug, как раньше (ключ ~/.android/debug.keystore);
   3) npm run copy:apk — кладёт APK на сайт (public/nexa.apk) и пишет public/version.json
      (версия из Gradle, размер, SHA-256, ключ подписи, «что нового» из release-notes.md);
   4) веб-часть того же выпуска — архив public/ota/web-<версия>.zip и блок web в version.json
      (scripts/web-bundle.mjs) с nativeMin = versionCode этого APK: обновление веб-части без APK
      (npm run release:web) потом пойдёт поверх него.

   Перед выпуском поднимите "version" в package.json (0.9.8 → 0.9.9):
   build.gradle считает из неё versionCode (908 → 909). Флаги --hard / --soft
   передаются в copy:apk (см. там про minVersionCode), --new-key — разрешить смену ключа подписи.
   copy:apk проверяет APK (подпись, версия, debuggable, ключ) и не трогает опубликованный файл, если что-то не так.
   Обновление ставится поверх, только если APK подписан тем же ключом, что установленный. */
import { checkOnce } from "./lib/release-runner.mjs";
import { execSync } from "node:child_process";
import { existsSync } from "node:fs";
import { publishWeb, readVersionJson } from "./web-bundle.mjs";

const root = new URL("..", import.meta.url);
const path = (p) => new URL(p, root).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const run = (cmd, opts = {}) => execSync(cmd, { stdio: "inherit", cwd: path("."), ...opts });

const release = existsSync(path("android/keystore.properties"));
console.log(`\n▶ Выпуск NEXA: ${release ? "подписанный release (android/keystore.properties)" : "debug-сборка (keystore.properties нет) — только для тестирования, не для раздачи людям"}\n`);

// 0) Проверки перед выпуском (scripts/release-check.mjs): SQL, тесты, линтер, уязвимые пакеты, база. Не прошли — выпуск стоп
checkOnce();
if (process.env.NEXA_CANDIDATE && !release) throw Error("Для выпуска нужен подписанный APK.");

// 1) Сайт для приложения → android/
run("npm run build:android");

// 2) APK. Gradle нужна Java: берём ту, что встроена в Android Studio
const env = { ...process.env };
const studioJava = "C:\\Program Files\\Android\\Android Studio\\jbr";
if (!env.JAVA_HOME && existsSync(studioJava)) env.JAVA_HOME = studioJava;
// Явный путь .\gradlew.bat: Windows может не искать программы в текущей папке
const gradlew = process.platform === "win32" ? ".\\gradlew.bat" : "./gradlew";
const tasks = process.env.NEXA_CANDIDATE ? "testReleaseUnitTest assembleRelease" : release ? "assembleRelease" : "assembleDebug";
run(gradlew + " " + tasks, { cwd: path("android"), env });

// 3) APK и version.json → сайт
const pass = ["--hard", "--soft", "--new-key"].filter((f) => process.argv.includes(f)).join(" ");
run(`node scripts/copy-apk.mjs ${release ? "--release" : "--debug"} ${pass}`);

// 4) Веб-часть этого выпуска — из того же dist, что внутри APK
const published = readVersionJson();
publishWeb({
  version: published.version, nativeMin: published.versionCode,
  stop: (msg) => { console.error(`
✖ ${msg}
  APK собран, но архив OTA не готов.
`); throw Error(msg); },
});
