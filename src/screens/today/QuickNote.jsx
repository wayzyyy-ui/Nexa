import { useState } from "react";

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
    <header><h2><svg width="25" height="25" viewBox="0 0 25 25" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" aria-hidden="true">
      <rect x="1" y="1" width="23" height="23" rx="6" /><path d="M7.5 8h10M7.5 12.5h10M7.5 17h10" />
    </svg> Заметки</h2><button onClick={onNotes}>Все заметки →</button></header>
    <form onSubmit={save}>
      <input aria-label="Быстрая заметка" placeholder="Запишите мысль, чтобы не забыть…" value={text} maxLength={10000} onChange={(e) => setText(e.target.value)} />
      <button type="submit" disabled={!text.trim()}>Создать</button>
    </form>
    <p role="status">{error || "Быстрая запись без перехода в другой раздел"}</p>
  </section>;
}
