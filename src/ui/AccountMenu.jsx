import { useEffect, useState } from "react";
import { AuthPanel } from "../screens/auth.jsx";
import { savedAccounts, prepareSecondAccount, switchAccount, forgetAccount } from "../lib/accountSessions.js";
import { signOut, clearLocalAccountData } from "../lib/auth.js";
import { profileName } from "../lib/profile.js";

export function AccountMenu({ user, onClose, onSettings }) {
  const [adding, setAdding] = useState(false), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  useEffect(() => {
    if (adding) return; // На шаге входа возвратом управляет AuthPanel.
    const close = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [adding, onClose]);
  const run = async (fn) => { setBusy(true); setError(""); try { await fn(); } catch(e) { setError(e.message || "Не удалось выполнить действие"); } finally { setBusy(false); } };
  return <div className="nx-account-shade" onClick={onClose}>
    <section className="nx-account-menu nx-scroll" role="dialog" aria-modal="true" aria-label="Аккаунты" onClick={(e) => e.stopPropagation()}>
      <header><h2>{adding ? "Добавить аккаунт" : "Аккаунты"}</h2><button autoFocus onClick={onClose} aria-label="Закрыть">×</button></header>
      {adding ? <AuthPanel onEscape={() => setAdding(false)} /> : <>
        {user && <p>{profileName(user)}<br /><small>{user.email}</small></p>}
        {savedAccounts().filter((s) => s.user.id !== user?.id).map((s) => <button key={s.user.id} disabled={busy} onClick={() => run(async () => { await switchAccount(s.user.id); onClose(); })}>{profileName(s.user)} · {s.user.email}</button>)}
        {!user && !savedAccounts().length && <p>Сохранённых аккаунтов пока нет. Войдите по почте.</p>}
        {user && savedAccounts().length < 2 && <button disabled={busy} onClick={() => run(async () => { await prepareSecondAccount(); setAdding(true); })}>+ Добавить второй аккаунт</button>}
        {user && <><button onClick={onSettings}>Настройки аккаунта</button><button disabled={busy} onClick={() => run(async () => { const result = await signOut(); if (result?.error) throw result.error; forgetAccount(user.id); clearLocalAccountData(user.id); onClose(); })}>Выйти из аккаунта</button></>}
      </>}
      {error && <p role="alert">{error}</p>}
    </section>
  </div>;
}
