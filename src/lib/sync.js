/* Синхронизация данных аккаунта с Supabase (устройства и чаты).

   Как это устроено:
   - Данные всегда живут локально (localStorage, ключи с id пользователя) —
     интерфейс работает с ними как раньше, даже без интернета.
   - Вошли и есть связь: при запуске берём список из облака и сводим
     с локальным (merge), потом каждое изменение через ~1 с отправляем в облако.
   - Спор «что новее» решает последняя запись: у кого updated_at больше.
   - Нет связи: работаем локально, изменения не теряются — при следующей
     удачной сводке они уйдут в облако.
   Таблицы описаны в supabase/sync-tables.sql. */
import { useEffect, useRef, useState } from "react";
import { retryDelay, isTimeout } from "./net.js";
import { supabase } from "./supabase.js";

export const SAVE_DELAY_MS = 1000; // пауза после последнего изменения перед отправкой

// Новый id в формате uuid — такой же, как в таблицах Supabase
export const newId = () =>
  globalThis.crypto?.randomUUID?.() ||
  "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0;
    return (ch === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
const isUuid = (id) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(id));

const toIso = (ms) => new Date(ms || Date.now()).toISOString();
const toMs = (iso) => (iso ? new Date(iso).getTime() : 0);

/* ─── Заметки о синхронизации (в localStorage, у каждого аккаунта свои) ───
   synced  — id строк, которые точно есть в облаке (если их там больше нет —
             значит, удалили на другом устройстве);
   deleted — id, удалённые здесь, но ещё не удалённые в облаке (нет связи);
   ver     — какие версии облако подтвердило: id → [updatedAt здесь, updated_at в облаке].
             По ним видно, что изменили здесь и что — на другом устройстве (конфликт),
             и сколько изменений ещё ждут отправки — даже после перезапуска без сети */
const metaKey = (uid) => `nexa-sync@${uid}`;
function readMeta(uid, table) {
  try {
    const m = JSON.parse(localStorage.getItem(metaKey(uid)))?.[table];
    return { synced: m?.synced || [], deleted: m?.deleted || [], ver: m?.ver || {} };
  } catch { return { synced: [], deleted: [], ver: {} }; }
}
// Сколько изменений ещё не подтверждено облаком: новые и изменённые строки + удаления.
// Строка без заметки о версии, но из облака (старые заметки) — считаем сохранённой
export function pendingCount(list, meta) {
  const synced = new Set(meta.synced);
  const changed = list.filter((i) => { const v = meta.ver[i.id]; return v ? v[0] !== i.updatedAt : !synced.has(i.id); });
  return changed.length + meta.deleted.length;
}
function writeMeta(uid, table, meta) {
  try {
    const all = JSON.parse(localStorage.getItem(metaKey(uid)) || "{}");
    all[table] = meta;
    localStorage.setItem(metaKey(uid), JSON.stringify(all));
  } catch {}
}
export const clearMeta = (uid) => { try { localStorage.removeItem(metaKey(uid)); } catch {} };

/* ─── Запросы к Supabase ─── */
/* Облако отдаёт за один запрос не больше FETCH_PAGE строк (настройка Supabase «Max rows»,
   по умолчанию 1000). Поэтому читаем порциями, пока порция полная. Список должен быть
   ЦЕЛЫМ: сводка считает «пропавшие» строки удалёнными на другом устройстве —
   оборвалось на середине → ошибка, сводки нет (неполный список хуже никакого) */
const FETCH_PAGE = 1000;
async function fetchRows(table, columns = "*") {
  const all = [];
  for (let from = 0; ; from += FETCH_PAGE) {
    // Свои повторы клиента выключены: паузы и число попыток решает useCloudList (RETRY_DELAYS_MS),
    // иначе попытки перемножаются (4 наших × 4 клиента).
    // Порядок по created_at и id — постоянный: порции не пересекаются и не теряют строк
    const { data, error } = await supabase.from(table).select(columns)
      .order("created_at").order("id").range(from, from + FETCH_PAGE - 1).retry(false);
    if (error) throw error;
    all.push(...(data || []));
    if (!data || data.length < FETCH_PAGE) return all;
  }
}
/* Список из облака для сводки — без лишнего скачивания.
   Сначала только «номер + время изменения» всех строк (крошечный ответ), целиком скачиваются лишь те,
   что изменились с прошлой подтверждённой сводки (их время в облаке не совпадает с ver) или которых здесь нет.
   Остальные берутся из своей копии: облако их с тех пор не меняло — содержимое то же. Удалённое на другом
   устройстве видно по отсутствию номера. Истории версий нет (первый вход) или изменилось больше половины —
   скачиваем всё, как раньше. Ответ — список в виде приложения (rows.fromRow) */
const DELTA_CHUNK = 100; // номеров в одном запросе .in("id", …) — адрес запроса не раздувается
export function planDelta(heads, local, ver) {
  const localById = new Map(local.map((i) => [i.id, i]));
  const need = heads.filter((h) => { const v = ver[h.id]; return !localById.has(h.id) || !v || !v[1] || toMs(h.updated_at) !== v[1]; }).map((h) => h.id);
  return { need, localById };
}
async function fetchCloudList(table, local, meta, rows) {
  const ver = meta.ver || {};
  if (!Object.keys(ver).length) return (await fetchRows(table)).map(rows.fromRow);
  const heads = await fetchRows(table, "id, updated_at");
  const { need, localById } = planDelta(heads, local, ver);
  if (need.length > heads.length / 2) return (await fetchRows(table)).map(rows.fromRow);
  const full = new Map();
  for (let i = 0; i < need.length; i += DELTA_CHUNK) {
    const { data, error } = await supabase.from(table).select("*").in("id", need.slice(i, i + DELTA_CHUNK)).retry(false);
    if (error) throw error;
    for (const row of data || []) full.set(row.id, rows.fromRow(row));
  }
  const needSet = new Set(need);
  return heads.flatMap((h) => {
    if (full.has(h.id)) return [full.get(h.id)];
    if (needSet.has(h.id)) return []; // успели удалить между двумя запросами
    return [{ ...localById.get(h.id), updatedAt: ver[h.id][1] }];
  });
}
/* Необязательные колонки: появляются после ручной миграции (например,
   chats.pinned — supabase/chats-pinned.sql). Пока миграцию не запустили,
   облако отвечает «нет такой колонки» — тогда шлём строки без неё
   (до перезапуска приложения), а значение живёт только в браузере. */
const OPTIONAL_COLUMNS = { chats: ["pinned"], notes: ["tags", "archived", "images"] }; // notes — повторный запуск notes.sql
const missingColumns = new Set(); // "chats.pinned" — колонки в базе нет
const withoutMissing = (table, rows) => {
  const drop = (OPTIONAL_COLUMNS[table] || []).filter((c) => missingColumns.has(`${table}.${c}`));
  if (!drop.length) return rows;
  return rows.map((r) => { const o = { ...r }; drop.forEach((c) => delete o[c]); return o; });
};
// Ошибка «не найдена колонка X» — какую из необязательных колонок она называет
const missingOptional = (table, e) => {
  const msg = String(e?.message || "");
  if (String(e?.code) !== "PGRST204" && !/column/i.test(msg)) return null;
  return (OPTIONAL_COLUMNS[table] || []).find((c) => msg.includes(`'${c}'`) || msg.includes(`"${c}"`)) || null;
};

/* Закреплённые здесь, пока колонки pinned в базе не было (только id, без текста).
   После миграции облако отдаст по ним pinned = false — по этому списку
   приложение вернёт закрепление и отправит его в облако (см. NexaApp) */
const LOCAL_PINS_KEY = "nexa-pins-local";
const readLocalPins = () => { try { return JSON.parse(localStorage.getItem(LOCAL_PINS_KEY)) || []; } catch { return []; } };
const writeLocalPins = (ids) => { try { ids.length ? localStorage.setItem(LOCAL_PINS_KEY, JSON.stringify(ids)) : localStorage.removeItem(LOCAL_PINS_KEY); } catch {} };
export const isLocalPin = (id) => readLocalPins().includes(id);
function noteLocalPins(rows, sentWithColumn) {
  const pins = new Set(readLocalPins());
  if (!pins.size && sentWithColumn) return;
  for (const r of rows) {
    // Ушло в облако вместе с pinned — облако знает правду, помнить больше не нужно
    if (sentWithColumn || !r.pinned) pins.delete(r.id);
    else pins.add(r.id);
  }
  writeLocalPins([...pins]);
}

// Отправить строки и удаления. Возвращает Map id → updated_at из облака (мс):
// облако само ставит это время, по нему потом видно, меняли ли строку на другом устройстве.
// Upsert по id — повторная отправка той же строки не создаёт дубля
/* Облако отклонило САМУ строку (не связь и не доступ): слишком большая (диалог > 1 МБ),
   слишком длинное поле, превышен лимит количества — повтор той же строки не поможет */
const isRejected = (e) => ["23514", "22001", "23502", "22P02", "P0001"].includes(String(e?.code));
// Отправить пачку; отклонённую делим пополам, пока не найдём виноватые строки:
// остальные уходят, виноватые остаются только на этом устройстве (rejected — их id)
async function upsertRows(table, rows, confirmed, rejected) {
  const send = () => supabase.from(table).upsert(withoutMissing(table, rows)).select("id, updated_at");
  let { data, error } = await send();
  // Облако называет по одной недостающей колонке за раз — убираем их по очереди
  for (let col; error && (col = missingOptional(table, error)) && !missingColumns.has(`${table}.${col}`);) {
    missingColumns.add(`${table}.${col}`);
    ({ data, error } = await send());
  }
  if (error && isRejected(error)) {
    if (rows.length === 1) { rejected.push(rows[0].id); return; }
    const half = Math.ceil(rows.length / 2);
    await upsertRows(table, rows.slice(0, half), confirmed, rejected);
    await upsertRows(table, rows.slice(half), confirmed, rejected);
    return;
  }
  if (error) throw error;
  (data || []).forEach((r) => confirmed.set(r.id, toMs(r.updated_at)));
}
async function pushRows(table, upserts, deletes) {
  const confirmed = new Map();
  confirmed.rejected = []; // id строк, которые облако не приняло (см. isRejected)
  if (upserts.length) {
    await upsertRows(table, upserts, confirmed, confirmed.rejected);
    if (table === "chats") noteLocalPins(upserts.filter((r) => !confirmed.rejected.includes(r.id)), !missingColumns.has("chats.pinned"));
  }
  if (deletes.length) {
    const { error } = await supabase.from(table).delete().in("id", deletes);
    if (error) throw error;
  }
  return confirmed;
}
/* Отправка правок: записи, которые только дописали в конец (rows.appendOf — у диалогов: новые
   сообщения после подтверждённых облаком), уходят функцией базы rows.appendRpc — одни новые части,
   без всего диалога. Нельзя (правили середину, повтор ответа, облако с тех пор меняли, функции в базе
   ещё нет — supabase/chats-append.sql) — как раньше, целиком через pushRows. Ответ — как у pushRows */
let appendMissing = false; // функции в базе нет — до перезапуска не пробуем
async function pushAppendOrRows(table, upserts, deletes, ver, rows) {
  const appended = new Map(), rest = [];
  for (const item of upserts) {
    const plan = !appendMissing && rows.appendOf ? rows.appendOf(item, ver[item.id]) : null;
    if (!plan) { rest.push(item); continue; }
    const { data, error } = await supabase.rpc(rows.appendRpc, plan);
    if (error) {
      const code = String(error.code || "");
      if (code === "PGRST202" || code === "42883" || /could not find the function/i.test(String(error.message))) appendMissing = true;
      else if (syncErrorKind(error) === "network" || syncErrorKind(error) === "offline") throw error;
      rest.push(item); // любая другая причина — отправим целиком, там и решится
    } else if (data) appended.set(item.id, toMs(data));
    else rest.push(item); // строку с тех пор изменили — целиком, со сводкой конфликта
  }
  const times = await pushRows(table, rest.map(rows.toRow), deletes);
  for (const [id, at] of appended) times.set(id, at);
  return times;
}

// «Удалить мои данные»: все устройства и чаты этого пользователя
export async function deleteAllMine(uid) {
  // Сначала содержимое файлов в хранилище (папка <id аккаунта>/), потом записи
  await removeAllStorage(uid);
  for (const table of ["devices", "chats", "files", "file_folders", "schedule", "push_tokens", "memory", "clipboard", "notes", "device_places", "friend_profiles"]) {
    const { error } = await supabase.from(table).delete().eq("user_id", uid);
    // Таблиц файлов, расписания и push-адресов может ещё не быть (не запущены
    // files-storage.sql, schedule.sql, push-tokens.sql, memory.sql) — это не ошибка
    // (и clipboard.sql — общий буфер обмена)
    if (error && !((table.startsWith("file") || ["schedule", "push_tokens", "memory", "clipboard", "notes", "device_places", "friend_profiles"].includes(table)) && isMissingTable(error))) throw error;
  }
  clearMeta(uid);
}
export const isMissingTable = (e) => ["42P01", "PGRST205"].includes(String(e?.code)) || /does not exist|could not find the table/i.test(String(e?.message));
// Все объекты аккаунта в корзине файлов — пачками по 100
async function removeAllStorage(uid) {
  for (let i = 0; i < 50; i++) {
    const { data, error } = await supabase.storage.from("nexa-files").list(uid, { limit: 100 });
    if (error || !data?.length) return; // корзины ещё нет или пусто
    const { error: rmErr } = await supabase.storage.from("nexa-files").remove(data.map((o) => `${uid}/${o.name}`));
    if (rmErr) throw rmErr;
  }
}

/* По времени сообщений (at) история делится на «Сегодня», «Вчера»…
   У старых диалогов времени в сообщениях нет, и в облаке updated_at
   станет «сейчас» при любой отправке (например, при переносе гостевых
   диалогов) — диалог переехал бы в «Сегодня». Поэтому перед отправкой
   последнему сообщению без времени ставим время прежнего изменения диалога */
function withLastAt(c) {
  const msgs = c.messages || [];
  if (!msgs.length || msgs.some((m) => m?.at)) return msgs;
  const at = c.updatedAt || c.createdAt || Date.now();
  return msgs.map((m, i) => (i === msgs.length - 1 ? { ...m, at } : m));
}

/* ─── Как строки таблиц выглядят в приложении ───
   Элемент списка: { id, createdAt, updatedAt, ...поля } — время в миллисекундах */
/* Расписание (таблица schedule, supabase/schedule.sql). В приложении поле даты
   называется date, в базе — day (слово date в SQL служебное) */
export const SCHEDULE_ROWS = {
  toRow: (it) => ({ id: it.id, day: it.date, time: it.time, title: it.title || "", place: it.place || "", created_at: toIso(it.createdAt) }),
  fromRow: (r) => ({ id: r.id, date: r.day, time: r.time, title: r.title, place: r.place || "", createdAt: toMs(r.created_at), updatedAt: toMs(r.updated_at) }),
  sort: (list) => [...list].sort((a, b) => (a.date || "").localeCompare(b.date || "") || (a.time || "").localeCompare(b.time || "")),
};

/* Короткая «сумма» первых n сообщений диалога (FNV-1a по JSON): совпала — начало диалога то же,
   что подтвердило облако, и его можно только дописать */
export function messagesSum(msgs, n) {
  const s = JSON.stringify((msgs || []).slice(0, n));
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(36);
}
const APPEND_MAX = 50; // как в nexa_chat_append

export const CHAT_ROWS = {
  // Подтверждённая версия: сколько сообщений, их сумма, закреплён ли
  verExtra: (c) => { const m = c.messages || []; return [m.length, messagesSum(m, m.length), !!c.pinned]; },
  /* Диалог только дописали: прежние сообщения те же (сумма совпала), новых 1–50, закрепление то же,
     облако с тех пор не меняли (время — p_expected). Иначе null — уйдёт целиком */
  appendRpc: "nexa_chat_append",
  appendOf: (c, v) => {
    const x = v?.[2], m = c.messages || [];
    if (!v?.[1] || !Array.isArray(x)) return null;
    const [n, sum, pinned] = x;
    if (m.length <= n || m.length - n > APPEND_MAX || !!c.pinned !== pinned || messagesSum(m, n) !== sum) return null;
    return { p_id: c.id, p_expected: new Date(v[1]).toISOString(), p_messages: m.slice(n), p_title: c.title || "" };
  },
  // pinned — «Закреплено». Шлём всегда целиком (true/false), поэтому значение
  // в облаке не затирается; без колонки в базе см. OPTIONAL_COLUMNS выше
  toRow: (c) => ({ id: c.id, title: c.title || "", messages: withLastAt(c), pinned: !!c.pinned, created_at: toIso(c.createdAt) }),
  fromRow: (r) => ({
    id: r.id, title: r.title || "", messages: r.messages || [], createdAt: toMs(r.created_at), updatedAt: toMs(r.updated_at),
    // Колонки ещё нет — поля нет вовсе: приложение оставит закрепление из браузера
    ...(r.pinned === undefined ? {} : { pinned: !!r.pinned }),
  }),
  // Новые диалоги сверху
  sort: (list) => [...list].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)),
  label: (c) => c.title || "Диалог",
  /* Конфликт: диалог дописали и здесь, и на другом устройстве (например, оба без сети).
     Ничего не теряем: объединяем сообщения обеих версий без повторов, по времени */
  resolve: (l, c) => {
    const key = (m) => `${m?.role}|${m?.at || ""}|${m?.text}`;
    const seen = new Set(), all = [];
    for (const m of [...(c.messages || []), ...(l.messages || [])]) {
      const k = key(m);
      if (!seen.has(k)) { seen.add(k); all.push(m); }
    }
    if (all.every((m) => m?.at)) all.sort((a, b) => a.at - b.at);
    return { ...c, ...l, messages: all, updatedAt: Date.now() };
  },
};
export const DEVICE_ROWS = {
  toRow: (d) => ({ id: d.id, name: d.name, type: d.type, state: d.state || {}, created_at: toIso(d.createdAt) }),
  fromRow: (r) => ({ id: r.id, name: r.name, type: r.type, state: r.state || {}, createdAt: toMs(r.created_at), updatedAt: toMs(r.updated_at) }),
  // В порядке добавления
  sort: (list) => [...list].sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0)),
  label: (d) => d.name || "Устройство",
};
SCHEDULE_ROWS.label = (it) => `${it.time || ""} ${it.title || "Дело"}`.trim();

/* Сводим локальный список с облачным. Правила:
   - удалили здесь без связи → удаляем и в облаке (а если там за это время
     изменили — удаление отменяем и берём изменённую версию);
   - есть и там, и тут: менялось только здесь → отправляем; только там → берём облако;
     менялось в обоих местах — конфликт: resolve (диалоги — объединяем сообщения)
     или более новая версия;
   - есть только тут: новое → отправляем; уже было в облаке, а теперь нет →
     удалили на другом устройстве: убираем и тут, если здесь не меняли
     (меняли — оставляем и отправляем снова).
   Без заметки о версии (старые данные) — как раньше: кто новее, тот и прав.
   conflicts — что решили сами, чтобы честно сказать об этом человеку */
export function mergeLists(local, cloud, meta, resolve) {
  const deleted = new Set(meta.deleted), synced = new Set(meta.synced), ver = meta.ver || {};
  const localById = new Map(local.map((i) => [i.id, i]));
  const cloudIds = new Set(cloud.map((c) => c.id));
  const result = [], upserts = [], deletes = [], conflicts = [];
  // true / false — точно знаем; null — заметки о версии нет
  const changedHere = (l) => { const v = ver[l.id]; return v ? l.updatedAt !== v[0] : null; };
  const changedThere = (c) => { const v = ver[c.id]; return v && v[1] ? c.updatedAt !== v[1] : null; };
  for (const c of cloud) {
    const l = localById.get(c.id);
    if (deleted.has(c.id)) {
      if (changedThere(c)) { result.push(c); conflicts.push({ id: c.id, kind: "deletedHere", item: c }); }
      else deletes.push(c.id);
      continue;
    }
    if (!l) { result.push(c); continue; }
    const here = changedHere(l), there = changedThere(c);
    if (here && there) {
      const merged = resolve ? resolve(l, c) : null;
      const pick = merged || ((l.updatedAt || 0) >= (c.updatedAt || 0) ? l : c);
      conflicts.push({ id: c.id, kind: merged ? "merged" : pick === l ? "keptHere" : "keptThere", item: pick });
      result.push(pick);
      if (pick !== c) upserts.push(pick);
    } else if (here || (here === null && (l.updatedAt || 0) > (c.updatedAt || 0))) {
      result.push(l); upserts.push(l);
    } else result.push(c);
  }
  for (const l of local) {
    if (cloudIds.has(l.id)) continue;
    if (synced.has(l.id)) {
      if (changedHere(l)) { result.push(l); upserts.push(l); conflicts.push({ id: l.id, kind: "deletedThere", item: l }); }
      continue;
    }
    result.push(l); upserts.push(l);
  }
  return { result, upserts, deletes, conflicts };
}

// Понятный текст, почему не вышло поговорить с облаком
export function syncErrorText(e) {
  if (e?.code === "nexa_rejected") return e.message;
  const msg = String(e?.message || "").toLowerCase();
  const code = String(e?.code || "");
  const kind = syncErrorKind(e);
  if (kind === "offline") return "Нет сети, работаем локально";
  if (kind === "network") return isTimeout(e) ? "Облако долго не отвечает" : "Нет ответа от облака, данные на устройстве";
  if (kind === "auth") return "Проверьте вход в аккаунт";
  if (code === "42P01" || code === "PGRST205" || msg.includes("could not find the table") || msg.includes("does not exist")) {
    return "Облако ещё не настроено, работаем локально";
  }
  if (code === "42501" || msg.includes("permission denied") || msg.includes("row-level security") || msg.includes("jwt")) {
    return "Нет доступа к облаку, работаем локально";
  }
  return "Не удалось сохранить в облако, работаем локально";
}
/* Что за ошибка — от этого зависит, повторять ли:
   offline — браузер знает, что сети нет: ждём события «online»;
   network — повторяем с растущими паузами, server — три повтора;
   auth / setup / denied — повтор не поможет: нужен вход или настройка облака;
   rejected — облако не приняло отдельные записи (остальное ушло) */
export function syncErrorKind(e) {
  const msg = String(e?.message || "").toLowerCase();
  const code = String(e?.code || "");
  if (code === "nexa_rejected") return "rejected"; // облако не принимает саму запись — повтор не поможет
  if (typeof navigator !== "undefined" && navigator.onLine === false) return "offline";
  if (isTimeout(e) || /failed to fetch|network|load failed|err_connection|fetch failed/.test(msg)) return "network";
  if (code === "42P01" || code === "PGRST205" || msg.includes("could not find the table") || msg.includes("does not exist")) return "setup";
  if (msg.includes("jwt") || code === "PGRST301" || code === "PGRST303" || code === "401" || e?.status === 401) return "auth";
  if (code === "42501" || msg.includes("permission denied") || msg.includes("row-level security")) return "denied";
  return "server";
}
export { RETRY_DELAYS_MS } from "./net.js";
// «Облако не приняло эти записи» — для строки состояния: какая запись и что с ней
function rejectedError(ids, list, rows) {
  const first = list.find((i) => i.id === ids[0]);
  const name = first && rows.label ? rows.label(first) : "";
  const what = name ? `«${name}»${ids.length > 1 ? ` и ещё ${ids.length - 1}` : ""}` : ids.length > 1 ? `${ids.length} записи` : "Одна запись";
  const e = new Error(`${what} не помещается в облако: слишком большая или превышен лимит. Остальное сохранено, а это — только на этом устройстве`);
  e.code = "nexa_rejected";
  return e;
}

/* Хук синхронизации одного списка (устройства, чаты, файлы, папки, расписание).
   uid       — id вошедшего (null — гость: хук ничего не делает);
   table     — имя таблицы;
   value     — локальное состояние (то, что хранит приложение);
   setValue  — как его заменить (без лишних отметок времени);
   toList / fromList — перевод состояния в список { id, updatedAt, … } и обратно;
   rows      — CHAT_ROWS, DEVICE_ROWS…; rows.resolve — как объединить конфликт (необязательно);
   migrate   — для чатов: { prepare(local, cloudRows) → список с перенесёнными гостевыми
               диалогами или null, migrated() — отметить, что перенос сделан };
   onStatus  — состояние: { loading, pending } | { ok, pending, at } |
               { error, text, kind, pending, nextAt (когда следующий повтор) или gaveUp };
               pending — сколько изменений ещё не подтверждено облаком;
   onConflict — список решённых конфликтов [{ id, kind, item }] (сказать человеку);
   onPushed  — правки этого устройства ушли в облако (сказать остальным «обновитесь»);
               получает { ids, deletes } — какие записи ушли и сколько удалено.
               После простой сводки при входе не вызывается — иначе устройства
               гоняли бы друг другу «обновись» по кругу */
export function useCloudList({ uid, table, value, setValue, toList, fromList, rows, migrate, onStatus, onPushed, onConflict }) {
  const latest = useRef(value);
  latest.current = value;
  const ready = useRef(false);        // сводка с облаком прошла — можно отправлять изменения
  const timer = useRef(null);
  const pendingSend = useRef(null); // отправка, которая ждёт паузы SAVE_DELAY_MS (её можно запустить сразу)
  const sending = useRef(false);    // отправка уже в пути — вторая параллельно не идёт
  const sendAgain = useRef(null);   // пока шла отправка, были новые правки — отправить после неё
  const retryTimer = useRef(null);
  const attempts = useRef(0);         // сколько повторов подряд уже было
  const lastStatus = useRef({});
  const [retry, setRetry] = useState(0);
  const status = useRef(onStatus);
  status.current = onStatus;
  const pushed = useRef(onPushed);
  pushed.current = onPushed;
  const conflicted = useRef(onConflict);
  conflicted.current = onConflict;

  // Состояние + сколько ждёт отправки (по подтверждённым облаком версиям)
  const report = (st) => {
    if (st?.ok) clearTimeout(retryTimer.current);
    if (st) lastStatus.current = st;
    if (!uid) return;
    const pending = pendingCount(toList(latest.current), readMeta(uid, table));
    status.current?.({ ...lastStatus.current, pending });
  };
  // Постоянные ошибки доступа и данных не повторяем.
  const failed = (e) => {
    const kind = syncErrorKind(e);
    clearTimeout(retryTimer.current);
    let nextAt = null;
    const delay = retryDelay(kind, attempts.current);
    if (delay != null) {
      attempts.current++;
      nextAt = Date.now() + delay;
      retryTimer.current = setTimeout(() => setRetry((n) => n + 1), delay);
    }
    report({ error: e, text: syncErrorText(e), kind, nextAt, gaveUp: !nextAt && kind !== "offline" });
  };
  // Подтверждённые облаком версии: id → [updatedAt здесь, updated_at в облаке]
  // Отпечаток подтверждённой версии (rows.verExtra; у диалогов — сколько сообщений и их «сумма»):
  // по нему потом видно, что диалог только дописали и можно отправить одни новые сообщения
  const withExtra = (v, item) => (rows.verExtra ? [...v, rows.verExtra(item)] : v);
  const confirm = (meta, items, cloudTimes) => {
    const ver = { ...meta.ver };
    for (const i of items) ver[i.id] = withExtra([i.updatedAt, cloudTimes.get(i.id) ?? null], i); // нет времени облака — сравним по-старому
    return ver;
  };

  // Связь вернулась — сводим заново (заодно уйдёт всё, что накопилось без сети)
  useEffect(() => {
    const again = () => { clearTimeout(retryTimer.current); attempts.current = 0; setRetry((n) => n + 1); };
    window.addEventListener("online", again);
    const onFocus = () => {
      if (lastStatus.current.kind === "network" && attempts.current > 3 && navigator.onLine !== false) again();
    };
    window.addEventListener("focus", onFocus);
    return () => { window.removeEventListener("online", again); window.removeEventListener("focus", onFocus); };
  }, []);

  // При входе, после восстановления связи и при повторе: берём облако и сводим с локальным
  useEffect(() => {
    ready.current = false;
    clearTimeout(timer.current);
    pendingSend.current = null;
    sendAgain.current = null;
    clearTimeout(retryTimer.current);
    if (!uid || !supabase) return;
    let cancelled = false;
    report({ loading: true });
    (async () => {
      try {
        // Браузер уже знает, что сети нет, — не ждём, сразу работаем локально
        if (navigator.onLine === false) throw new Error("network: offline");
        const orig = toList(latest.current);
        const cloudList = await fetchCloudList(table, orig, readMeta(uid, table), rows);
        if (cancelled) return;
        let local = orig;
        // Старые локальные id (не uuid) облако не примет — выдаём новые
        local = local.map((i) => (isUuid(i.id) ? i : { ...i, id: newId(), updatedAt: Date.now() }));
        const moved = migrate?.prepare(local, cloudList); // переносу нужно только «пусто ли в облаке»
        if (moved) local = moved;
        const meta = readMeta(uid, table);
        const { result, upserts, deletes, conflicts } = mergeLists(local, cloudList, meta, rows.resolve);
        const times = await pushRows(table, upserts.map(rows.toRow), deletes);
        if (cancelled) return;
        if (moved) migrate.migrated();
        const sorted = rows.sort(result);
        // Версии: взятое из облака — как есть, отправленное — с временем, которое поставило облако
        const sent = new Set(upserts.map((i) => i.id));
        // Не принятые облаком — не «синхронизированы»: иначе следующая сводка сочла бы их
        // удалёнными на другом устройстве. Они остаются только здесь и уйдут при следующей отправке
        const rejected = new Set(times.rejected);
        const ver = {};
        for (const i of sorted) {
          if (rejected.has(i.id)) continue;
          if (sent.has(i.id)) ver[i.id] = withExtra([i.updatedAt, times.get(i.id) ?? null], i);
          else ver[i.id] = withExtra([i.updatedAt, i.updatedAt], i);
        }
        writeMeta(uid, table, { synced: sorted.map((i) => i.id).filter((id) => !rejected.has(id)), deleted: [], ver });
        ready.current = true;
        attempts.current = 0;
        /* Пока шла сводка (запросы к облаку — это время), человек мог добавить,
           изменить или удалить что-то здесь. Такие правки не затираем: новое и
           изменённое оставляем (уйдёт следующей отправкой), удалённое не возвращаем.
           Функцией: в одном хранилище бывают два списка (файлы и папки) —
           берём самое свежее состояние, чтобы не затереть соседний список */
        const before = new Map(orig.map((i) => [i.id, i.updatedAt]));
        const keepEdits = (cur) => {
          const now = toList(cur), byId = new Map(sorted.map((i) => [i.id, i]));
          const nowIds = new Set(now.map((i) => i.id));
          for (const i of now) {
            if (!before.has(i.id) && !byId.has(i.id)) byId.set(i.id, i);           // появилось во время сводки
            else if (before.has(i.id) && before.get(i.id) !== i.updatedAt) byId.set(i.id, i); // изменили во время сводки
          }
          for (const id of before.keys()) if (isUuid(id) && !nowIds.has(id)) byId.delete(id); // удалили во время сводки
          return fromList(rows.sort([...byId.values()]), cur);
        };
        setValue((prev) => keepEdits(prev));
        latest.current = keepEdits(latest.current);
        if (rejected.size) failed(rejectedError([...rejected], sorted, rows));
        else report({ ok: true, at: Date.now() });
        if (conflicts.length) conflicted.current?.(conflicts);
        // Что-то из этого устройства ушло (накопилось без сети) — пусть остальные перечитают
        if (upserts.length > rejected.size || deletes.length) pushed.current?.({ ids: upserts.map((i) => i.id).filter((id) => !rejected.has(id)), deletes: deletes.length });
      } catch (e) {
        if (!cancelled) failed(e);
      }
    })();
    return () => { cancelled = true; };
  }, [uid, retry]);

  // Изменения: удалённое запоминаем сразу (чтобы удалить в облаке даже после
  // перезагрузки без сети), отправку делаем через секунду после последней правки
  useEffect(() => {
    if (!uid || !supabase) return;
    const ids = new Set(toList(value).map((i) => i.id));
    const meta = readMeta(uid, table);
    const gone = meta.synced.filter((id) => !ids.has(id));
    if (gone.length) {
      writeMeta(uid, table, {
        ...meta,
        synced: meta.synced.filter((id) => ids.has(id)),
        deleted: [...new Set([...meta.deleted, ...gone])],
      });
    }
    report();
    if (!ready.current) return;
    clearTimeout(timer.current);
    const send = async () => {
      /* Отправки идут строго по очереди: две одновременные могли прийти в облако
         в обратном порядке (там на миг осталась бы старая версия) или записать
         подтверждение не той версии. Новая правка во время отправки — уйдёт сразу после */
      if (sending.current) { sendAgain.current = send; return; }
      pendingSend.current = null;
      const list = toList(latest.current);
      const m0 = readMeta(uid, table);
      // Ждёт отправки: версия не совпадает с подтверждённой облаком; удаления — из заметок
      const upserts = list.filter((i) => { const v = m0.ver[i.id]; return v ? v[0] !== i.updatedAt : !m0.synced.includes(i.id); });
      const deletes = m0.deleted;
      if (!upserts.length && !deletes.length) return;
      sending.current = true;
      try {
        if (navigator.onLine === false) throw new Error("network: offline");
        const times = await pushAppendOrRows(table, upserts, deletes, m0.ver, rows);
        const rejected = new Set(times.rejected);
        const ok = upserts.filter((i) => !rejected.has(i.id));
        const m = readMeta(uid, table);
        const ver = confirm(m, ok, times);
        deletes.forEach((id) => delete ver[id]);
        writeMeta(uid, table, {
          synced: [...new Set([...m.synced.filter((id) => !deletes.includes(id)), ...ok.map((i) => i.id)])],
          deleted: m.deleted.filter((id) => !deletes.includes(id)),
          ver,
        });
        attempts.current = 0;
        if (rejected.size) failed(rejectedError([...rejected], upserts, rows));
        else report({ ok: true, at: Date.now() });
        if (ok.length || deletes.length) pushed.current?.({ ids: ok.map((i) => i.id), deletes: deletes.length });
      } catch (e) {
        failed(e);
      } finally {
        sending.current = false;
        const next = sendAgain.current;
        sendAgain.current = null;
        next?.();
      }
    };
    pendingSend.current = send;
    timer.current = setTimeout(send, SAVE_DELAY_MS);
  }, [value, uid]);

  // NEXA уходит в фон (свернули, заблокировали экран, закрывают): не ждём паузу —
  // Android вскоре «замораживает» приложение, и отложенная отправка ушла бы только при следующем открытии
  useEffect(() => {
    const now = () => {
      if (!pendingSend.current) return;
      clearTimeout(timer.current);
      pendingSend.current();
    };
    const hidden = () => { if (document.visibilityState === "hidden") now(); };
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("pagehide", now);
    return () => { document.removeEventListener("visibilitychange", hidden); window.removeEventListener("pagehide", now); };
  }, []);

  // Ушли из аккаунта — неотправленное не теряется: оно в локальном списке,
  // при следующем входе сводка отправит его
  useEffect(() => () => { clearTimeout(timer.current); pendingSend.current = null; sendAgain.current = null; clearTimeout(retryTimer.current); }, [uid]);

  return { retry: () => { attempts.current = 0; setRetry((n) => n + 1); } };
}
