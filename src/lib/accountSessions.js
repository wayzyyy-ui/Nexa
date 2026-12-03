import { supabase, isolatedAuthClient } from "./supabase.js";
import { flushSharedState } from "./shared.js";
import { readAccounts, saveAccount, removeAccount } from "./accountVault.js";

// Входы сохраняются только после явного «Добавить аккаунт», отдельно от копии настроек.
export const savedAccounts = () => readAccounts(localStorage);
export const rememberAccount = (session, explicit = false) => saveAccount(localStorage, session, explicit);
export const forgetAccount = (uid) => removeAccount(localStorage, uid);
export async function prepareSecondAccount() {
  const { data } = await supabase.auth.getSession();
  rememberAccount(data.session, true);
}
export async function switchAccount(uid) {
  const target = savedAccounts().find((s) => s.user.id === uid);
  if (!target) throw new Error("Войдите в этот аккаунт заново");
  const checker = isolatedAuthClient();
  if (!checker) throw new Error("Вход сейчас недоступен");
  const { data, error } = await checker.auth.refreshSession({ refresh_token: target.refresh_token });
  if (error || data.session?.user?.id !== uid) {
    if (error?.status >= 400 && error.status < 500 && error.status !== 429) forgetAccount(uid);
    throw new Error(error?.status >= 400 && error.status < 500 && error.status !== 429
      ? "Срок входа закончился — добавьте аккаунт заново" : "Не удалось проверить вход. Попробуйте ещё раз");
  }
  rememberAccount(data.session, true);
  window.dispatchEvent(new Event("pagehide")); flushSharedState();
  const result = await supabase.auth.setSession({ access_token: data.session.access_token, refresh_token: data.session.refresh_token });
  if (result.error) throw new Error("Не удалось переключить аккаунт");
}
