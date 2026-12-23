// Общие правила выпуска. В этом модуле нет обращений к диску и сети.
import { createHash } from "node:crypto";
import { cmpVersion } from "../../src/lib/otaPlan.js";
import { verifyFile } from "./minisign.mjs";

export const sha = bytes => createHash("sha256").update(bytes).digest("hex");
export const metadataPaths = ["package.json", "package-lock.json", "src/version.js",
  "release-notes.md", "src/lib/releaseHistory.js", "CHANGELOG.md"];

export function versionCode(version) {
  if (!/^(0|[1-9]\d{0,5})\.(0|[1-9]\d?)\.(0|[1-9]\d?)$/.test(version)) {
    throw Error("Нужна версия X.Y.Z без ведущих нулей. Для Android Y и Z должны быть меньше 100.");
  }
  const [a, b, c] = version.split(".").map(Number);
  const code = a * 10000 + b * 100 + c;
  if (code > 2100000000 || !code) throw Error("Номер не подходит для Android.");
  return code;
}

export function nextVersion(current, manifest, requested) {
  const versions = [manifest.version, manifest.desktop?.version, manifest.web?.version].filter(Boolean);
  for (const v of [...versions, current]) versionCode(v);
  const last = versions.sort(cmpVersion).at(-1);
  if (!last) throw Error("Отсутствует исходная версия");
  const code = versionCode(last) + 1;
  const candidate = requested || (cmpVersion(current, last) > 0 ? current :
    [Math.floor(code / 10000), Math.floor(code / 100) % 100, code % 100].join("."));
  if (versionCode(candidate) <= manifest.versionCode || cmpVersion(candidate, last) <= 0 ||
      cmpVersion(candidate, current) < 0) throw Error("Номер уже выпускался или меньше текущего.");
  return candidate;
}

// Редактор передаёт один список проверенных изменений. Историю и манифесты отдельно не правим.
export function notesFrom(text, version) {
  const rows = text.split(/\r?\n/).map(s => s.trim()).filter(s => s && !s.startsWith("#"));
  if (rows[0] === "- Обновление " + version) rows.shift();
  if (!rows.length || rows.length > 11 || rows.some(s => !/^- (Добавилось|Улучшилось|Починилось): \S/.test(s))) {
    throw Error("Нужны 1–11 строк «- Добавилось: …», «- Улучшилось: …» или «- Починилось: …».");
  }
  if (new Set(rows).size !== rows.length) throw Error("В описании повторяются пункты.");
  return rows.map(s => s.slice(2));
}

export function metadata(original, version, items) {
  versionCode(version);
  const pkg = JSON.parse(original["package.json"]);
  const lock = JSON.parse(original["package-lock.json"]);
  if (!lock.packages?.[""] || !Array.isArray(items) || !items.length) throw Error("Неполные данные выпуска");
  const src = original["src/version.js"];
  const history = original["src/lib/releaseHistory.js"];
  const anchor = "export const ABOUT_UPDATES = [";
  if (!src.includes('VERSION = "' + pkg.version + '"') || !history.includes(anchor)) throw Error("Проверьте src/version.js и releaseHistory.js");
  if (history.includes('v: "' + version + '"')) throw Error("Для этой версии уже есть запись в истории.");
  lock.version = lock.packages[""].version = version;
  const bullet = items.map(s => "- " + s).join("\n");
  const entry = '\n  {\n    v: "' + version + '",\n    items: [\n' +
    items.map(s => "      " + JSON.stringify(s) + ",").join("\n") + "\n    ],\n  },";
  return {
    "package.json": original["package.json"].replace(/"version":\s*"[^"]+"/, '"version": "' + version + '"'),
    "package-lock.json": JSON.stringify(lock, null, 2) + "\n",
    "src/version.js": src.replace('VERSION = "' + pkg.version + '"', 'VERSION = "' + version + '"'),
    "release-notes.md": "- Обновление " + version + "\n" + bullet + "\n",
    "src/lib/releaseHistory.js": history.replace(anchor, () => anchor + entry),
    "CHANGELOG.md": "## " + version + "\n\n" + bullet + "\n\n" + (original["CHANGELOG.md"] || ""),
  };
}

export function artifactPaths(v) {
  versionCode(v);
  return ["nexa.apk", "ota/web-" + v + ".zip", "nexa-setup.exe", "desktop/latest.json", "version.json"];
}

export function verifyUpdates(read, pubkey, base, expected, previousSigner) {
  const m = JSON.parse(read("version.json"));
  const latest = JSON.parse(read("desktop/latest.json"));
  const pc = latest.platforms?.["windows-x86_64"];
  if (![m.version, m.web?.version, m.desktop?.version, latest.version].every(v => v === expected)
    || m.versionCode !== versionCode(expected) || m.web.nativeMin !== m.versionCode
    || !m.signer || m.signer !== previousSigner || m.minVersionCode > m.versionCode
    || m.web.url !== "/ota/web-" + expected + ".zip" || m.apkUrl !== "/nexa.apk?v=" + m.versionCode
    || m.desktop.exeUrl !== "/nexa-setup.exe?v=" + expected || pc?.url !== base + m.desktop.exeUrl) {
    throw Error("Разошлись версии, адреса или сведения о подписи.");
  }
  const hashes = {};
  for (const [file, info] of [["nexa.apk", m], [m.web.url.slice(1), m.web], ["nexa-setup.exe", m.desktop]]) {
    const bytes = read(file);
    hashes[file] = sha(bytes);
    if (hashes[file] !== info.sha256 || bytes.length !== info.size) throw Error("Не совпали размер или SHA-256 файла " + file);
  }
  const sig = verifyFile(read("nexa-setup.exe"), pc.signature, pubkey);
  if (!sig.ok || sig.fields.version !== expected) throw Error("Не подтверждена подпись обновления Windows.");
  return hashes;
}
