// npm run release -- plan | prepare [X.Y.Z] | status | verify | rollback X.Y.Z | publish X.Y.Z | live X.Y.Z
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { homedir } from "node:os";
import { join, relative } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { artifactPaths, metadata, metadataPaths, nextVersion, notesFrom, sha, verifyUpdates, versionCode } from "./lib/release-core.mjs";
import { hashFile, json, read, replaceBatch, restore, save, snapshot, write } from "./lib/release-files.mjs";
import { checkOnce, root } from "./lib/release-runner.mjs";
import { serviceUrls } from "./lib/release-config.mjs";
import { filesOf, makeZip } from "./lib/zip.mjs";

process.chdir(root);
delete process.env.NEXA_CANDIDATE;
const home = join(root, ".releases.local");
const latest = join(home, "last.json");
const lock = join(home, "running");
const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
const conf = json("desktop/src-tauri/tauri.conf.json");
const manifest = () => json("public/version.json");
const pubkey = conf.plugins.updater.pubkey;
const otaName = /^web-\d+\.\d+\.\d+\.zip$/;
const older = () => readdirSync("public/ota").filter(f => otaName.test(f)).map(f => "public/ota/" + f);
const targets = v => [...metadataPaths, ...artifactPaths(v).map(f => "public/" + f), ...older()];
const versionMark = v => 'name="nexa-version" content="' + v + '"';
const signing = () => ({
  windows: Boolean(process.env.TAURI_SIGNING_PRIVATE_KEY ||
    existsSync(process.env.TAURI_SIGNING_PRIVATE_KEY_PATH || join(homedir(), ".tauri/nexa-updater.key"))),
  android: existsSync("android/keystore.properties") && existsSync("android/app/google-services.json"),
});
const readPublic = name => readFileSync(join(root, "public", name));
const readStatus = v => json(join(home, v, "status.json"));
const fail = msg => { throw Error(msg); };

function report(state) {
  const dir = join(home, state.version);
  state.updated = new Date().toISOString();
  save(join(dir, "status.json"), state);
  save(latest, { version: state.version });
  const lines = ["# NEXA " + state.version, "", "Общие проверки — " + state.checks,
    "Отправка — " + state.delivery, "", "| Цель | Сборка и проверки | Публикация | Файлы |",
    "| --- | --- | --- | --- |", ...Object.entries(state.platforms).map(([name, p]) =>
      "| " + [name, p.result, p.live, p.files.join(", ") || "—"].join(" | ") + " |"),
    "", "Каталог — " + dir, "", ...state.todo.map(t => "- " + t),
    "", "Предыдущая версия — " + state.previous + ", исходный коммит " + state.base + ".",
    "До коммита — npm run release -- rollback " + state.version + ".",
    "После публикации — вернуть стабильный деплой сайта и выпустить исправление с большим номером. См. docs/releases.md."];
  write(join(dir, "report.md"), lines.join("\n") + "\n");
  console.log(lines.join("\n"));
}

// Учитываем изменения без коммита, включая новые исходники. Секреты и сборочные каталоги git исключает.
function fingerprint() {
  const names = git("ls-files", "-z", "--cached", "--others", "--exclude-standard").split("\0").filter(Boolean);
  names.push(".env", ".env.local", ".env.production.local", ".env.android.local", ".env.desktop.local", "android/app/google-services.json");
  return sha(JSON.stringify(names.filter(f => existsSync(f)).sort().map(f => [f, hashFile(f)])));
}

function assertLocal(state) {
  const v = state.version;
  if (!state.ready || fingerprint() !== state.fingerprint) fail("Нет готового выпуска или изменились исходники. Сверьте статус и повторите подготовку.");
  verifyUpdates(readPublic, pubkey, serviceUrls.updates, v, state.signer);
  for (const [file, hash] of Object.entries(state.hashes)) {
    if (hashFile(join(home, v, file)) !== hash) fail("Изменён артефакт " + file);
  }
  for (const file of artifactPaths(v)) {
    if (hashFile("public/" + file) !== state.hashes["updates/" + file]) fail("Файл public отличается от проверенного: " + file);
  }
}

async function buildSite(dir, version) {
  const { build } = await import("vite");
  const { checkZip } = await import("./web-bundle.mjs");
  const site = join(dir, "site");
  await build({ configLoader: "runner", logLevel: "error", build: { outDir: site, copyPublicDir: false, emptyOutDir: true } });
  if (!read(join(site, "index.html")).includes(versionMark(version))) fail("Неверная версия сайта");
  cpSync("public", site, { recursive: true,
    filter: path => !/^(?:nexa\.apk|nexa-setup\.exe|version\.json|ota|desktop)$/.test(relative("public", path)) });
  const issues = checkZip(makeZip(filesOf(site)));
  if (issues.length) fail("Проверка сайта: " + issues.join(", "));
  cpSync(join(dir, "updates"), site, { recursive: true });
}

// При повторе с тем же кодом проверяем APK заново, сохраняя уже собранный архив.
async function resumeAndroid(dir, v, inputs) {
  const cache = join(dir, "android.json");
  if (!existsSync(cache)) return false;
  const previous = json(cache);
  const zip = join(dir, "updates/ota/web-" + v + ".zip");
  const apk = "android/app/build/outputs/apk/release/app-release.apk";
  if (previous.inputs !== inputs || previous.web.version !== v ||
      !existsSync(apk) || hashFile(apk) !== previous.apk || hashFile(zip) !== previous.web.sha256) return false;
  const { checkZip } = await import("./web-bundle.mjs");
  if (checkZip(readFileSync(zip)).length) return false;
  execFileSync(process.execPath, ["scripts/copy-apk.mjs", "--release"], { stdio: "inherit" });
  const path = join(dir, "updates/version.json");
  save(path, { ...json(path), web: previous.web });
  return true;
}

async function prepare(v) {
  const dir = join(home, v);
  const old = manifest();
  const draft = join(home, v + ".md");
  if (existsSync(join(dir, "status.json"))) {
    const prior = readStatus(v);
    if (prior.ready && prior.delivery !== "отменено") { assertLocal(prior); report(prior); return; }
    if (prior.recovery) fail("Сначала восстановите прерванный выпуск командой rollback.");
  }
  nextVersion(json("package.json").version, old, v);
  if (git("tag", "--list", "v" + v)) fail("Тег уже существует");
  const keys = signing();
  const state = {
    version: v, base: git("rev-parse", "HEAD"), previous: old.version, signer: old.signer,
    checks: "не запускались", ready: false, delivery: "не отправлено", todo: [], hashes: {},
    platforms: Object.fromEntries(["web", "windows", "android"].map(name =>
      [name, { result: "не собрано", live: "не опубликовано", files: [] }])),
  };
  if (!keys.windows) state.todo.push("Нужен существующий ключ Tauri — TAURI_SIGNING_PRIVATE_KEY_PATH.");
  if (!keys.android) state.todo.push("Проверьте keystore.properties и google-services.json для Android.");
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) state.todo.push("Облачная схема Supabase не проверена. Перед публикацией проверьте новые миграции, если они есть.");
  const allowed = targets(v);
  try {
    const text = read(existsSync(draft) ? draft : "release-notes.md");
    if (!existsSync(draft) && !text.split(/\r?\n/).includes("- Обновление " + v)) fail("Запишите изменения текущего выпуска в " + draft);
    const items = notesFrom(text, v);
    if (old.signer == null) fail("Отсутствует отпечаток ключа предыдущей версии APK.");
    const original = Object.fromEntries(metadataPaths.map(f => [f, existsSync(f) ? read(f) : null]));
    const edited = metadata(original, v, items);
    write(join(dir, "notes.md"), edited["release-notes.md"]);
    const entries = snapshot(root, dir, allowed);
    state.recovery = true;
    save(join(dir, "status.json"), state);
    save(latest, { version: v });
    replaceBatch(root, dir, entries, edited);
    process.env.NEXA_CANDIDATE = v;
    const updates = join(dir, "updates");
    for (const f of new Set([...artifactPaths(old.web.version), ...older().map(x => x.slice(7))])) {
      write(join(updates, f), readPublic(f));
    }
    const inputs = fingerprint();
    state.checks = "не пройдены";
    checkOnce(true);
    state.cloudChecked = Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY);
    state.checks = "пройдены — SQL, тесты, линтер, npm audit, локальная база, cargo audit";
    async function run(name, enabled, task, files, success) {
      const row = state.platforms[name];
      if (!enabled) { row.result = "нет настроек подписи"; return; }
      try {
        await task();
        for (const file of files) {
          const hash = hashFile(join(dir, file));
          if (!hash) fail("Нет файла " + file);
          state.hashes[file] = hash;
        }
        row.result = success;
        row.files = files;
      } catch (error) {
        row.result = "ошибка";
        state.todo.push("Повторить " + name + " после исправления ошибки сборки.");
        console.error(name, error.message.split("\n")[0]);
      }
    }
    await run("android", keys.android, async () => {
      state.reusedAndroid = await resumeAndroid(dir, v, inputs);
      if (!state.reusedAndroid) await import("./release-android.mjs");
      const apk = json(join(updates, "version.json"));
      if (apk.version !== v || apk.signer !== old.signer || apk.web.version !== v) fail("Проверьте версию APK и OTA");
      save(join(dir, "android.json"), { inputs, apk: apk.sha256, web: apk.web });
    }, ["updates/nexa.apk", "updates/ota/web-" + v + ".zip"], "APK и OTA, тесты Gradle, подпись, версия и SHA-256");
    if (state.reusedAndroid && state.platforms.android.files.length) state.platforms.android.result += " · повторная проверка без пересборки";
    await run("windows", keys.windows, async () => {
      execFileSync("cargo", ["test", "--locked", "--manifest-path", "desktop/src-tauri/Cargo.toml"], { stdio: "inherit" });
      await import("./release-desktop.mjs");
      const desktop = json(join(updates, "desktop/latest.json"));
      write(join(updates, "nexa-setup.exe.sig"), desktop.platforms["windows-x86_64"].signature + "\n");
    }, ["updates/nexa-setup.exe", "updates/nexa-setup.exe.sig", "updates/desktop/latest.json"], "NSIS, тесты Rust, подпись обновления и SHA-256");
    await run("web", true, async () => {
      await buildSite(dir, v);
      write(join(dir, "web.zip"), makeZip(filesOf(join(dir, "site"))));
    }, ["site/index.html", "web.zip"], "Vite, проверены версия и содержимое");
    if (Object.values(state.platforms).some(row => !row.files.length)) fail("Не все цели готовы. Публикация заблокирована.");
    if (fingerprint() !== inputs) fail("Изменения во время сборки. Проверьте git diff и повторите выпуск.");
    const get = file => readFileSync(join(updates, file));
    verifyUpdates(get, pubkey, serviceUrls.updates, v, old.signer);
    const staged = json(join(updates, "version.json"));
    const notes = ["Обновление " + v, ...items];
    if ([staged, staged.web, staged.desktop].some(x => JSON.stringify(x.notes) !== JSON.stringify(notes))) fail("Не совпадают описания версий");
    state.hashes["updates/version.json"] = sha(get("version.json"));
    state.hashes["notes.md"] = hashFile(join(dir, "notes.md"));
    save(join(dir, "sha256.json"), state.hashes);
    const outputs = Object.fromEntries(artifactPaths(v).map(f => ["public/" + f, get(f)]));
    for (const path of older()) if (!existsSync(join(dir, "updates", path.slice(7)))) outputs[path] = null;
    replaceBatch(root, dir, entries, outputs);
    state.fingerprint = fingerprint();
    state.ready = true;
    state.todo.push("Готово к команде «публикуй " + v + "».");
  } catch (error) {
    state.todo.push(error.message.split("\n")[0]);
    if (state.recovery) {
      try { restore(root, dir, allowed); state.recovery = false; }
      catch (e) { state.todo.push(e.message); throw e; }
    }
    throw error;
  } finally {
    if (state.ready) state.recovery = false;
    report(state);
  }
}

// Полная публикация — только из чистого main с проверенными файлами и обычной историей.
function publish(state) {
  assertLocal(state);
  if (git("branch", "--show-current") !== "main") fail("Публикация возможна только из main.");
  const tag = "v" + state.version;
  if (git("diff", "--name-only", state.base, "--", "supabase/*.sql") && !state.cloudChecked) {
    fail("Нужна проверка миграций облачной базы до публикации.");
  }
  if (git("rev-parse", "HEAD") === state.base) {
    // Агент просматривает diff и добавляет согласованные пути явно. git add -A здесь не используется.
    if (!git("diff", "--cached", "--name-only") || git("diff", "--name-only") ||
        git("ls-files", "--others", "--exclude-standard")) fail("Сначала сверьте и добавьте в индекс только файлы проверенного выпуска.");
    if (git("tag", "--list", tag)) fail("Тег уже существует");
    git("commit", "-m", "Версия " + state.version);
  }
  if (git("status", "--porcelain")) fail("После коммита остались изменения.");
  assertLocal(state);
  const commit = git("rev-parse", "HEAD");
  if (commit === state.base || git("rev-parse", "HEAD^") !== state.base) fail("Ожидался один релизный коммит поверх исходного.");
  if (git("tag", "--list", tag)) {
    if (git("rev-list", "-n", "1", tag) !== commit) fail("Тег указывает на другой коммит.");
  } else git("tag", "-a", tag, "-F", join(home, state.version, "notes.md"), commit);
  state.delivery = "проверить отправку Git и состояние Vercel";
  report(state);
  git("push", "--atomic", "origin", "HEAD:refs/heads/main", "refs/tags/" + tag);
  state.delivery = "коммит и тег отправлены, ожидается подтверждение Vercel";
  state.todo = ["Дождаться проверки опубликованных файлов."];
  for (const p of Object.values(state.platforms)) p.live = "ожидает проверки";
  report(state);
}

async function live(state, attempts = 1) {
  const { version, hashes } = state;
  if (!state.ready) fail("Нет проверенного комплекта файлов");
  for (const p of Object.values(state.platforms)) p.live = "ожидает проверки";
  const get = async (url) => {
    const r = await fetch(url, { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(30000) });
    if (!r.ok) fail("HTTP " + r.status);
    return Buffer.from(await r.arrayBuffer());
  };
  for (let i = 0; i < attempts; i++) {
    if (i) await wait(10000);
    try {
      const html = await get(serviceUrls.app + "/");
      if (html.toString().includes(versionMark(version))) state.platforms.web.live = "подтверждено";
      const m = await get(serviceUrls.updates + "/version.json");
      if (sha(m) !== hashes["updates/version.json"]) continue;
      const check = async (name, urls) => {
        if (state.platforms[name].live === "подтверждено") return;
        for (const url of urls) {
          const buf = await get(serviceUrls.updates + url);
          if (sha(buf) !== hashes["updates" + url.split("?")[0]]) fail("SHA-256 " + name);
        }
        state.platforms[name].live = "подтверждено";
      };
      const info = JSON.parse(m);
      await Promise.allSettled([check("android", [info.apkUrl, info.web.url]),
        check("windows", ["/desktop/latest.json", info.desktop.exeUrl])]);
      if (Object.values(state.platforms).every(p => p.live === "подтверждено")) {
        state.delivery = "публикация подтверждена по HTTPS";
        state.todo = [];
        report(state);
        return;
      }
    } catch { /* Во время переключения Vercel прежний деплой может быть ещё доступен. */ }
  }
  state.delivery = "публикация не подтверждена";
  state.todo = ["Сверить деплой Vercel и повторить npm run release -- live " + version];
  for (const p of Object.values(state.platforms)) if (p.live !== "подтверждено") p.live = "не подтверждено";
  report(state);
  fail("Публикация не подтверждена для всех целей.");
}

async function main() {
  const [action = "plan", requested, ...extra] = process.argv.slice(2);
  if (extra.length) fail("Лишние параметры. Обход проверок запрещён.");
  if (requested) versionCode(requested);
  const pkg = json("package.json");
  if (action === "plan") {
    console.log({ current: pkg.version, next: nextVersion(pkg.version, manifest(), requested), keys: signing(),
      cloudCheck: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY), urls: serviceUrls,
      draft: join(home, nextVersion(pkg.version, manifest(), requested) + ".md"), folder: home });
    return;
  }
  if (action === "status") {
    if (!requested && !existsSync(latest)) return console.log("Общих запусков пока не было.");
    const state = readStatus(requested || json(latest).version);
    console.log(JSON.stringify(state, null, 2));
    return;
  }
  if (action === "verify") {
    const { checkZip } = await import("./web-bundle.mjs");
    const m = manifest();
    const hashes = verifyUpdates(readPublic, pubkey, serviceUrls.updates, requested || pkg.version, m.signer);
    const issues = checkZip(readPublic(m.web.url.slice(1)));
    if (issues.length) fail(issues.join(", "));
    console.log("Проверены локальные SHA-256, манифесты, OTA и подпись обновления ПК.", hashes);
    return;
  }
  if (!["prepare", "rollback", "publish", "live"].includes(action)) fail("Неизвестная команда выпуска");
  if (!requested && action !== "prepare") fail("Укажите точную версию");
  mkdirSync(home, { recursive: true });
  try { mkdirSync(lock); } catch { fail("Проверьте активный выпуск или прерванный запуск в " + lock); }
  try {
    if (action === "prepare") {
      const pending = existsSync(latest) && readStatus(json(latest).version);
      if (pending?.recovery) fail("Сначала восстановите прерванный выпуск.");
      if (pending?.ready && pending.delivery === "не отправлено" && pending.base === git("rev-parse", "HEAD")) {
        if (requested && requested !== pending.version) fail("Есть неподтверждённый выпуск. Сначала завершите его или откатите.");
        assertLocal(pending);
        return report(pending);
      }
      return await prepare(requested || nextVersion(pkg.version, manifest()));
    }
    const state = readStatus(requested);
    if (state.version !== requested) fail("Повреждён отчёт.");
    if (action === "rollback") {
      if (git("rev-parse", "HEAD") !== state.base || state.delivery !== "не отправлено") fail("После коммита используйте план восстановления из docs/releases.md.");
      const dir = join(home, requested);
      if (!state.ready && !state.recovery) fail("Нет незавершённых изменений для отката.");
      const oldNames = Object.keys(json(join(dir, "changes.json"))).filter(f => /^public\/ota\/web-\d+\.\d+\.\d+\.zip$/.test(f));
      restore(root, dir, [...targets(requested), ...oldNames]);
      state.delivery = "отменено";
      state.ready = state.recovery = false;
      state.todo = [];
      return report(state);
    }
    if (action === "publish") publish(state);
    else if (state.delivery === "не отправлено" && git("rev-parse", "HEAD") === state.base) fail("Выпуск ещё не отправлен.");
    await live(state, action === "publish" ? 18 : 1);
  } finally { rmdirSync(lock); }
}

main().catch(error => { console.error("Выпуск остановлен.", error.message.split("\n")[0]); process.exitCode = 1; });
