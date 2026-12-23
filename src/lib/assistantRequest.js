// Нельзя повторять POST вслепую: ответ мог уже начаться и занять квоту.
// Исключение — явный отказ 401 до генерации, только для того же пользователя.
async function sessionFor(auth, refresh, signal) {
  if (!auth) return null;
  if (signal?.aborted) throw signal.reason;
  let timer, abort;
  try {
    const stop = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new DOMException("network timeout", "TimeoutError")), 10000);
      abort = () => reject(signal.reason);
      signal?.addEventListener("abort", abort, { once: true });
    });
    const result = await Promise.race([refresh ? auth.refreshSession() : auth.getSession(), stop]);
    if (result?.error) throw result.error;
    return result?.data?.session;
  } catch (e) {
    if (signal?.aborted) throw signal.reason;
    const invalid = [400, 401, 403].includes(e?.status);
    throw Object.assign(new Error("session"), {
      userMessage: invalid ? "Войдите в аккаунт заново." : "Не удалось проверить вход. Проверьте связь и повторите вопрос.",
    });
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", abort);
  }
}

export async function assistantRequest(auth, url, payload, signal, uid, request = fetch) {
  const session = await sessionFor(auth, false, signal);
  if (uid && (!session?.access_token || session.user?.id !== uid)) {
    throw Object.assign(new Error("session"), { userMessage: "Проверьте вход в аккаунт и повторите вопрос." });
  }
  const body = JSON.stringify(payload);
  const send = (token) => request(url, {
    method: "POST", cache: "no-store", signal, body,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) },
  });
  const result = await send(session?.access_token);
  if (result.status !== 401 || !session?.user?.id) return result;
  const next = await sessionFor(auth, true, signal);
  if (!next?.access_token || next.user?.id !== session.user.id || next.access_token === session.access_token) return result;
  await result.body?.cancel().catch(() => {});
  return send(next.access_token);
}
