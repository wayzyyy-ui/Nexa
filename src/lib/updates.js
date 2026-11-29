// Обновление приложения: общий ход установки изнутри (updState / updStart) и APK для сайта
import { useState, useEffect, useSyncExternalStore } from "react";
import { updateCanInstall, updateInstall, updateSigner, updateDownload, updatePending, updateCancel, isNative } from "../native.js";
import { isDesktop } from "./platform.js";
import { desktopUpdateInstall } from "./desktop.js";

export const APK_URL = "/nexa.apk";

/* Обновление для тех, кто скачал APK с сайта.
   Сайт не видит, установлено ли приложение, поэтому запоминаем в браузере,
   какую версию человек скачал. Если на сайте (version.json) версия новее —
   на Главной показываем баннер «Обновить», даже если баннер установки закрыли */
export const INSTALL_DISMISS_KEY = "nexa-install-dismissed"; // баннер установки закрыли крестиком

export const APK_DOWNLOADED_KEY = "nexa-apk-downloaded"; // версия последнего скачанного APK

export const rememberApkDownload = (version) => { try { localStorage.setItem(APK_DOWNLOADED_KEY, version); } catch {} };

// "0.5.6" → 506, как versionCode в Android-сборке
export const versionCode = (v) => { const [a = 0, b = 0, c = 0] = String(v).split(".").map((x) => parseInt(x, 10) || 0); return a * 10000 + b * 100 + c; };

// Есть ли на сайте APK новее скачанного. Возвращает { version } или null
export function useSiteApkUpdate(enabled) {
  const [update, setUpdate] = useState(null);
  useEffect(() => {
    if (!enabled) return;
    let had = null;
    try { had = localStorage.getItem(APK_DOWNLOADED_KEY); } catch {}
    if (!had) return; // APK с этого браузера не качали — предлагать нечего
    fetch(`/version.json?t=${Date.now()}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((v) => { if (v && Number(v.versionCode) > versionCode(had)) setUpdate({ version: v.version }); })
      .catch(() => {});
  }, [enabled]);
  return update;
}

/* Баннер «Доступна новая версия» — только в Android-приложении.
   update = { version, url, required } (см. checkForUpdate в src/native.js) или null.
   Приложение работает, но баннер закрыть нельзя — мягко подталкиваем обновиться.
   Если версия совсем старая (required), вместо него — ForceUpdateScreen */
export const UPDATE_DISMISS_KEY = "nexa-update-dismissed"; // сайт: какую версию уже скрыли
export const PC_DOWNLOADED_KEY = "nexa-pc-downloaded"; // сайт на компьютере: версия скачанного установщика для ПК

/* ═══ ОБНОВЛЕНИЕ ИЗНУТРИ ПРИЛОЖЕНИЯ (только Android, NexaUpdatePlugin) ═══
   Ход один на всё приложение (Главная, Настройки, экран «Обновите»):
   idle → downloading (процент, «Отменить») → проверка размера и SHA-256 →
   needPerm (нет права ставить приложения: экран настроек, после возврата — дальше само) →
   installing (открыто окно Android «Установить?» — тихой установки не бывает).
   error — «Повторить»; signer — новый APK подписан другим ключом: поверх не встанет. */
export let updState = { state: "idle", loaded: 0, total: 0, error: "", version: "" };

export const updSubs = new Set();

export const updSet = (patch) => { updState = { ...updState, ...patch }; updSubs.forEach((f) => f()); };

const subscribe = (f) => { updSubs.add(f); return () => updSubs.delete(f); };
export const useUpdState = () => useSyncExternalStore(subscribe, () => updState);

export async function updProceed() {
  if (!(await updateCanInstall())) { updSet({ state: "needPerm" }); return; }
  try { await updateInstall(); updSet({ state: "installing" }); }
  catch (e) { updSet({ state: "error", error: e?.message || "Не получилось открыть установщик Android" }); }
}

/* Приложение для ПК (desktop/src-tauri/src/updater.rs): скачать → проверить подпись → установщик
   в тихом режиме (окошко с полосой), NEXA закрывается и через несколько секунд открывается новой
   версией сама. Отменить нельзя (файл ~3 МБ, секунды). Ошибка — код из оболочки */
export const DESKTOP_UPDATE_ERRORS = {
  network: "Не скачалось — проверьте интернет и повторите",
  signature: "Файл обновления не прошёл проверку подписи — ставить его нельзя. Повторите позже или скачайте NEXA с сайта",
  not_found: "Файла обновления на сайте пока нет — повторите позже",
  no_update: "На сайте уже другая версия — нажмите «Проверить» в Настройках",
  version_mismatch: "На сайте уже другая версия — нажмите «Проверить» в Настройках",
  not_configured: "Обновление изнутри пока не настроено — скачайте новую версию с сайта",
  failed: "Не получилось установить — повторите или скачайте NEXA с сайта",
};
async function desktopStart(info) {
  if (["downloading", "installing"].includes(updState.state) && updState.version === info.version) return;
  updSet({ state: "downloading", loaded: 0, total: info.size || 0, error: "", version: info.version });
  try {
    await desktopUpdateInstall(info.version, (e) => {
      // Скачано целиком — шкала полная, подпись «Проверяем подпись…»; прошла — NEXA закрывается сама
      if (e?.kind === "progress") updSet({ loaded: e.loaded || 0, total: e.total || info.size || 0 });
      else if (e?.kind === "downloaded") updSet({ loaded: updState.total || updState.loaded, total: updState.total || updState.loaded });
    });
  } catch (e) {
    updSet({ state: "error", error: DESKTOP_UPDATE_ERRORS[String(e)] || DESKTOP_UPDATE_ERRORS.failed });
  }
}

let starting = false;
let cancelGeneration = 0;
export async function updStart(info) {
  if (isDesktop) return desktopStart(info);
  if (starting || updState.state === "downloading" || (updState.state === "installing" && updState.version === info.version)) {
    if (!starting && updState.state === "installing") updProceed(); // «Открыть установщик ещё раз»
    return;
  }
  starting = true;
  const generation = cancelGeneration;
  try {
    if (info.signer) {
      const mine = await updateSigner();
      if (mine && mine !== info.signer) { updSet({ state: "signer", version: info.version }); return; }
    }
    const loaded = await updatePending(info);
    if (generation !== cancelGeneration) return;
    updSet({ state: "downloading", loaded, total: info.size || 0, error: "", version: info.version });
    await updateDownload(info, (loaded, total) => updSet({ loaded, total: total || info.size || 0 }));
  } catch (e) {
    if (e?.code === "cancel") { updSet({ state: "idle" }); return; }
    if (e?.code === "interrupted") { updSet({ state: "paused" }); return; }
    updSet({ state: "error", error: e?.message || "Не скачалось — проверьте интернет и повторите" });
    return;
  } finally { starting = false; }
  await updProceed();
}

export async function cancelApkUpdate(info) {
  cancelGeneration++;
  if (updState.state === "paused") {
    updSet({ state: "idle", loaded: 0 });
  }
  await updateCancel(info.sha256);
}

export function useApkResume(info) {
  const state = useSyncExternalStore(subscribe, () => updState.state);
  useEffect(() => {
    if (!isNative || !info || updState.state !== "idle") return;
    let active = true;
    const generation = cancelGeneration;
    updatePending(info).then((loaded) => {
      if (active && generation === cancelGeneration && loaded > 0 && updState.state === "idle") {
        updSet({ state: "paused", loaded, total: info.size, version: info.version });
        if (navigator.onLine) updStart(info);
      }
    });
    return () => { active = false; };
  }, [info]);
  useEffect(() => {
    if (!isNative || !info || state !== "paused" || updState.version !== info.version) return;
    const retry = () => {
      if (navigator.onLine && !document.hidden && updState.state === "paused") updStart(info);
    };
    window.addEventListener("online", retry);
    document.addEventListener("visibilitychange", retry);
    // Wi-Fi может оставаться подключённым даже при временном обрыве интернета.
    const timer = setInterval(retry, 15000);
    return () => {
      clearInterval(timer);
      window.removeEventListener("online", retry);
      document.removeEventListener("visibilitychange", retry);
    };
  }, [info, state]);
}

// Вернулись из настроек «Установка неизвестных приложений» — продолжаем сами
export const updResume = () => { if (updState.state === "needPerm") updProceed(); };
