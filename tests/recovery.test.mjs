import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { assistantRequest } from "../src/lib/assistantRequest.js";
import { fetchWithTimeout, retryDelay, isTimeout } from "../src/lib/net.js";

test("обрыв после заголовков не оставляет чтение в ожидании", { timeout: 4000 }, async () => {
  const server = createServer((req, res) => {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.write("[");
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    const res = await fetchWithTimeout("http://127.0.0.1:" + server.address().port, {}, 700);
    assert.equal(res.status, 200);
    await assert.rejects(res.json(), isTimeout);
  } finally { server.closeAllConnections(); server.close(); }
});

test("обычная отмена не превращается в таймаут", async () => {
  const ctl = new AbortController();
  ctl.abort();
  await assert.rejects(fetchWithTimeout("data:,test", { signal: ctl.signal }), { name: "AbortError" });
});

test("после трёх ошибок сети повторы продолжаются редко и только для временных сбоев", () => {
  assert.deepEqual([0,1,2,3,4,5,20].map(n => retryDelay("network", n, () => 0)),
    [3000,10000,30000,60000,120000,180000,180000]);
  for (const kind of ["auth", "offline", "denied", "setup", "rejected"]) assert.equal(retryDelay(kind, 0), null);
  assert.equal(retryDelay("server", 3), null);
});

const session = (token, id = "u") => ({ data: { session: { access_token: token, user: { id } } } });
const auth = { getSession: async () => session("a"), refreshSession: async () => session("b") };
const ask = (client, send, signal) => assistantRequest(client, "/api/chat", { message: "тест" }, signal, "u", send);

test("401 до генерации — ровно один повтор с новым ключом того же пользователя", async () => {
  const calls = [];
  const res = await ask(auth, async (_, opts) => {
    calls.push(opts.headers.Authorization);
    return new Response(null, { status: 401 });
  });
  assert.equal(res.status, 401);
  assert.deepEqual(calls, ["Bearer a", "Bearer b"]);
});
test("нельзя пересылать вопрос после смены аккаунта", async () => {
  let calls = 0;
  await ask({ ...auth, refreshSession: async () => session("b", "other") }, async () => {
    calls++; return new Response(null, { status: 401 });
  });
  assert.equal(calls, 1);
});
test("429 и 503 не дублируют платный запрос", async () => {
  for (const status of [429,503]) {
    let calls = 0;
    await ask(auth, async () => { calls++; return new Response(null, { status }); });
    assert.equal(calls, 1);
  }
});
test("зависшее получение сессии можно остановить до отправки", async () => {
  const ctl = new AbortController();
  const result = ask({ getSession: () => new Promise(() => {}) }, assert.fail, ctl.signal);
  ctl.abort();
  await assert.rejects(result, { name: "AbortError" });
});
