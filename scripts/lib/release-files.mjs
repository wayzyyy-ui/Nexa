// Снимок только тех файлов, которые меняет выпуск. Чужие изменения не затираем.
import { existsSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { sha } from "./release-core.mjs";

export const read = path => readFileSync(path, "utf8");
export const json = path => JSON.parse(read(path));
export const hashFile = path => existsSync(path) ? sha(readFileSync(path)) : null;
export function write(path, data) {
  mkdirSync(dirname(path), { recursive: true });
  const temp = path + ".tmp-" + process.pid;
  writeFileSync(temp, data, { flag: "wx" });
  renameSync(temp, path);
}
export const save = (path, data) => write(path, JSON.stringify(data, null, 2) + "\n");

export function snapshot(root, dir, paths) {
  const entries = {};
  for (const name of paths) {
    const file = join(root, name);
    const bytes = existsSync(file) ? readFileSync(file) : null;
    if (bytes) write(join(dir, "before", name), bytes);
    entries[name] = { before: bytes ? sha(bytes) : null };
  }
  save(join(dir, "changes.json"), entries);
  return entries;
}

export function replaceBatch(root, dir, entries, files) {
  for (const [name, data] of Object.entries(files)) {
    if (!entries[name] || hashFile(join(root, name)) !== entries[name].before) throw Error("Файл изменился во время сборки: " + name);
    entries[name].after = data === null ? null : sha(data);
  }
  save(join(dir, "changes.json"), entries);
  for (const [name, data] of Object.entries(files)) {
    if (data === null) unlinkSync(join(root, name));
    else write(join(root, name), data);
  }
}

export function restore(root, dir, allowed) {
  const entries = json(join(dir, "changes.json"));
  const actions = [];
  for (const [name, entry] of Object.entries(entries)) {
    if (!allowed.includes(name)) throw Error("Неизвестный путь в снимке");
    const file = join(root, name);
    const current = hashFile(file);
    if (current === entry.before || !Object.hasOwn(entry, "after")) continue;
    if (current !== entry.after) throw Error("Есть новые правки, автоматический откат остановлен: " + name);
    const backup = join(dir, "before", name);
    if (entry.before !== null && hashFile(backup) !== entry.before) throw Error("Повреждён снимок: " + name);
    actions.push(() => entry.before === null ? unlinkSync(file) : write(file, readFileSync(backup)));
  }
  for (const action of actions) action();
}
