import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "./supabase.js";
import { cleanName, profileName } from "./profile.js";

const EMPTY = { profile: null, rows: [], people: {}, loading: false, error: "", setup: false };
const errorText = (error) => /42P01|PGRST20[025]|42883/.test(error?.code || "")
  ? "Раздел друзей пока недоступен на сервере"
  : error?.code === "23505" ? "Приглашение уже есть — обновите список"
  : /friend_limit/.test(error?.message || "") ? "Достигнут лимит — 200 друзей и приглашений"
  : "Не удалось обновить друзей. Проверьте соединение и попробуйте ещё раз";

export function useFriends(user) {
  const uid = user?.id;
  const [state, setState] = useState(EMPTY);
  const epoch = useRef(0);
  const uidRef = useRef(uid); uidRef.current = uid;
  const refresh = useCallback(async () => {
    if (!uid || !supabase) return;
    const request = ++epoch.current;
    setState((s) => ({ ...(s.owner === uid ? s : EMPTY), owner: uid, loading: true }));
    try {
      const [profile, rows] = await Promise.all([
        supabase.from("friend_profiles").select("user_id,nexa_id,name").eq("user_id", uid).maybeSingle(),
        supabase.from("friendships").select("id,requester,recipient,status,created_at").order("created_at", { ascending: false }),
      ]);
      if (profile.error || rows.error) throw profile.error || rows.error;
      const ids = [...new Set((rows.data || []).map((r) => r.requester === uid ? r.recipient : r.requester))];
      const people = ids.length ? await supabase.from("friend_profiles").select("user_id,nexa_id,name").in("user_id", ids) : { data: [] };
      if (people.error) throw people.error;
      if (uidRef.current !== uid || request !== epoch.current) return;
      setState({ ...EMPTY, owner: uid, profile: profile.data, rows: rows.data || [], people: Object.fromEntries((people.data || []).map((p) => [p.user_id, p])) });
    } catch (error) {
      if (uidRef.current === uid && request === epoch.current) setState((s) => ({ ...s, loading: false, error: errorText(error), setup: /42P01|PGRST20[025]|42883/.test(error?.code || "") }));
    }
  }, [uid]);
  useEffect(() => {
    setState(EMPTY); refresh();
    const visible = () => { if (document.visibilityState === "visible") refresh(); };
    const timer = setInterval(visible, 30000);
    document.addEventListener("visibilitychange", visible);
    window.addEventListener("online", visible);
    return () => { ++epoch.current; clearInterval(timer); document.removeEventListener("visibilitychange", visible); window.removeEventListener("online", visible); };
  }, [refresh]);
  const run = async (operation) => {
    if (!uid || !supabase) return { error: "Войдите в аккаунт NEXA" };
    try {
      const result = await operation();
      if (result.error) throw result.error;
      if (uidRef.current !== uid) return { error: "Аккаунт изменился" };
      await refresh();
      return { ok: true, data: result.data };
    } catch (error) { return { error: errorText(error) }; }
  };
  const register = (name = profileName(user)) => run(() => supabase.from("friend_profiles").upsert({ user_id: uid, name: cleanName(name) || "Пользователь NEXA" }, { onConflict: "user_id" }).select("user_id,nexa_id,name").single());
  const search = async (query) => {
    if (!uid || !supabase || query.trim().length < 3) return { data: [] };
    try {
      const result = await supabase.rpc("nexa_find_friends", { query: query.trim().slice(0, 60) });
      return uidRef.current !== uid ? { data: [] } : result.error ? { error: errorText(result.error) } : result;
    } catch { return { error: "Нет связи — попробуйте ещё раз" }; }
  };
  return { ...(state.owner === uid ? state : EMPTY), uid, refresh, register, search,
    invite: (recipient) => run(() => supabase.from("friendships").insert({ requester: uid, recipient })),
    accept: (id) => run(() => supabase.from("friendships").update({ status: "accepted" }).eq("id", id).select().single()),
    remove: (id) => run(() => supabase.from("friendships").delete().eq("id", id)),
  };
}
