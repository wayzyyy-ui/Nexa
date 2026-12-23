// Экран «Сегодня»: полоса дней, расписание (форма дела), погода
import { useState, useEffect, useRef } from "react";
import { C, fontDisplay, PHONE_MQ } from "../ui/theme.js";
import { Icon } from "../ui/icons.jsx";
import { TODAY, useLocation, weatherPlace, useWeather, formatWeatherDate, LOCATION_SOURCE_TEXT } from "../lib/weather.js";
import { hhmm, plural, signed } from "../lib/format.js";
import { dayKey, nextHour, DAYS_AHEAD, sortSchedule, itemsOn, toMinutes, untilText, dayFromKey } from "../lib/schedule.js";
import { useClock, useMediaQuery, LEAVE_MS } from "../lib/hooks.js";
import { btnReset, EmptyState, StateButton, Spinner } from "../ui/base.jsx";
import { condLook, WeatherCard, CityPicker, WeatherAttribution, ForecastList } from "./today/Weather.jsx";
import { MediaLayout, MediaTitle } from "../ui/layout.jsx";
import { ruFmt } from "../lib/ruFmt.js";
import { QuickNote } from "./today/QuickNote.jsx";
import { DashboardWeather } from "./today/DashboardWeather.jsx";
import { FriendsCard } from "./Friends.jsx";

/* Форма дела: дата, время, название и описание (необязательно).
   day — выбранный день (по умолчанию дело ставится на него). Enter — добавить, Esc — отмена.
   item — правка уже существующего дела (2026-10-27): поля заполнены, кнопка «Сохранить» */
export function ScheduleForm({ existing, day, initialTitle = "", item = null, onSave, onCancel }) {
  const [date, setDate] = useState(item?.date || day || dayKey());
  const [time, setTime] = useState(item?.time || nextHour);
  const [title, setTitle] = useState((item?.title || initialTitle).slice(0, 60)); // initialTitle — из заметки («В расписание»)
  const [place, setPlace] = useState(item?.place || ""); // описание (в данных поле по-прежнему place)
  const t = title.trim();
  const today = dayKey();
  const isSelf = (x) => item && x.date === item.date && x.time === item.time && x.title === item.title;
  const dup = existing.some((x) => !isSelf(x) && x.date === date && x.time === time && x.title.toLowerCase() === t.toLowerCase());
  const error = !t ? null
    : !/^\d{4}-\d{2}-\d{2}$/.test(date) ? "Укажите дату"
    : date < today && date !== item?.date ? "Эта дата уже прошла"
    : !/^\d{2}:\d{2}$/.test(time) ? "Укажите время"
    : dup ? "Такое дело уже есть" : null;
  const save = () => { if (t && !error) onSave({ date, time, title: t, place: place.trim() }); };
  // Поля скруглённые — как кнопки рядом
  const field = {
    background: `color-mix(in srgb, ${C.panel2} 50%, transparent)`, color: C.text, fontFamily: "inherit", fontSize: 14,
    border: `1px solid ${C.borderStrong}`, borderRadius: 999, padding: "9px 16px", outline: "none", minWidth: 0, boxSizing: "border-box",
  };
  return (
    <form className="nx-pop nx-sched-form" onSubmit={(e) => { e.preventDefault(); save(); }}
      onKeyDown={(e) => { if (e.key === "Escape") onCancel(); }}
      style={{ border: `1px solid color-mix(in srgb, ${C.mint} 45%, transparent)`, borderRadius: 18, padding: 14, marginBottom: 20, display: "grid", gap: 10 }}>
      <div className="nx-sched-form-row" style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) 124px", gap: 10 }}>
        <input type="date" required value={date} min={item && item.date < today ? item.date : today} onChange={(e) => setDate(e.target.value)} className="nx-input" aria-label="Дата" style={field} />
        <input type="time" required value={time} onChange={(e) => setTime(e.target.value)} className="nx-input" aria-label="Время" style={field} />
      </div>
      <input autoFocus value={title} maxLength={60} onChange={(e) => setTitle(e.target.value)} className="nx-input"
        placeholder="Что за дело?" aria-label="Название" aria-invalid={!!error} style={field} />
      <input value={place} maxLength={80} onChange={(e) => setPlace(e.target.value)} className="nx-input"
        placeholder="Описание (необязательно)" aria-label="Описание" style={field} />
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <span className={error ? undefined : "nx-sched-hint"} style={{ flex: 1, fontSize: 12, color: error ? C.red : C.mutedSoft }}>{error || "Enter — добавить, Esc — отмена"}</span>
        <button type="button" className="nx-ghost-btn" onClick={onCancel} style={{ ...btnReset, fontSize: 13, padding: "7px 14px", borderRadius: 999, border: `1px solid ${C.borderStrong}` }}>
          Отмена
        </button>
        <button type="submit" className="nx-primary" disabled={!t || !!error} style={{
          ...btnReset, fontSize: 13, padding: "7px 14px", borderRadius: 999, border: "1px solid transparent",
          color: C.onAccent, fontWeight: 500, background: C.actionMint,
        }}>
          {item ? "Сохранить" : "Добавить"}
        </button>
      </div>
    </form>
  );
}

export function DayStrip({ value, onChange, all, desktop = false }) {
  const today = dayKey();
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const count = desktop ? 7 : DAYS_AHEAD;
  const start = dayFromKey(today);
  const dates = () => Array.from({ length: count }, (_, i) => {
    const d = new Date(start);
    d.setDate(d.getDate() + i);
    return d;
  });
  let days = dates();
  const inWeek = days.some((d) => dayKey(d) === value);
  if (!inWeek) {
    // На ПК сохраняем позицию дня при переходах по семь дней, в том числе через границу месяца.
    const selected = dayFromKey(value);
    const offset = desktop ? (selected.getDay() - start.getDay() + 7) % 7 : 0;
    start.setTime(selected.getTime());
    start.setDate(start.getDate() - offset);
    days = dates();
  }
  return (
    <div role="tablist" aria-label="День" className="nx-day-strip nx-scroll" style={{ display: "flex", gap: 8, overflowX: "auto", paddingBottom: 4, marginBottom: 18 }}>
      {days.map((d) => {
        const key = dayKey(d), on = key === value, has = all.some((it) => it.date === key);
        const top = key === today ? "Сегодня"
          : desktop ? WEEKDAYS[(d.getDay() + 6) % 7]
          : key === dayKey(tomorrow) ? "Завтра"
          : inWeek ? ruFmt({ weekday: "short" }).format(d)
          : ruFmt({ day: "numeric", month: "short" }).format(d).replace(".", "");
        return (
          <button key={key} type="button" role="tab" aria-selected={on} aria-label={ruFmt({ weekday: "long", day: "numeric", month: "long" }).format(d)} onClick={() => onChange(key)} className="nx-day-chip" style={{
            ...btnReset, flexShrink: 0, minWidth: 64, padding: "8px 14px 7px", borderRadius: 18, textAlign: "center",
            border: `1px solid ${on ? "transparent" : C.borderStrong}`,
            background: on ? C.actionMint : "transparent",
            color: on ? C.onAccent : C.text,
          }}>
            <span style={{ display: "block", fontSize: 12, opacity: on ? 0.9 : 0.7, whiteSpace: "nowrap" }}>{top}</span>
            <span className="nx-day-num" style={{ display: "block", fontFamily: fontDisplay, fontSize: 18, lineHeight: 1.2, marginTop: 1 }}>{d.getDate()}</span>
            <span className="nx-day-dot" style={{ display: "block", width: 4, height: 4, margin: "3px auto 0", borderRadius: "50%", background: has ? (on ? "currentColor" : C.mint) : "transparent" }} />
          </button>
        );
      })}
    </div>
  );
}

/* Календарь на месяц: листать месяцы, точка — в этот день есть дела, мятная рамка — сегодня.
   Выбор дня открывает его расписание. Окно — role="dialog", Esc и «Назад» Android закрывают */
const WEEKDAYS = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];
export function MonthCalendar({ value, all, onPick, onClose, leaving }) {
  const [month, setMonth] = useState(() => { const d = dayFromKey(value); return new Date(d.getFullYear(), d.getMonth(), 1); });
  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);
  const today = dayKey();
  const busy = new Set(all.map((it) => it.date));
  const first = (month.getDay() + 6) % 7; // сколько пустых клеток до 1-го числа (неделя с понедельника)
  const total = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells = [...Array(first).fill(null), ...Array.from({ length: total }, (_, i) => new Date(month.getFullYear(), month.getMonth(), i + 1))];
  const shift = (n) => setMonth((m) => new Date(m.getFullYear(), m.getMonth() + n, 1));
  const title = ruFmt({ month: "long", year: "numeric" }).format(month).replace(" г.", "");
  const navBtn = { ...btnReset, width: 34, height: 34, display: "flex", alignItems: "center", justifyContent: "center" };
  return (
    <div role="dialog" aria-label="Календарь" className={`nx-pop nx-month${leaving ? " nx-leaving" : ""}`} style={{ border: "1px solid " + C.lineBright, borderRadius: 24, padding: "14px 16px 16px", marginBottom: 18 }}>
      {/* Шапка — та же сетка в 7 колонок, что у дней: стрелки над «Пн» и «Вс», месяц — точно по центру */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", gap: 4, alignItems: "center", marginBottom: 10 }}>
        <button type="button" className="nx-icon-btn" onClick={() => shift(-1)} aria-label="Предыдущий месяц" style={{ ...navBtn, justifySelf: "center" }}>
          <span style={{ display: "flex", transform: "rotate(180deg)" }}>{Icon.chevron({ c: C.text, s: 16 })}</span>
        </button>
        <div style={{ gridColumn: "2 / 7", textAlign: "center", fontFamily: fontDisplay, fontSize: 17, textTransform: "capitalize" }}>{title}</div>
        <button type="button" className="nx-icon-btn" onClick={() => shift(1)} aria-label="Следующий месяц" style={{ ...navBtn, justifySelf: "center" }}>{Icon.chevron({ c: C.text, s: 16 })}</button>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", gap: 4 }}>
        {WEEKDAYS.map((w) => <div key={w} style={{ textAlign: "center", fontSize: 11, color: C.mutedSoft, paddingBottom: 4 }}>{w}</div>)}
        {cells.map((d, i) => {
          if (!d) return <span key={"e" + i} />;
          const key = dayKey(d), on = key === value, isToday = key === today;
          return (
            <button key={key} type="button" onClick={() => onPick(key)} aria-pressed={on}
              aria-label={ruFmt({ day: "numeric", month: "long" }).format(d) + (busy.has(key) ? ", есть дела" : "")}
              className="nx-month-day" style={{
                ...btnReset, height: 42, borderRadius: 12, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
                fontFamily: fontDisplay, fontSize: 15, color: on ? C.onAccent : key < today ? C.mutedSoft : C.text,
                background: on ? C.actionMint : "transparent",
                border: "1px solid " + (isToday && !on ? C.mint : "transparent"),
              }}>
              {d.getDate()}
              <span style={{ width: 4, height: 4, marginTop: 2, borderRadius: "50%", background: busy.has(key) ? (on ? C.onAccent : C.mint) : "transparent" }} />
            </button>
          );
        })}
      </div>
      {/* Низ: «Сегодня» по центру, «Закрыть» — справа */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr auto 1fr", alignItems: "center", marginTop: 10 }}>
        <span />
        <button type="button" className="nx-link-btn" onClick={() => onPick(today)} style={{ ...btnReset, fontSize: 13, color: C.mint }}>Сегодня</button>
        <button type="button" className="nx-icon-btn" onClick={onClose} aria-label="Закрыть календарь" style={{ ...navBtn, justifySelf: "end" }}>{Icon.close({ c: C.muted, s: 16 })}</button>
      </div>
    </div>
  );
}

// schedule — все дела (по датам, общие с ассистентом), onAddItem / onRemoveItem — добавить и удалить
// onUpdateItem(старое, новое) — правка дела
function ScheduleOverview({ items, onPick }) {
  if (!items.length) return <p className="nx-sched-date">Запланированных дел нет</p>;
  const days = new Map();
  for (const item of sortSchedule(items)) {
    if (!days.has(item.date)) days.set(item.date, []);
    days.get(item.date).push(item);
  }
  return <div className="nx-sched-overview">
    {Array.from(days, ([date, rows]) => (
      <button type="button" key={date} onClick={() => onPick(date)}>
        <strong>{ruFmt({ weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(dayFromKey(date))}</strong>
        {rows.map((row, i) => <span key={i}>{row.allDay ? "Весь день" : row.time} · {row.title}</span>)}
      </button>
    ))}
  </div>;
}

export function ScreenToday({ schedule: all = TODAY.schedule, onAddItem, onUpdateItem, onRemoveItem, onNotes, onCreateNote, notesCount = 0, friends, onFriends }) {
  const phone = useMediaQuery(PHONE_MQ);
  const [editing, setEditing] = useState(null); // дело, открытое для правки
  // Какой день смотрим (по умолчанию сегодня). Дела этого дня — schedule
  const [day, setDay] = useState(dayKey);
  const today = dayKey();
  const isToday = day === today;
  const schedule = itemsOn(all, day);
  // Живое расписание: «сейчас» обновляется сам (раз в 15 секунд) — только для сегодня
  const clock = useClock();
  const nowMin = isToday ? clock.getHours() * 60 + clock.getMinutes() : -1;
  const nextIdx = isToday ? schedule.findIndex((it) => !it.allDay && toMinutes(it.time) >= nowMin) : -1; // -1 — всё прошло / не сегодня
  const next = nextIdx >= 0 ? schedule[nextIdx] : null;
  const cursorAt = !isToday ? -1 : nextIdx >= 0 ? nextIdx : schedule.length; // курсор «сейчас» — перед ближайшим делом
  const [adding, setAdding] = useState(false);
  const scheduleRef = useRef(null);
  const [overview, setOverview] = useState(false);
  const showAll = !phone && overview;
  const visibleCount = showAll ? all.length : schedule.length;
  const pickDay = (key) => {
    scheduleRef.current?.scrollTo(0, 0);
    setDay(key);
    setOverview(false);
    setEditing(null);
    setAdding(false);
  };
  // Календарь на месяц: closed | open | closing (короткая анимация ухода, как у окон — LEAVE_MS)
  const [cal, setCal] = useState("closed");
  const calOpen = cal === "open";
  const calTimer = useRef(null);
  useEffect(() => () => clearTimeout(calTimer.current), []);
  const setCalOpen = (open) => {
    clearTimeout(calTimer.current);
    if (open) { setCal("open"); return; }
    if (cal === "closed" || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) { setCal("closed"); return; }
    setCal("closing");
    calTimer.current = setTimeout(() => setCal("closed"), LEAVE_MS);
  };

  // Курсор «сейчас»: ромб на линии таймлайна, мятная черта и время справа
  const nowMarker = (
    // Своя строка высотой 18px: ромб на линии таймлайна, черта и время —
    // всё на одной оси, с промежутками до соседних дел (ничего не наезжает)
    <div key="now" className="nx-sched-now" aria-label={`Сейчас ${hhmm(clock)}`} style={{ position: "relative", height: 18, margin: "-4px 0 10px" }}>
      <span style={{ position: "absolute", left: "var(--dot-x)", top: "50%", width: 9, height: 9, margin: "-4.5px 0 0 -4.5px", background: C.mint, transform: "rotate(45deg)" }} />
      <span style={{ position: "absolute", left: "calc(var(--dot-x) + 10px)", right: 52, top: "50%", height: 1, background: `linear-gradient(90deg, ${C.mint}, color-mix(in srgb, ${C.mint} 15%, transparent))` }} />
      <span style={{ position: "absolute", right: 0, top: "50%", transform: "translateY(-50%)", fontSize: 11, lineHeight: 1, color: C.mint, letterSpacing: "0.04em" }}>{hhmm(clock)}</span>
    </div>
  );
  // Сначала определяем город, потом по нему грузим погоду
  const location = useLocation();
  const place = weatherPlace(location);
  // Настоящая погода с нашего сервера; пока её нет — «—» под вуалью (выдуманных цифр нет)
  const weather = useWeather(place);
  const [pickingCity, setPickingCity] = useState(false); // открыт ли выбор города
  // Город и место — в общие данные (для сводки ассистента)
  useEffect(() => { TODAY.city = location.city; TODAY.place = place; }, [location.city, place.key]);
  // Прогноз на 2 недели: closed | open | closing (панель ещё видна и уезжает, колонка сжимается)
  const [fc, setFc] = useState("closed");
  const forecastOpen = fc === "open";
  const fcTimer = useRef(null);
  useEffect(() => () => clearTimeout(fcTimer.current), []);
  const setForecastOpen = (open) => {
    clearTimeout(fcTimer.current);
    if (open) { setFc("open"); return; }
    setFc("closing");
    fcTimer.current = setTimeout(() => setFc("closed"), 320);
  };
  const now = weather.now;
  const tomorrow = weather.tomorrow;
  const nowSky = condLook(now?.cond);
  const tomorrowSky = condLook(tomorrow?.cond);
  const hm = (ms) => (ms ? ruFmt({ hour: "2-digit", minute: "2-digit" }).format(new Date(ms)) : "—");

  // Тихая строка под карточкой: идёт обновление или не вышло обновить
  const statusLine = { fontSize: 12, color: C.mutedSoft };

  // Настоящих данных ещё нет — вместо выдуманных цифр размываем значения
  // и пишем, что происходит: грузим или не вышло (тогда кнопка «Обновить»)
  const veil = weather.now ? null
    : weather.loading ? { kind: "loading" }
    : { kind: "error", text: weather.error, onRetry: weather.refetch };

  return (
    <MediaLayout hideArt={forecastOpen} className="nx-today-screen">
      <MediaTitle title="Сегодня" subtitle="Ваш день — в одном месте." />

      <div className={`nx-today-grid nx-stagger${forecastOpen ? " is-fc" : ""}`} style={{
        display: "grid",
        gridTemplateColumns: "minmax(0, 1fr) minmax(0, 356px)",
        // Справа три панели с одинаковыми отступами: погода, завтра, прогноз.
        // "Завтра" растягивается (строка 1fr), поэтому верх правой колонки
        // вровень с верхом расписания, а кнопка прогноза — с его низом
        // Под расписанием — «Заметки», напротив — «Прогноз» (макет 2026-10)
        gridTemplateAreas: `"calendar now" "sched next" "notes month"`,
        gridTemplateRows: "auto 1fr auto",
        gap: "18px 44px", alignItems: "start",
      }}>
        <section className="nx-today-calendar" style={{ gridArea: "calendar" }}>
          <div className="nx-today-calendar-head">
            <h2>{ruFmt({ month: "long", year: "numeric" }).format(dayFromKey(day)).replace(/ г\.$/, "")}</h2>
            <div>
              {[-7, 7].map((step) => <button key={step} type="button" className="nx-ghost-btn" aria-label={step < 0 ? "Предыдущая неделя" : "Следующая неделя"} onClick={() => {
                const date = dayFromKey(day); date.setDate(date.getDate() + step); pickDay(dayKey(date)); setCalOpen(false);
              }}>{phone ? (step < 0 ? "‹" : "›") : Icon.chevron({ c: C.text, s: 14 })}</button>)}
              <button type="button" className="nx-ghost-btn" onClick={() => setCalOpen(!calOpen)} aria-expanded={calOpen}>Календарь</button>
            </div>
          </div>
          <DayStrip desktop={!phone} value={day} onChange={pickDay} all={all} />
          {cal !== "closed" && <MonthCalendar leaving={cal === "closing"} value={day} all={all} onClose={() => setCalOpen(false)} onPick={(k) => { pickDay(k); setCalOpen(false); }} />}
        </section>
        <section ref={scheduleRef} className="nx-sched nx-glass nx-glass-subtle nx-scroll" style={{ gridArea: "sched", alignSelf: "stretch", border: `1px solid ${C.lineBright}`, borderRadius: 40, padding: "26px 28px 30px" }}>
          <div className="nx-sched-head" style={{ display: "flex", alignItems: "center", gap: 14, fontFamily: fontDisplay, fontSize: 20, marginBottom: 14 }}>
            <span className="nx-sched-name">Расписание</span>
            <span className="nx-sched-count">{visibleCount} {plural(visibleCount, ["дело", "дела", "дел"])}</span>
            {!phone && !adding && !editing && (
              <button type="button" className="nx-sched-all" onClick={() => setOverview(!showAll)}>
                {showAll ? "К выбранному дню ←" : "Все расписание →"}
              </button>
            )}
          </div>
          {showAll ? <ScheduleOverview items={all} onPick={pickDay} /> : <>
          {/* «Календарь» — месяц целиком; на телефоне рядом «+ Добавить» (макет) */}
          <div className="nx-sched-tools" style={{ display: "flex", gap: 10, marginBottom: 18 }}>
            <button type="button" className="nx-ghost-btn" onClick={() => setCalOpen(!calOpen)} aria-expanded={calOpen}
              style={{ ...btnReset, flex: 1, fontSize: 14, padding: "7px 14px", borderRadius: 999, border: `1px solid ${C.lineBright}`, textAlign: "center" }}>
              Календарь
            </button>
            {!adding && (
              <button type="button" className="nx-ghost-btn nx-sched-add-row nx-glass" onClick={() => { setEditing(null); setAdding(true); }}
                style={{ ...btnReset, flex: 1, fontSize: 14, padding: "7px 14px", borderRadius: 999, border: `1px solid ${C.lineBright}`, justifyContent: "center", alignItems: "center", gap: 6 }}>
                {Icon.plus({ c: C.mint, s: 14 })} Добавить
              </button>
            )}
          </div>
          <div className="nx-sched-date">{ruFmt({ weekday: "long", day: "numeric", month: "long" }).format(dayFromKey(day))}</div>
          {!adding && <button type="button" className="nx-sched-quick-add" onClick={() => { setEditing(null); setAdding(true); }}><span>Что запланируем на {isToday ? "сегодня" : "этот день"}?</span><strong>+ Добавить</strong></button>}
          {/* Живая строка: сколько осталось до ближайшего дела (пустая — не занимает места) */}
          {(next || schedule.length > 0) && (
            <div role="status" className="nx-sched-until" style={{ fontSize: 13, color: C.muted, marginBottom: 18 }}>
              {next
                ? <>{untilText(toMinutes(next.time) - nowMin)} — <span style={{ color: C.text }}>{next.title.toLowerCase()}</span></>
                : isToday ? "На сегодня всё — дел больше нет"
                : `${ruFmt({ weekday: "long", day: "numeric", month: "long" }).format(dayFromKey(day))} · ${schedule.length} ${plural(schedule.length, ["дело", "дела", "дел"])}`}
            </div>
          )}

          {adding && (
            <ScheduleForm existing={all} day={day} onCancel={() => setAdding(false)}
              onSave={(it) => { onAddItem?.(it); setDay(it.date); setAdding(false); }} />
          )}

          {schedule.length === 0 && !adding && (
            <div className="nx-today-empty">
              <div className="nx-today-empty-icon">{Icon.calendar({ c: C.mint, s: 42 })}</div>
              <EmptyState compact illustration={false} title={isToday ? "Дел на сегодня нет" : "На этот день дел нет"} text="Добавьте дело — оно появится на таймлайне"
                action={phone && <StateButton variant="primary" icon={Icon.plus({ c: C.onAccent, s: 15 })} onClick={() => { setEditing(null); setAdding(true); }}>Добавить дело</StateButton>} />
            </div>
          )}

          {/* Вертикальная линия таймлайна — один div. --dot-x — где центр
              кружков; на телефоне время стоит слева, и линия сдвигается.
              Прошедшие дела бледнее, ближайшее выделено мятным,
              между ними — курсор «сейчас» */}
          {schedule.length > 0 && (
          <div className="nx-sched-list nx-stagger" style={{ position: "relative", "--dot-x": "12px" }}>
            <div className="nx-sched-line" style={{ position: "absolute", left: "var(--dot-x)", top: 8, bottom: -10, width: 1, background: C.muted }} />
            {schedule.flatMap((it, i) => {
              const past = i < cursorAt && !it.allDay; // дело на весь день не «прошло» с утра
              const isNext = i === nextIdx;
              // Правка: на месте строки — та же форма, заполненная этим делом
              if (editing === `${it.date}|${it.time}|${it.title}`) {
                const form = (
                  <div key={`edit-${it.time}-${it.title}`} className="nx-sched-edit-wrap" style={{ marginLeft: 44 }}>
                    <ScheduleForm existing={all} item={it} onCancel={() => setEditing(null)}
                      onSave={(next) => { onUpdateItem?.(it, next); setDay(next.date); setEditing(null); }} />
                  </div>
                );
                return i === cursorAt ? [nowMarker, form] : [form];
              }
              const row = (
              <div key={`${it.time}-${it.title}`} className="nx-sched-item" style={{
                display: "grid", gridTemplateColumns: "24px minmax(0, 1fr)",
                gridTemplateAreas: `"dot time" ". box"`, columnGap: 20, marginBottom: 14,
                opacity: past ? 0.45 : 1, transition: "opacity 400ms ease",
              }}>
                <span className="nx-sched-dot" style={{
                  gridArea: "dot", justifySelf: "center", alignSelf: "center", position: "relative",
                  width: 12, height: 12, boxSizing: "border-box", borderRadius: "50%",
                  border: `1.5px solid ${isNext ? C.mint : C.text}`,
                  background: isNext ? C.mint : past ? C.muted : C.bg,
                }} />
                <div className="nx-sched-time" style={{ gridArea: "time", fontSize: 14, fontWeight: 500, marginBottom: 6, color: isNext ? C.mint : C.text }}>{it.allDay ? "Весь день" : it.time}</div>
                <div className="nx-sched-box" style={{
                  gridArea: "box", borderRadius: 18, padding: "9px 10px 9px 16px",
                  border: `1px solid ${isNext ? `color-mix(in srgb, ${C.mint} 70%, transparent)` : C.borderStrong}`,
                  background: isNext ? `color-mix(in srgb, ${C.mint} 6%, transparent)` : "transparent",
                  display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10,
                  transition: "border-color 400ms ease, background-color 400ms ease",
                }}>
                  <div style={{ minWidth: 0 }}>
                    <div className="nx-sched-title" style={{ fontSize: 18, overflow: "hidden", textOverflow: "ellipsis" }}>{it.title}</div>
                    {it.place && <div className="nx-sched-place" style={{ fontSize: 13, color: C.muted, marginTop: 3, lineHeight: 1.4, overflowWrap: "anywhere" }}>{it.place}</div>}
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
                    {isNext && <span style={{ fontSize: 11, color: C.mint, letterSpacing: "0.04em" }}>скоро</span>}
                    {it.external && <span className="nx-sched-ext" title="Менять это дело можно в самом календаре" style={{ fontSize: 11, color: C.muted, padding: "0 6px" }}>Google</span>}
                    {!it.external && <><button type="button" className="nx-icon-btn nx-sched-edit" onClick={() => { setAdding(false); setEditing(`${it.date}|${it.time}|${it.title}`); }} aria-label={`Изменить «${it.title}»`} title="Изменить" style={{
                      ...btnReset, width: 30, height: 30, borderRadius: 10, display: "flex", alignItems: "center", justifyContent: "center",
                    }}>
                      {Icon.edit({ c: C.muted, s: 15 })}
                    </button>
                    <button type="button" className="nx-icon-btn nx-sched-del" onClick={() => onRemoveItem?.(it)} aria-label={`Удалить «${it.title}»`} title="Удалить" style={{
                      ...btnReset, width: 30, height: 30, borderRadius: 10, display: "flex", alignItems: "center", justifyContent: "center",
                    }}>
                      {Icon.trash({ c: C.muted, s: 15 })}
                    </button></>}
                  </div>
                </div>
              </div>
              );
              return i === cursorAt ? [nowMarker, row] : [row];
            }).concat(isToday && cursorAt === schedule.length ? [nowMarker] : [])}
          </div>
          )}
          </>}
        </section>

        {!phone && <div className="nx-today-now" style={{ gridArea: "now" }}><DashboardWeather weather={weather} location={location} onCity={() => setPickingCity(true)} forecastOpen={forecastOpen} onForecast={() => setForecastOpen(!forecastOpen)}
          cityPicker={pickingCity && <CityPicker isManual={location.source === "manual"} onClose={() => setPickingCity(false)} onPick={(c) => { location.pick(c); setPickingCity(false); }} onAuto={() => { location.pick(null); setPickingCity(false); }} />} /></div>}
        {phone && <div className="nx-today-now" style={{ gridArea: "now" }}>
            <WeatherCard title="Погода" date={formatWeatherDate(now?.date || new Date())} city={location.city} cityNote={LOCATION_SOURCE_TEXT[location.source]}
            onCity={() => setPickingCity(true)}
            cityPicker={pickingCity && (
              <CityPicker
                isManual={location.source === "manual"}
                onClose={() => setPickingCity(false)}
                onPick={(c) => { location.pick(c); setPickingCity(false); }}
                onAuto={() => { location.pick(null); setPickingCity(false); }}
              />
            )}
            temp={now?.temp ?? null} cond={now?.text ?? "—"} feels={now?.feels ?? null} tone={nowSky.tone} rain={nowSky.rain} snow={nowSky.snow}
            details={[
              { label: "Ветер", value: `${now?.wind ?? "—"} м/с` },
              { label: "Влажность", value: `${now?.humidity ?? "—"} %` },
              { label: "Давление", value: `${now?.pressure ?? "—"} мм` },
            ]}
            veil={veil}
            // Пока данных нет, о загрузке и ошибке говорит сама карточка (вуаль),
            // поэтому строку статуса показываем только когда погода уже есть
            footer={weather.now &&
          <div className="nx-today-weather-status" style={{ display: "flex", alignItems: "center", gap: 8, minHeight: 22 }}>
            {/* Кнопка обновления доступна всегда — можно потянуть погоду заново */}
            <button
              type="button"
              className="nx-icon-btn"
              onClick={weather.refetch}
              disabled={weather.loading}
              aria-label="Обновить погоду"
              title={`Обновить погоду · обновлено в ${hm(weather.updatedAt)}`}
              style={{
                ...btnReset, width: 30, height: 30, borderRadius: 10,
                display: "flex", alignItems: "center", justifyContent: "center",
              }}
            >
              {weather.loading
                ? <Spinner s={14} />
                : Icon.refresh({ c: C.muted, s: 14 })}
            </button>

            {/* Что происходит: обновляемся, нет связи (показаны сохранённые), источник недоступен или «обновлено в 14:32» */}
            <div role="status" className={`nx-today-weather-update${weather.loading || weather.offline || weather.error || weather.stale ? " is-alert" : ""}`} style={{ ...statusLine, flex: 1, minWidth: 0 }}>
              {weather.loading
                ? "Обновление…"
                : weather.offline
                  ? `Нет связи — данные на ${hm(weather.updatedAt)}`
                  : weather.error
                    ? `Не удалось обновить: ${weather.error} · нажмите ↻`
                    : weather.stale
                      ? `Источник недоступен — последние данные на ${hm(weather.dataTime || weather.updatedAt)}`
                      : `Обновлено в ${hm(weather.updatedAt)}`}
            </div>
            <WeatherAttribution w={weather} style={{ flexShrink: 0 }} />
          </div>
            } />
        </div>}
        {phone && <div className="nx-today-next" style={{ gridArea: "next", alignSelf: "stretch", display: "flex", flexDirection: "column" }}>
          <WeatherCard title="Погода (завтра)" date={formatWeatherDate(tomorrow?.date || new Date(Date.now() + 86400000))}
            temp={tomorrow?.temp ?? null} cond={tomorrow?.text ?? "—"} note={`Ночью ${signed(tomorrow?.min ?? null)}°`} tone={tomorrowSky.tone} rain={tomorrowSky.rain} snow={tomorrowSky.snow}
            veil={veil || (!tomorrow ? { kind: "error", text: "Прогноз на завтра пока недоступен", onRetry: weather.refetch } : null)} grow
            footer={tomorrow && <div style={{ display: "flex", justifyContent: "flex-end" }}><WeatherAttribution w={weather} /></div>} />
        </div>}
        {friends && <div className="nx-today-friends" style={{ gridArea: "friends" }}><FriendsCard friends={friends} onOpen={onFriends} /></div>}
        {/* «Заметки» — свой экран поверх «Сегодня» (src/screens/Notes.jsx, адрес /notes) */}
        <div className="nx-today-notes-card" style={{ gridArea: "notes", alignSelf: "start" }}>
          <QuickNote onNotes={onNotes} onCreate={onCreateNote} />
          <button type="button" className="nx-ghost-btn nx-notepad-entry nx-today-pill nx-glass" onClick={onNotes}
            aria-label={notesCount ? `Заметки, ${notesCount}` : "Заметки"}
            style={{
              ...btnReset, width: "100%", boxSizing: "border-box",
              border: `1.5px solid ${C.lineBright}`, borderRadius: 14, padding: "14px 22px",
              display: "grid", gridTemplateColumns: "1fr auto 1fr", alignItems: "center", fontSize: 16,
            }}>
            <span />
            <span className="nx-today-notes-label"><span className="nx-today-notes-icon" aria-hidden="true">{Icon.doc({ c: C.text, s: 20 })}</span>Заметки</span>
            <span style={{ justifySelf: "end", display: "flex", alignItems: "center", gap: 8, color: C.mutedSoft, fontSize: 14 }}>
              {notesCount > 0 && <span>{notesCount}</span>}
              {Icon.chevron({ c: C.text })}
            </span>
          </button>
        </div>

        {phone && <div style={{ gridArea: "month", alignSelf: "end" }}>
          <button type="button" className="nx-ghost-btn nx-today-pill nx-glass"
            onClick={() => setForecastOpen(!forecastOpen)}
            aria-expanded={forecastOpen} aria-controls="nx-forecast nx-forecast-side"
            style={{
              ...btnReset, width: "100%", boxSizing: "border-box",
              border: `1.5px solid ${C.lineBright}`, borderRadius: 14, padding: "14px 22px",
              display: "grid", gridTemplateColumns: "1fr auto 1fr", alignItems: "center", fontSize: 16,
            }}>
            <span />
            <span>Прогноз на 2 недели</span>
            {/* Стрелка: на широком экране при открытии смотрит влево («закрыть»),
                на узком — вниз (список под кнопкой). См. .nx-fc-chev в стилях */}
            <span className={`nx-fc-chev${forecastOpen ? " is-open" : ""}`} style={{ justifySelf: "end", display: "flex" }}>
              {Icon.chevron({ c: C.text })}
            </span>
          </button>
          {/* Узкий экран и телефон: список под кнопкой */}
          {forecastOpen && (
            <div className="nx-fc-inline">
              <ForecastList id="nx-forecast" days={weather.days} loading={weather.loading}
                error={weather.error} onRetry={weather.refetch} attribution={weather} />
            </div>
          )}
        </div>

        }
        {/* Широкий экран: панель — третья колонка справа от погоды (все строки — вровень с расписанием).
            Внутренняя обёртка absolute — поэтому панель берёт высоту колонки погоды, но сама её не растягивает */}
        {phone && fc !== "closed" && (
          <div className={`nx-fc-aside${fc === "closing" ? " is-leaving" : ""}`} style={{
            gridColumn: 3, gridRow: "1 / -1", alignSelf: "stretch",
            width: "100%", position: "relative", zIndex: 3,
          }}>
            <div style={{ position: "absolute", inset: 0 }}>
              <ForecastList id="nx-forecast-side" variant="aside" days={weather.days} loading={weather.loading}
                error={weather.error} onRetry={weather.refetch} onClose={() => setForecastOpen(false)} attribution={weather} />
            </div>
          </div>
        )}
      </div>
    </MediaLayout>
  );
}
