import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { versionCode } from "./release-core.mjs";

export const root = fileURLToPath(new URL("../../", import.meta.url));
// Обновления общего выпуска храним отдельно до проверки всех трёх целей.
export function updateFile(name) {
  const v = process.env.NEXA_CANDIDATE;
  if (!v) return join(root, "public", name);
  versionCode(v);
  return join(root, ".releases.local", v, "updates", name);
}

// Результат живёт только до завершения одного запуска. Отдельные команды проверяют заново.
let checked = false;
let rustChecked = false;
export function checkOnce(desktop = false) {
  if (checked && (!desktop || rustChecked)) return;
  const flags = ["--skip-audit", "--skip-db"].filter(f => process.argv.includes(f));
  if (desktop) flags.push("--desktop");
  execFileSync(process.execPath, ["scripts/release-check.mjs", ...flags], { cwd: root, stdio: "inherit" });
  checked = true;
  rustChecked = desktop;
}
