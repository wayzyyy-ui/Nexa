// Таймер действует до конца тела ответа. fetch сам завершается уже при получении заголовков.
export async function fetchWithTimeout(input, init = {}, ms = 25000) {
  const ctl = new AbortController();
  const outer = init.signal ?? input?.signal;
  const abort = () => ctl.abort(outer.reason);
  const timer = setTimeout(() => ctl.abort(new DOMException("network timeout", "TimeoutError")), ms);
  const clear = () => {
    clearTimeout(timer);
    outer?.removeEventListener("abort", abort);
  };
  if (outer?.aborted) abort();
  else outer?.addEventListener("abort", abort, { once: true });
  ctl.signal.addEventListener("abort", clear, { once: true });
  try {
    const res = await fetch(input, { ...init, signal: ctl.signal });
    if (!res.body) { clear(); return res; }
    // Supabase читает JSON через text()/json(). Не копируем ответ в память целиком.
    const reader = res.body.getReader();
    const body = new ReadableStream({
      async pull(stream) {
        try {
          const { value, done } = await reader.read();
          if (done) { clear(); stream.close(); }
          else stream.enqueue(value);
        } catch (e) {
          clear();
          stream.error(ctl.signal.aborted ? ctl.signal.reason : e);
        }
      },
      cancel(reason) { clear(); return reader.cancel(reason); },
    });
    return new Response(body, { status: res.status, statusText: res.statusText, headers: res.headers });
  } catch (e) {
    clear();
    throw ctl.signal.aborted ? ctl.signal.reason : e;
  }
}

export const isTimeout = (e) => e?.name === "TimeoutError" || /network timeout/i.test(String(e?.message || ""));

// После коротких повторов оставляем редкие проверки сети. Разносим таблицы по времени.
export const RETRY_DELAYS_MS = [3000, 10000, 30000];
export function retryDelay(kind, attempt, random = Math.random) {
  if (kind !== "network" && kind !== "server") return null;
  if (attempt < RETRY_DELAYS_MS.length) return RETRY_DELAYS_MS[attempt] + Math.floor(random() * 1000);
  if (kind === "server") return null;
  return Math.min(60000 * 2 ** (attempt - RETRY_DELAYS_MS.length), 180000) + Math.floor(random() * 10000);
}
