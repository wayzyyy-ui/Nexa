import { useEffect, useRef, useState } from "react";
import { supabase } from "../lib/supabase.js";
import { isNative, isDesktop, nativeFile } from "../native.js";
import { desktopSaveFile } from "../lib/desktop.js";
import { safeFileName } from "../lib/files.js";

export function FriendFiles({ friends, files, recipient, onDone, onFiles, onUploadFiles }) {
  const [rows, setRows] = useState([]), [message, setMessage] = useState(""), [busy, setBusy] = useState(false), [url, setUrl] = useState(null);
  const [loadError, setLoadError] = useState("");
  const uid = friends.uid;
  const input = useRef(null);
  useEffect(() => {
    if (!url) return;
    const timer = setTimeout(() => setUrl(null), 55000);
    return () => clearTimeout(timer);
  }, [url]);
  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const { data, error } = await supabase.from("friend_files").select("id,sender,recipient,name,storage_path,created_at").order("created_at", { ascending: false });
        if (!active) return;
        if (error) setLoadError("Передача файлов пока недоступна на сервере"); else { setRows(data || []); setLoadError(""); }
      } catch { if (active) setLoadError("Нет связи — попробуйте ещё раз"); }
    };
    load(); const timer = setInterval(() => { if (!document.hidden) load(); }, 15000);
    return () => { active = false; clearInterval(timer); };
  }, [uid]);
  const send = async (file) => {
    setBusy(true); setMessage("");
    try {
      const { error } = await supabase.rpc("nexa_share_file", { friend_id: recipient, shared_file: file.id });
      if (error) setMessage("Не удалось отправить. Проверьте, что файл загружен в облако, а пользователь остаётся вашим другом.");
      else { setMessage("Файл отправлен — он появится во входящих друга"); onDone(); }
    } catch { setMessage("Нет связи — попробуйте ещё раз"); } finally { setBusy(false); }
  };
  const download = async (row) => {
    setBusy(true); setUrl(null);
    try {
      const { data, error } = await supabase.storage.from("nexa-files").createSignedUrl(row.storage_path, 60, { download: row.name });
      if (error) { setMessage("Файл больше недоступен или нет связи"); return; }
      const name = safeFileName(row.name);
      if (isNative) {
        const ok = await nativeFile("save", { url: data.signedUrl, name });
        setMessage(ok ? "Файл сохранён в «Загрузки»" : "Не удалось сохранить файл");
      } else if (isDesktop) {
        const response = await fetch(data.signedUrl);
        if (!response.ok) throw new Error("download_failed");
        const result = await desktopSaveFile(await response.blob(), name);
        setMessage(result === "saved" ? "Файл сохранён" : result === "cancelled" ? "Сохранение отменено" : "Не удалось сохранить файл");
      } else setUrl({ href: data.signedUrl, name });
    } catch { setMessage("Не удалось подготовить скачивание"); } finally { setBusy(false); }
  };
  return <section className="nx-friends-card nx-friend-files">
    <h2>{recipient ? "Отправить файл другу" : "Файлы от друзей"}</h2>
    {recipient ? <><p>Для {friends.people[recipient]?.name || "друга"}: выберите файл из своего облачного хранилища.</p>
      {files.filter((f) => f.path).map((file) => <div className="nx-friend-row" key={file.id}><span>{file.name}</span><button disabled={busy} onClick={() => send(file)}>Отправить</button></div>)}
      {!files.some((f) => f.path) && <p>Пока нет загруженных файлов.</p>}
      <input ref={input} type="file" multiple hidden onChange={(e) => { if (e.target.files?.length) { onUploadFiles(e.target.files); setMessage("После загрузки выберите файл в списке и нажмите «Отправить»."); } e.target.value = ""; }} />
      <button onClick={() => input.current?.click()}>Загрузить файл</button> <button onClick={onFiles}>Открыть хранилище</button> <button disabled={busy} onClick={onDone}>Отмена</button></>
      : rows.filter((r) => r.recipient === uid).map((row) => <div className="nx-friend-row" key={row.id}><span><strong>{row.name}</strong><small>{friends.people[row.sender]?.name || "Друг"}</small></span><button disabled={busy} onClick={() => download(row)}>Получить</button></div>)}
    {!recipient && !rows.some((r) => r.recipient === uid) && <p>Присланные друзьями файлы появятся здесь.</p>}
    {message && <p role="status">{message}</p>}
    {loadError && <p role="status">{loadError}</p>}
    {url && <a href={url.href} download={url.name} target="_blank" rel="noreferrer">Скачать {url.name}</a>}
  </section>;
}
