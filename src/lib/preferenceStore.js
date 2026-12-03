// Только настройки: ни входа, ни текстов, ни файлов в эту копию не попадает.
const KEYS = new Set(["nexa-theme", "nexa-enter-sends", "nexa-city", "nexa-note-prefs", "nexa-tilt", "nexa-lite", "nexa-note-widget-hide", "nexa-hist-hidden", "nexa-crash-reports", "nexa-side-min"]);
export const isPreferenceKey = (key) => KEYS.has(key) || /^nexa-(clip|flow|locate|memory-on|settings-at)@[a-zA-Z0-9-]+$/.test(key);

export function restorePreferences(storage, values) {
  for (const [key, value] of Object.entries(values || {})) {
    if (isPreferenceKey(key) && typeof value === "string" && storage.getItem(key) === null) storage.setItem(key, value);
  }
}

let pending = Promise.resolve();
export const flushPreferences = () => pending;

export async function persistNativePreferences() {
  const { Capacitor, registerPlugin } = await import("@capacitor/core");
  if (!Capacitor.isNativePlatform()) return;
  const api = registerPlugin("NexaPreferences");
  try {
    const { values } = await api.read();
    restorePreferences(localStorage, values);
  } catch { return; } // Старый APK ещё не содержит модуль: обычное хранилище продолжает работать.
  const proto = Storage.prototype;
  const set = proto.setItem, remove = proto.removeItem, clear = proto.clear;
  const sync = (key, value) => {
    pending = pending.then(() => api.write({ key, value })).catch(() => {});
  };
  proto.setItem = function (key, value) {
    set.call(this, key, value);
    if (this === localStorage && isPreferenceKey(String(key))) sync(String(key), String(value));
  };
  proto.removeItem = function (key) {
    remove.call(this, key);
    if (this === localStorage && isPreferenceKey(String(key))) sync(String(key), null);
  };
  proto.clear = function () {
    const keys = this === localStorage ? Object.keys(this).filter(isPreferenceKey) : [];
    clear.call(this);
    keys.forEach((key) => sync(key, null));
  };
  Object.keys(localStorage).filter(isPreferenceKey).forEach((key) => sync(key, localStorage.getItem(key)));
}
