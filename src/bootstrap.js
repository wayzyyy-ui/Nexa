import { persistNativePreferences } from "./lib/preferenceStore.js";

// Восстанавливаем настройки до чтения темы и создания состояния приложения.
persistNativePreferences().catch(() => {}).then(() => import("./main.jsx"));
