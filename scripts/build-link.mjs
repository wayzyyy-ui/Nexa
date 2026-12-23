// Экспериментальная страница собирается отдельно от Vite и обновлений приложений.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { serviceUrls } from "./lib/release-config.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const dir = join(root, "dist-link");
mkdirSync(join(dir, "assets"), { recursive: true });
const html = readFileSync(join(root, "link/index.html"), "utf8")
  .replaceAll("{{APP}}", serviceUrls.app).replaceAll("{{UPDATES}}", serviceUrls.updates);
writeFileSync(join(dir, "index.html"), html);
for (const name of ["link.css", "today.png"]) copyFileSync(join(root, "link", name), join(dir, name));
for (const name of ["research-word.svg", "research-fold.svg", "fonts/Manrope-Variable.ttf",
  "fonts/Manrope-OFL.txt", "art/gate-dark.webp", "art/update-stage.webp"]) {
  copyFileSync(join(root, "public", name), join(dir, "assets", name.split("/").pop()));
}
console.log("Локальная сборка NEXA Link —", dir);
