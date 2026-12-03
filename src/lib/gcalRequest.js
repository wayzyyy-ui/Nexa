// После долгого фона сервер может отклонить прежний токен: обновляем вход один раз.
export async function calendarRequest(auth, url, body, request = fetch) {
  if (!auth) return { code: 401, data: { reason: "auth" } };
  const session = (await auth.getSession())?.data?.session;
  const send = async (token) => {
    if (!token) return { code: 401, data: { reason: "auth" } };
    const res = await request(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(body), signal: AbortSignal.timeout(25000),
    });
    return { code: res.status, data: await res.json().catch(() => ({})) };
  };
  const result = await send(session?.access_token);
  if (result.code !== 401 || !session) return result;
  const refreshed = await auth.refreshSession();
  const next = refreshed?.data?.session;
  if (refreshed?.error || !next || next.user?.id !== session.user?.id) return result;
  return send(next.access_token);
}
