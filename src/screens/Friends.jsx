import { useRef, useState } from "react";
import { MediaTitle } from "../ui/layout.jsx";
import { C } from "../ui/theme.js";
import { Icon } from "../ui/icons.jsx";
import { clipboardWrite } from "../native.js";
import { FriendFiles } from "./FriendFiles.jsx";

export function FriendsCard({ friends, onOpen }) {
  const [query, setQuery] = useState("");
  const accepted = friends.rows.filter((r) => r.status === "accepted");
  const incoming = friends.rows.filter((r) => r.status === "pending" && r.recipient === friends.uid);
  return <section className="nx-friends-card">
    <header><h2>Друзья</h2><button onClick={() => onOpen("")}>Открыть →</button></header>
    <form className="nx-friends-search" onSubmit={(e) => { e.preventDefault(); onOpen(query); }}>
      <input aria-label="Найти друга" placeholder="Имя или NEXA ID" value={query} maxLength={60} onChange={(e) => setQuery(e.target.value)} /><button>Найти</button>
    </form>
    {friends.error ? <p role="status">{friends.error}</p> : accepted.length ? <div className="nx-friends-preview">
      {accepted.slice(0, 3).map((r) => <button key={r.id} onClick={() => onOpen("")}>{Icon.user({ c: C.mint, s: 24 })} {friends.people[r.requester === friends.uid ? r.recipient : r.requester]?.name || "Пользователь NEXA"}</button>)}
    </div> : <div className="nx-friends-empty"><div>{Icon.friends({ c: C.mint, s: 42 })}</div><h3>Вместе удобнее</h3><p>Пригласите друзей в NEXA,<br />чтобы оставаться на связи.</p></div>}
    {incoming.length > 0 && <button className="nx-friends-incoming" onClick={() => onOpen("")}>Приглашения: {incoming.length}</button>}
    <button className="nx-primary nx-friends-invite" onClick={() => onOpen("")}>+ Пригласить друга</button>
  </section>;
}

export function ScreenFriends({ friends, initialQuery = "", name = "", files = [], onFiles, onUploadFiles, initialRecipient = null }) {
  const [recipient, setRecipient] = useState(initialRecipient);
  const [query, setQuery] = useState(initialQuery);
  const [displayName, setDisplayName] = useState(name);
  const [results, setResults] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [confirm, setConfirm] = useState(null);
  const request = useRef(0);
  const act = async (fn, success) => {
    setBusy(true); setMessage("");
    try { const r = await fn(); setMessage(r?.error || success); } finally { setBusy(false); }
  };
  const find = async (e) => {
    e.preventDefault(); const id = ++request.current;
    setBusy(true); setMessage("");
    const r = await friends.search(query);
    if (id !== request.current) return;
    setResults(r.data || []); setMessage(r.error || ""); setBusy(false);
  };
  const other = (r) => friends.people[r.requester === friends.uid ? r.recipient : r.requester];
  const incoming = friends.rows.filter((r) => r.status === "pending" && r.recipient === friends.uid);
  const outgoing = friends.rows.filter((r) => r.status === "pending" && r.requester === friends.uid);
  const accepted = friends.rows.filter((r) => r.status === "accepted");
  const row = (r) => <div className="nx-friend-row" key={r.id}>
    <div>{Icon.user({ c: C.mint, s: 24 })}<span><strong>{other(r)?.name || "Пользователь NEXA"}</strong><small>{other(r)?.nexa_id}</small></span></div>
    <div className="nx-friend-actions">
      {r.status === "accepted" && <button disabled={busy} onClick={() => { setRecipient(r.requester === friends.uid ? r.recipient : r.requester); document.querySelector(".nx-friend-files")?.scrollIntoView({ block: "start" }); }}>Отправить файл</button>}
      {r.status === "pending" && r.recipient === friends.uid && <button disabled={busy} onClick={() => act(() => friends.accept(r.id), "Приглашение принято")}>Принять</button>}
      <button disabled={busy} onClick={() => {
        if (r.status === "accepted" && confirm !== r.id) { setConfirm(r.id); return; }
        setConfirm(null); act(() => friends.remove(r.id), r.status === "accepted" ? "Друг удалён из списка" : "Приглашение отменено");
      }}>{r.status === "accepted" ? confirm === r.id ? "Да, удалить" : "Удалить" : r.recipient === friends.uid ? "Отклонить" : "Отменить"}</button>
      {confirm === r.id && <button onClick={() => setConfirm(null)}>Оставить</button>}
    </div>
  </div>;
  return <div className="ng-screen nx-friends-screen">
    <MediaTitle title="Друзья" subtitle="Находите друг друга и оставайтесь на связи." />
    {friends.profile && <FriendFiles key={friends.uid} friends={friends} files={files} recipient={recipient} onDone={() => setRecipient(null)} onFiles={onFiles} onUploadFiles={onUploadFiles} />}
    {friends.error && <div role="status" className="nx-friends-status">{friends.error}<button onClick={friends.refresh}>Повторить</button></div>}
    {friends.loading && <p role="status">Обновляем список…</p>}
    {!friends.profile ? <section className="nx-friends-card nx-friends-register">
      <h2>Ваше имя для друзей</h2><p>Имя и NEXA ID будут видны в поиске. Почта, устройства и файлы останутся личными.</p>
      <form className="nx-friends-search" onSubmit={(e) => { e.preventDefault(); act(() => friends.register(displayName), "Теперь вас можно найти по имени или NEXA ID"); }}>
        <input aria-label="Имя для друзей" value={displayName} maxLength={40} onChange={(e) => setDisplayName(e.target.value)} placeholder="Ваше имя" />
        <button disabled={busy || friends.setup || !displayName.trim()}>Включить</button>
      </form>
    </section> : <div className="nx-friends-id"><span>Ваш NEXA ID: <strong>{friends.profile.nexa_id}</strong></span><button type="button" aria-label="Скопировать NEXA ID" title="Скопировать NEXA ID" onClick={async () => { const ok = await clipboardWrite(friends.profile.nexa_id); setMessage(ok === false ? "Не удалось скопировать" : "NEXA ID скопирован — отправьте его другу"); }}>{Icon.copy({ c: "currentColor", s: 18 })}</button></div>}
    {friends.profile && <section className="nx-friends-card">
      <h2>Найти друга</h2><form className="nx-friends-search" onSubmit={find}>
        <input aria-label="Имя или NEXA ID" value={query} disabled={busy} maxLength={60} placeholder="Имя или ID, от 3 знаков" onChange={(e) => { setQuery(e.target.value); ++request.current; setResults(null); }} />
        <button disabled={busy || query.trim().length < 3}>Найти</button>
      </form>
      {results?.length === 0 && <p>Никого не нашли. Попросите друга открыть этот раздел и прислать свой NEXA ID.</p>}
      {results?.map((person) => {
        const relation = friends.rows.find((r) => r.requester === person.user_id || r.recipient === person.user_id);
        return <div className="nx-friend-row" key={person.user_id}><span><strong>{person.name}</strong><small>{person.nexa_id}</small></span>
          {relation ? <span>{relation.status === "accepted" ? "Уже в друзьях" : "Приглашение ожидает ответа"}</span>
            : <button disabled={busy} onClick={() => act(() => friends.invite(person.user_id), "Приглашение отправлено")}>Пригласить</button>}</div>;
      })}
    </section>}
    {message && <p className="nx-friends-status" role="status">{message}</p>}
    {incoming.length > 0 && <section className="nx-friends-card"><h2>Входящие приглашения</h2>{incoming.map(row)}</section>}
    <section className="nx-friends-card"><h2>Мои друзья · {accepted.length}</h2>{accepted.length ? accepted.map(row) : <p>Список пока пуст. Найдите друга по имени или NEXA ID и отправьте приглашение.</p>}</section>
    {outgoing.length > 0 && <section className="nx-friends-card"><h2>Отправленные приглашения</h2>{outgoing.map(row)}</section>}
  </div>;
}
