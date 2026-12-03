// Только явно сохранённые входы; этот ключ не входит в резервную копию настроек.
const KEY = "nexa-saved-accounts";
export function readAccounts(storage) {
  try {
    const list = JSON.parse(storage.getItem(KEY) || "[]");
    return Array.isArray(list) ? list.filter((s) => typeof s?.user?.id === "string" && typeof s.access_token === "string" && typeof s.refresh_token === "string").slice(0, 2) : [];
  } catch { return []; }
}
export function saveAccount(storage, session, explicit = false) {
  if (!session?.user?.id || !session.access_token || !session.refresh_token) return;
  const list = readAccounts(storage);
  if (!explicit && !list.length) return;
  const next = list.filter((s) => s.user.id !== session.user.id);
  if (next.length >= 2) return;
  storage.setItem(KEY, JSON.stringify([...next, session]));
}
export function removeAccount(storage, uid) {
  storage.setItem(KEY, JSON.stringify(readAccounts(storage).filter((s) => s.user.id !== uid)));
}
