/* Связь устройств одного аккаунта в реальном времени (Supabase Realtime).

   У каждого вошедшего свой закрытый канал «nexa:<id пользователя>» (private:
   доступ проверяют правила из supabase/realtime-policies.sql).
   - Presence — кто сейчас онлайн: каждое устройство сообщает о себе
     { device_id, name, kind, platform, joined_at, sys }. sys — настоящие
     сведения (заряд, сеть, место; см. src/lib/deviceInfo.js), обновляются
     не чаще раза в 30 секунд и только когда что-то изменилось.
   - Broadcast — сообщения между устройствами: text.send, pair.claim, pair.ok,
     pair.fail, find.ring, find.stop, lock.on, lock.off, file.send, link.open,
     devices.changed, sync.changed, session.check (центр безопасности: «проверь свой сеанс у сервера»),
     continue.offer / continue.reply / continue.cancel (продолжение работы на другом устройстве).
     Ко всем сообщениям добавляются from_device, from_name и ts.
   Протокол описан в CLAUDE.md, раздел «Связь устройств». */
import { useEffect, useRef, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { supabase } from "./supabase.js";
import { newId } from "./sync.js";
import { isDesktop } from "./platform.js";
import { pcName } from "./desktop.js";

export const EVENT_TEXT = "text.send";
export const TEXT_MAX = 2000;    // самое длинное сообщение
export const SEND_GAP_MS = 300;  // отправляем не чаще одного сообщения в 300 мс
const RECEIVE_GAP_MS = 250;      // принимаем с одного устройства не чаще (запас на задержки сети)
const SYS_GAP_MS = 30000;        // сведения об устройстве в Presence — не чаще раза в 30 секунд
export const INBOX_MAX = 20;     // сколько входящих помним
const DEVICE_ID_KEY = "nexa-device-id";
const inboxKey = (uid) => `nexa-inbox@${uid}`;
const sentKey = (uid) => `nexa-flow-sent@${uid}`; // NEXA Flow: что отправили с этого устройства
const ACK_WAIT_MS = 8000; // столько ждём подтверждения от устройства-получателя

// Похоже ли на пароль / ссылка ли — src/lib/textcheck.js (тут — под прежними именами)
import { isSensitive, safeUrl } from "./textcheck.js";
import { DIRECT_MAX, validManifest } from "./directPlan.js";
export { isSensitive, safeUrl };
// Для истории: секрет не сохраняем, только пометку
const forStorage = (x) => (x.sensitive ? { ...x, text: null } : x);

// Код подключения: 6 символов без похожих (нет 0, O, 1, I, L)
export const PAIR_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const PAIR_CODE_RE = /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/;

/* «Отпечаток телефона» — чтобы сайт и приложение на одном телефоне считались
   одним устройством. У них разное хранилище (браузер и приложение не видят
   данные друг друга), поэтому общего device_id быть не может. Зато экран,
   плотность пикселей, число ядер, объём памяти и часовой пояс у них общие.
   Это не секрет и не точный номер: два одинаковых телефона одной модели
   в одном аккаунте могут склеиться в одно устройство. Только для телефонов */
function phoneSignature() {
  const s = window.screen || {};
  const parts = [
    Math.min(s.width || 0, s.height || 0), Math.max(s.width || 0, s.height || 0),
    window.devicePixelRatio || 1, navigator.hardwareConcurrency || 0, navigator.deviceMemory || 0,
    (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch { return ""; } })(),
  ].join("|");
  let h = 0x811c9dc5; // FNV-1a: короткая сводка, по ней нельзя восстановить данные
  for (let i = 0; i < parts.length; i++) { h ^= parts.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, "0");
}
export const isHw = (v) => typeof v === "string" && /^[0-9a-f]{8}$/.test(v);

/* Кто это устройство. device_id создаётся один раз и живёт в localStorage,
   имя — по типу: приложение, сайт на телефоне или на компьютере, приложение для ПК (kind "pc":
   имя компьютера из Windows, запомненное src/lib/desktop.js; старые версии NEXA видят его как "web").
   hw — «отпечаток телефона» (см. phoneSignature), у компьютера — нет */
export function deviceIdentity() {
  let id = null;
  try { id = localStorage.getItem(DEVICE_ID_KEY); } catch {}
  if (!id) {
    id = newId();
    try { localStorage.setItem(DEVICE_ID_KEY, id); } catch {}
  }
  const kind = Capacitor.isNativePlatform() ? "app" : isDesktop ? "pc" : "web";
  const mobile = kind !== "pc" && (window.matchMedia?.("(pointer: coarse)").matches || window.innerWidth <= 768);
  const platform = mobile ? "mobile" : "desktop";
  const name = kind === "app" ? "Приложение" : kind === "pc" ? pcName() || "Компьютер" : mobile ? "Сайт на телефоне" : "Сайт на компьютере";
  // p2p: 1 — умеет принимать файлы напрямую (src/lib/direct.js); старые версии этого поля не шлют
  const p2p = typeof RTCPeerConnection === "function" ? { p2p: 1, p2pBatch: 1 } : {};
  return { device_id: id, name, kind, platform, ...p2p, ...(mobile ? { hw: phoneSignature() } : {}) };
}


/* ─── Проверка формы сообщений. Неверное — молча пропускаем ─── */
const isStr = (v, max) => typeof v === "string" && v.length > 0 && v.length <= max;
const isId = (v) => isStr(v, 64);
const isTs = (v) => typeof v === "number" && Number.isFinite(v);
const isName = (v) => v == null || (typeof v === "string" && v.length <= 60);
const isKind = (v) => v === "web" || v === "app" || v === "pc"; // pc — приложение для ПК
const isPlatform = (v) => v === "desktop" || v === "mobile";
// Общее у всех: кто прислал и когда
const base = (p) => !!p && typeof p === "object" && !Array.isArray(p) && isId(p.from_device) && isTs(p.ts) && isName(p.from_name);

const isSdp = (v) => typeof v === "string" && v.length > 0 && v.length <= 20000 && v.startsWith("v=0");
const SCHEMAS = {
  "text.send": (p) => base(p) && isId(p.id)
    && typeof p.text === "string" && p.text.trim().length > 0 && p.text.length <= TEXT_MAX
    && (p.to_device == null || isId(p.to_device)),
  // Подключаемое устройство предъявляет код
  // NEXA Flow: получатель подтверждает, что текст пришёл (ok) или что передача
  // у него выключена (off). На подтверждение не отвечают — круга не бывает
  "text.ack": (p) => base(p) && isId(p.id) && isId(p.to_device) && (p.status === "ok" || p.status === "off"),
  "pair.claim": (p) => base(p) && typeof p.code === "string" && PAIR_CODE_RE.test(p.code)
    && isId(p.device_id) && p.device_id === p.from_device && isName(p.name) && isKind(p.kind) && isPlatform(p.platform),
  // Ответ устройства с кодом: подключено / не вышло
  "pair.ok": (p) => base(p) && isId(p.device_id) && isName(p.name),
  "pair.fail": (p) => base(p) && isId(p.device_id) && ["wrong", "expired", "used", "locked"].includes(p.reason)
    && (p.left == null || (Number.isInteger(p.left) && p.left >= 0 && p.left <= 5)),
  "find.ring": (p) => base(p) && isId(p.target_device_id) && isId(p.id),
  "find.stop": (p) => base(p) && isId(p.target_device_id) && typeof p.found === "boolean",
  // «Где устройство?» — разовый запрос; ответ — координаты (не сохраняются нигде) или причина отказа
  "locate.request": (p) => base(p) && isId(p.target_device_id) && isId(p.id),
  "locate.reply": (p) => base(p) && isId(p.id) && isId(p.to_device) && ["ok", "off", "denied", "error"].includes(p.status)
    && (p.status !== "ok" || (Number.isFinite(p.lat) && Math.abs(p.lat) <= 90 && Number.isFinite(p.lon) && Math.abs(p.lon) <= 180 && Number.isFinite(p.acc) && p.acc >= 0 && isTs(p.at))),
  // Демонстрационная блокировка экрана NEXA (не системная блокировка телефона)
  "lock.on": (p) => base(p) && isId(p.target_device_id) && isId(p.id),
  "lock.off": (p) => base(p) && isId(p.target_device_id),
  // Центр безопасности: «проверь свой сеанс» — устройство не верит сигналу, а спрашивает сервер
  "session.check": (p) => base(p) && isId(p.target_device_id),
  // Продолжение работы (Continuity): предложение открыть диалог или файл на другом устройстве.
  // Передаётся только вид и номер объекта — само содержимое получатель берёт из своего аккаунта
  "continue.offer": (p) => base(p) && isId(p.id) && isId(p.to_device) && ["chat", "file"].includes(p.kind) && isId(p.ref)
    && isTs(p.exp),
  // Ответ получателя: shown — показали предложение; opened — открыли; declined — «Не сейчас»;
  // missing — такого у него нет (ещё не синхронизировалось); expired — срок вышел; busy — занят другим
  "continue.reply": (p) => base(p) && isId(p.id) && isId(p.to_device) && ["shown", "opened", "declined", "missing", "expired", "busy"].includes(p.status),
  // Отправитель передумал — убрать предложение
  "continue.cancel": (p) => base(p) && isId(p.id) && isId(p.to_device),
  // Файл уже лежит в облаке аккаунта (путь <uid>/<id>) — получатель открывает его сам
  "file.send": (p) => base(p) && isId(p.id) && isId(p.to_device) && isStr(p.name, 255)
    && Number.isFinite(p.size) && p.size >= 0 && (p.mime == null || (typeof p.mime === "string" && p.mime.length <= 255)),
  // Открыть ссылку на устройстве: только http/https, получатель проверяет ещё раз
  "link.open": (p) => base(p) && isId(p.id) && isId(p.to_device) && typeof p.url === "string" && p.url.length <= 2048 && !!safeUrl(p.url),
  // Общий буфер обмена (src/lib/clipsync.js): скопировано (всем устройствам аккаунта), удалено, очищено.
  // Текст до 10 000 знаков, срок жизни — не больше часа с небольшим запасом; enc 0 — без шифрования (пока)
  // enc 1 — зашифровано паролем аккаунта (e2e.js): «e1:…», длиннее исходного (base64), до 30 000 знаков
  "clip.new": (p) => base(p) && isId(p.id) && typeof p.text === "string" && p.text.trim().length > 0
    && (p.enc === 1 ? p.text.startsWith("e1:") && p.text.length <= 30000 : (p.enc == null || p.enc === 0) && p.text.length <= 10000)
    && isTs(p.exp) && p.exp > Date.now() && p.exp <= Date.now() + 62 * 60000,
  "clip.del": (p) => base(p) && isId(p.id),
  "clip.clear": (p) => base(p),
  // Прямая передача файла (src/lib/direct.js, только одна сеть): предложение с описанием соединения (SDP),
  // ответ, отказ, отмена. Сам файл по каналу не идёт — только эти короткие сообщения
  "p2p.offer": (p) => base(p) && isId(p.id) && isId(p.to_device) && isStr(p.name, 255) && Number.isFinite(p.size) && p.size >= 0 && p.size <= DIRECT_MAX
    && (p.mime == null || (typeof p.mime === "string" && p.mime.length <= 255)) && isSdp(p.sdp)
    && (p.files == null || validManifest(p.files, p.size)),
  "p2p.answer": (p) => base(p) && isId(p.id) && isId(p.to_device) && isSdp(p.sdp),
  "p2p.reject": (p) => base(p) && isId(p.id) && isId(p.to_device) && ["declined", "busy", "failed"].includes(p.reason),
  "p2p.cancel": (p) => base(p) && isId(p.id) && isId(p.to_device) && (p.reason == null || ["cancel", "stall"].includes(p.reason)),
  // Список устройств аккаунта изменился — перечитать из облака
  "devices.changed": (p) => base(p),
  // В облаке новое (устройства или чаты) — перечитать эту таблицу сразу
  "sync.changed": (p) => base(p) && ["devices", "chats", "files", "file_folders", "schedule", "settings", "memory", "notes"].includes(p.table),
};
export const LINK_EVENTS = Object.keys(SCHEMAS);

/* Сведения об устройстве из Presence: только известные поля и разумные значения.
   Чужое (или испорченное) — молча отбрасываем, как и неверные события */
const okNum = (v, max) => v === null || (typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= max);
const NETS = ["wifi", "cellular", "ethernet", "none"];
export function cleanSys(x) {
  if (!x || typeof x !== "object") return null;
  const out = {
    battery: Number.isInteger(x.battery) && x.battery >= 0 && x.battery <= 100 ? x.battery : null,
    charging: typeof x.charging === "boolean" ? x.charging : null,
    ac: x.ac === true,
    net: NETS.includes(x.net) ? x.net : null,
    diskFree: null, diskTotal: null,
    at: isTs(x.at) ? x.at : null,
  };
  // Место — только парой и только если свободное не больше общего (до 1 ПБ)
  if (okNum(x.diskFree, 1e15) && okNum(x.diskTotal, 1e15) && x.diskTotal > 0 && x.diskFree <= x.diskTotal) {
    out.diskFree = x.diskFree; out.diskTotal = x.diskTotal;
  }
  return out.at ? out : null;
}

// Из состояния Presence — список устройств (по одному на device_id)
function flattenPresence(state) {
  const list = [];
  for (const metas of Object.values(state || {})) {
    const m = metas?.[0];
    if (!m || !isId(m.device_id)) continue;
    list.push({
      device_id: m.device_id,
      name: typeof m.name === "string" ? m.name.slice(0, 60) : "Устройство",
      kind: m.kind === "app" || m.kind === "pc" ? m.kind : "web",
      platform: m.platform === "mobile" ? "mobile" : "desktop",
      joined_at: m.joined_at,
      sys: cleanSys(m.sys),
      hw: isHw(m.hw) ? m.hw : null,
      p2p: m.p2p === 1,
      p2pBatch: m.p2pBatch === 1,
    });
  }
  return list.sort((a, b) => String(a.joined_at).localeCompare(String(b.joined_at)));
}

// Сохранённая история: текст или (у скрытых) null
function loadList(key) {
  try {
    const v = JSON.parse(localStorage.getItem(key));
    return Array.isArray(v) ? v.filter((x) => x && isId(x.id) && (typeof x.text === "string" || x.sensitive) && isTs(x.ts)).slice(0, INBOX_MAX) : [];
  } catch { return []; }
}
const loadInbox = (uid) => loadList(inboxKey(uid));
// Отправленное: «отправляем» после перезагрузки уже не изменится — пишем «не подтвердило»
const loadSent = (uid) => loadList(sentKey(uid)).map((x) => (x.status === "sending" || x.status === "sent" ? { ...x, status: "unconfirmed" } : x));

/* Хук связи устройств.
   uid — id вошедшего (null — гость: ничего не подключаем);
   handlers — { onText(item), onEvent(event, payload), flowOn() }: что делать с пришедшим;
   flowOn() — включена ли передача текста (NEXA Flow) на этом устройстве.
   Возвращает: status ("off" | "connecting" | "online" | "offline" | "denied"),
   self (это устройство), peers (кто онлайн, вместе с этим), inbox,
   send (текст), emit (любое событие протокола), removeInbox, clearInbox */
export function useDeviceLink(uid, handlers) {
  const [status, setStatus] = useState("off");
  const [peers, setPeersRaw] = useState([]);
  // Presence присылает «sync» часто (сведения о заряде и сети, повторные входы) — если список не изменился,
  // оставляем прежний массив: иначе каждый сигнал перерисовывал всё приложение
  const peersKey = useRef("[]");
  const setPeers = (next) => {
    const key = JSON.stringify(next);
    if (key === peersKey.current) return;
    peersKey.current = key;
    setPeersRaw(next);
  };
  const [inbox, setInbox] = useState(() => (uid ? loadInbox(uid) : []));
  const [sent, setSent] = useState(() => (uid ? loadSent(uid) : [])); // NEXA Flow: отправленное
  const ackTimers = useRef({}); // id отправленного → таймер «не подтвердило»
  // Какие сообщения уже приняли (id) — повтор того же события не дублирует запись
  // и не показывает уведомление второй раз. Проверяем сразу, а не внутри
  // обновления состояния: React выполняет его не всегда в тот же момент
  const seenIds = useRef(new Set(inbox.map((x) => x.id)));
  // Это устройство: определяем сразу, чтобы интерфейс мог показать его имя
  const self = useRef(null);
  if (!self.current) self.current = deviceIdentity();
  const channelRef = useRef(null);
  const statusRef = useRef(status);
  statusRef.current = status;
  const lastSent = useRef(0);
  const lastFrom = useRef({});   // device_id → когда пришло последнее (защита от шквала)
  const h = useRef(handlers);
  h.current = handlers;
  // Что сообщаем о себе в Presence: время входа (не меняется при обновлении сведений)
  // и сведения об устройстве. Обновление — не чаще раза в SYS_GAP_MS
  const joinedAt = useRef(null);
  const sysRef = useRef(null);
  const sysSentAt = useRef(0);
  const sysTimer = useRef(null);
  const presence = () => ({ ...self.current, joined_at: joinedAt.current || new Date().toISOString(), ...(sysRef.current ? { sys: sysRef.current } : {}) });

  // Входящее и отправленное у каждого аккаунта своё
  useEffect(() => {
    const list = uid ? loadInbox(uid) : [];
    seenIds.current = new Set(list.map((x) => x.id));
    setInbox(list); setSent(uid ? loadSent(uid) : []);
  }, [uid]);
  const saveInbox = (list) => { if (uid) try { localStorage.setItem(inboxKey(uid), JSON.stringify(list.map(forStorage))); } catch {} };
  const saveSent = (list) => { if (uid) try { localStorage.setItem(sentKey(uid), JSON.stringify(list.map(forStorage))); } catch {} };
  const patchSent = (id, patch) => setSent((list) => {
    if (!list.some((x) => x.id === id)) return list;
    const next = list.map((x) => (x.id === id ? { ...x, ...patch } : x));
    saveSent(next);
    return next;
  });
  useEffect(() => () => Object.values(ackTimers.current).forEach(clearTimeout), []);

  // gen — номер подключения: увеличили — канал создаётся заново (см. refresh)
  const [gen, setGen] = useState(0);
  useEffect(() => {
    if (!uid || !supabase) { setStatus("off"); setPeers([]); return; }
    let closed = false;
    let channel = null;
    const me = self.current;
    setStatus(navigator.onLine === false ? "offline" : "connecting");

    // Пришло сообщение: неизвестное, неверной формы, своё и слишком частое — пропускаем
    const receive = (event, payload) => {
      const ok = SCHEMAS[event];
      if (!ok || !ok(payload)) return;
      if (payload.from_device === me.device_id) return;
      // Подтверждение получения — отметка у отправленного (без ограничения частоты:
      // это ответ на наше же сообщение, а не поток от устройства)
      if (event === "text.ack") {
        if (payload.to_device !== me.device_id) return;
        clearTimeout(ackTimers.current[payload.id]);
        patchSent(payload.id, { status: payload.status === "ok" ? "delivered" : "off" });
        return;
      }
      const now = Date.now();
      if (now - (lastFrom.current[payload.from_device] || 0) < RECEIVE_GAP_MS) return;
      lastFrom.current[payload.from_device] = now;

      if (event === "text.send") {
        if (payload.to_device && payload.to_device !== me.device_id) return; // не нам
        // Передача выключена на этом устройстве — не принимаем и честно говорим об этом
        if (h.current?.flowOn && !h.current.flowOn()) {
          if (payload.to_device) emitRef.current?.("text.ack", { id: payload.id, to_device: payload.from_device, status: "off" });
          return;
        }
        const item = {
          id: payload.id, text: payload.text, from_device: payload.from_device,
          from_name: payload.from_name || "Устройство", ts: payload.ts, to_device: payload.to_device ?? null,
          sensitive: isSensitive(payload.text),
        };
        // То же сообщение второй раз — не дублируем (но подтверждаем ещё раз ниже)
        const fresh = !seenIds.current.has(item.id);
        seenIds.current.add(item.id);
        if (fresh) setInbox((list) => {
          if (list.some((x) => x.id === item.id)) return list;
          const next = [item, ...list].slice(0, INBOX_MAX);
          try { localStorage.setItem(inboxKey(uid), JSON.stringify(next.map(forStorage))); } catch {}
          return next;
        });
        // Подтверждаем получение (только адресное — «всем» подтверждать некому)
        if (payload.to_device) emitRef.current?.("text.ack", { id: payload.id, to_device: payload.from_device, status: "ok" });
        if (fresh) h.current?.onText?.(item);
        return;
      }
      h.current?.onEvent?.(event, payload);
    };

    (async () => {
      // Закрытому каналу нужен ключ входа — передаём его Realtime перед подпиской
      try { await supabase.realtime.setAuth(); } catch {}
      if (closed) return;
      channel = supabase.channel(`nexa:${uid}`, {
        config: { private: true, broadcast: { self: false, ack: true }, presence: { key: me.device_id } },
      });
      channelRef.current = channel;
      channel.on("presence", { event: "sync" }, () => {
        if (!closed && channel) setPeers(flattenPresence(channel.presenceState()));
      });
      // Слушаем только известные события — остальные до нас не доходят
      for (const ev of LINK_EVENTS) channel.on("broadcast", { event: ev }, ({ payload }) => receive(ev, payload));
      channel.subscribe(async (st, err) => {
        if (closed || !channel) return;
        if (st === "SUBSCRIBED") {
          setStatus("online");
          joinedAt.current = new Date().toISOString();
          sysSentAt.current = Date.now();
          try { await channel.track(presence()); } catch {}
        } else if (st === "CHANNEL_ERROR" || st === "TIMED_OUT" || st === "CLOSED") {
          // Нет прав на канал (правила не вставлены) — отдельная подпись
          setStatus(/unauthori|permission/i.test(String(err?.message || "")) ? "denied" : "offline");
          setPeers([]);
        }
      });
    })();

    const onOffline = () => { setStatus("offline"); setPeers([]); };
    // Сеть вернулась. Короткий обрыв часто не рвёт само соединение с каналом —
    // тогда сразу снова «на связи» и берём свежий список «кто онлайн».
    // Если соединение всё же порвалось, библиотека переподключится сама (SUBSCRIBED выше)
    const onOnline = () => {
      if (closed) return;
      if (channel?.state === "joined" && supabase.realtime.isConnected()) setStatus("online");
      else setStatus((s) => s === "offline" ? "connecting" : s);
      refresh();
    };
    const onShow = (event) => { if (event.persisted && closed) setGen((g) => g + 1); };
    // Закрыли страницу — уходим из канала (статус «онлайн» пропадёт у других)
    const leave = () => {
      closed = true;
      channelRef.current = null;
      if (!channel) return;
      channel.untrack().catch(() => {});
      supabase.removeChannel(channel);
      channel = null;
    };
    window.addEventListener("offline", onOffline);
    window.addEventListener("online", onOnline);
    window.addEventListener("pagehide", leave);
    window.addEventListener("pageshow", onShow);
    return () => {
      closed = true;
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("pagehide", leave);
      window.removeEventListener("pageshow", onShow);
      leave();
      channelRef.current = null;
      setPeers([]);
    };
  }, [uid, gen]);

  // Вернулись в NEXA после долгого фона. Пока приложение было «заморожено», соединение
  // могло тихо умереть, а его таймер переподключения — не сработать.
  // - канала нет или он закрыт — создаём заново;
  // - соединения нет — поднимаем его: канал сам войдёт снова (придёт SUBSCRIBED, см. выше).
  //   Пересоздавать канал тут нельзя: библиотека вернёт тот же «сломанный» канал по имени,
  //   пока старый не отпущен (а отпустить его без связи она не может);
  // - всё живо — освежаем «кто в сети» и свои сведения
  const refresh = () => {
    if (!uid || !supabase || navigator.onLine === false) return;
    const ch = channelRef.current;
    if (!ch || ch.state === "closed") { setGen((g) => g + 1); return; }
    const rt = supabase.realtime;
    if (rt?.isConnected?.() === false) {
      if (rt.isConnecting?.() || rt.isDisconnecting?.()) return; // уже переподключается
      setStatus((s) => (s === "online" ? "connecting" : s));
      // Мёртвое соединение библиотека считает существующим и connect() пропускает —
      // сначала закрываем его (без связи это мгновенно), потом подключаемся
      Promise.resolve(rt.disconnect?.()).catch(() => {}).then(() => {
        if (channelRef.current === ch && navigator.onLine !== false) { try { rt.connect(); } catch {} }
      });
      return;
    }
    if (ch.state === "joined") {
      setPeers(flattenPresence(ch.presenceState()));
      ch.track(presence()).catch(() => {});
    }
  };

  /* Отправить событие протокола. Пауза 300 мс между сообщениями соблюдается
     сама: если отправляли только что — ждём. Возвращает true, если дошло до сервера */
  const emit = async (event, payload = {}) => {
    const ch = channelRef.current;
    if (!ch || statusRef.current !== "online" || !SCHEMAS[event]) return false;
    const waitMs = lastSent.current + SEND_GAP_MS - Date.now();
    lastSent.current = Math.max(Date.now(), lastSent.current + SEND_GAP_MS);
    if (waitMs > 0) await new Promise((r) => setTimeout(r, waitMs));
    const me = self.current;
    try {
      const res = await ch.send({ type: "broadcast", event, payload: { ...payload, from_device: me.device_id, from_name: me.name, ts: Date.now() } });
      return res === "ok";
    } catch { return false; }
  };

  const emitRef = useRef(null);
  emitRef.current = emit;

  /* Отправить текст или ссылку на устройство to (device_id; toName — для истории).
     Возвращает { ok, id } или { error }. Дальше статус в истории (sent):
     sending → sent (дошло до сервера) → delivered (устройство подтвердило) |
     off (там выключено) | unconfirmed (за 8 с подтверждения не пришло) | error */
  const send = async (text, to, toName) => {
    const t = String(text || "").trim();
    if (!t) return { error: "Напишите текст или вставьте ссылку" };
    if (t.length > TEXT_MAX) return { error: `Слишком длинно — до ${TEXT_MAX} символов` };
    if (!channelRef.current || status !== "online") return { error: "Нет связи — отправить не получилось" };
    if (Date.now() - lastSent.current < SEND_GAP_MS) return { error: "Чуть помедленнее — подождите секунду" };
    const id = newId();
    const rec = { id, text: t, to_device: to || null, to_name: toName || null, ts: Date.now(), status: "sending", sensitive: isSensitive(t) };
    setSent((list) => { const next = [rec, ...list].slice(0, INBOX_MAX); saveSent(next); return next; });
    const ok = await emit(EVENT_TEXT, { id, text: t, to_device: to || null });
    if (!ok) { patchSent(id, { status: "error" }); return { error: "Не дошло — попробуйте ещё раз" }; }
    patchSent(id, { status: "sent" });
    if (to) {
      ackTimers.current[id] = setTimeout(() => setSent((list) => {
        const x = list.find((y) => y.id === id);
        if (!x || x.status !== "sent") return list;
        const next = list.map((y) => (y.id === id ? { ...y, status: "unconfirmed" } : y));
        saveSent(next);
        return next;
      }), ACK_WAIT_MS);
    }
    return { ok: true, id };
  };

  const removeInbox = (id) => setInbox((list) => { const next = list.filter((x) => x.id !== id); saveInbox(next); return next; });
  const removeSent = (id) => setSent((list) => { const next = list.filter((x) => x.id !== id); saveSent(next); return next; });
  const clearInbox = () => { setInbox([]); saveInbox([]); };
  // Очистить всю историю передач на этом устройстве (полученное и отправленное)
  const clearFlow = () => { setInbox([]); saveInbox([]); setSent([]); saveSent([]); };

  /* Новые сведения об этом устройстве (заряд, сеть, место). Сразу запоминаем;
     в Presence уходят не чаще раза в SYS_GAP_MS — если раньше, отправка
     откладывается до конца паузы и уходит одна, самая свежая */
  const shareSys = (sys) => {
    sysRef.current = cleanSys(sys);
    clearTimeout(sysTimer.current);
    const push = () => {
      const ch = channelRef.current;
      if (!ch || statusRef.current !== "online") return; // при подключении уйдёт вместе с track
      sysSentAt.current = Date.now();
      ch.track(presence()).catch(() => {});
    };
    const wait = SYS_GAP_MS - (Date.now() - sysSentAt.current);
    if (wait <= 0) push(); else sysTimer.current = setTimeout(push, wait);
  };
  useEffect(() => () => clearTimeout(sysTimer.current), []);

  return { status, self: self.current, peers, inbox, sent, send, emit, removeInbox, removeSent, clearInbox, clearFlow, shareSys, refresh };
}
