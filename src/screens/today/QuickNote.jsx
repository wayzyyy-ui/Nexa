import { useState } from "react";
import { C } from "../../ui/theme.js";
import { Icon } from "../../ui/icons.jsx";

export function QuickNote({ onNotes, onCreate }) {
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const save = (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    const result = onCreate?.(text.trim());
    if (!result?.ok) { setError(result?.full ? "Слишком много заметок — удалите ненужные" : "Не удалось сохранить заметку. Попробуйте ещё раз"); return; }
    setText(""); setError("");
  };
  return <section className="nx-today-quick-note">
    <header><h2>{Icon.doc({ c: C.text, s: 24 })} Заметки</h2><button onClick={onNotes}>Все заметки →</button></header>
    <form onSubmit={save}>
      <input aria-label="Быстрая заметка" placeholder="Запишите мысль, чтобы не забыть…" value={text} maxLength={10000} onChange={(e) => setText(e.target.value)} />
      <button type="submit" disabled={!text.trim()}>Создать</button>
    </form>
    <p role="status">{error || "Быстрая запись без перехода в другой раздел"}</p>
  </section>;
}
