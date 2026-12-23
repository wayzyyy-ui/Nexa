// Настоящий локальный Postgres: RLS и смена состояния приглашений без доступа к production.
import EmbeddedPostgres from "embedded-postgres";
import pg from "pg";
import fs from "node:fs";
import os from "node:os";
import net from "node:net";
import path from "node:path";
import assert from "node:assert/strict";

const port = await new Promise((resolve) => { const socket = net.createServer().listen(0, () => { const p = socket.address().port; socket.close(() => resolve(p)); }); });
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nexa-friends-test-"));
const server = new EmbeddedPostgres({ databaseDir: dir, user: "postgres", password: "pw", port, persistent: false, initdbFlags: ["--encoding=UTF8", "--no-locale"] });
let db;
let count = 0;
const check = (name, value) => { assert.ok(value, name); count++; };
try {
  await server.initialise(); await server.start();
  db = new pg.Client({ host: "localhost", port, user: "postgres", password: "pw", database: "postgres", connectionTimeoutMillis: 10000, query_timeout: 10000 }); await db.connect();
  await db.query(`create role anon nologin; create role authenticated nologin; create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth, public to anon, authenticated;
    grant execute on function auth.uid() to anon, authenticated;
    alter default privileges in schema public grant all on tables to anon, authenticated;`);
  const sql = fs.readFileSync(new URL("../friends.sql", import.meta.url), "utf8");
  await db.query(sql); await db.query(sql);
  await db.query(`create schema storage; grant usage on schema storage to authenticated;
    create table public.files(id uuid primary key, user_id uuid, name text, storage_path text);
    create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text);
    alter table storage.objects enable row level security; grant select on storage.objects to authenticated;
    create policy own_files on storage.objects for select to authenticated using (name like auth.uid()::text || '/%');`);
  const fileSql = fs.readFileSync(new URL("../friend-files.sql", import.meta.url), "utf8");
  await db.query(fileSql); await db.query(fileSql);
  const A = "00000000-0000-0000-0000-00000000000a", B = "00000000-0000-0000-0000-00000000000b", C = "00000000-0000-0000-0000-00000000000c";
  await db.query("insert into auth.users values ($1), ($2), ($3)", [A, B, C]);
  const as = async (uid, query, values = []) => {
    await db.query("begin");
    try { await db.query("select set_config('request.jwt.claim.sub', $1, true)", [uid || ""]); await db.query(`set local role ${uid ? "authenticated" : "anon"}`);
      const r = await db.query(query, values); await db.query("commit"); return r;
    } catch (e) { await db.query("rollback"); return { error: e.code, message: e.message }; }
  };
  check("создание своего профиля", !(await as(A, "insert into friend_profiles(name) values ('Наиль')")).error);
  check("создание второго профиля", !(await as(B, "insert into friend_profiles(name) values ('Друг')")).error);
  check("нельзя создать чужой профиль", !!(await as(C, "insert into friend_profiles(user_id,name) values ($1,'Чужой')", [A])).error);
  check("нет списка всех профилей", (await as(C, "select * from friend_profiles")).rows.length === 0);
  check("без входа поиск запрещён", !!(await as(null, "select * from nexa_find_friends('Наиль')")).error);
  check("пустой поиск не раскрывает людей", (await as(C, "select * from nexa_find_friends('')")).rows.length === 0);
  const found = await as(A, "select * from nexa_find_friends('Друг')");
  check("поиск по имени", found.rows.length === 1 && found.rows[0].user_id === B);
  check("поиск не возвращает почту", Object.keys(found.rows[0]).sort().join() === "name,nexa_id,user_id");
  check("поиск по ID", (await as(A, "select * from nexa_find_friends($1)", [found.rows[0].nexa_id])).rows.length === 1);
  check("нельзя пригласить от чужого имени", !!(await as(C, "insert into friendships(requester,recipient) values ($1,$2)", [A, B])).error);
  check("нельзя сразу принять своё приглашение", !!(await as(A, "insert into friendships(recipient,status) values ($1,'accepted')", [B])).error);
  const invitation = await as(A, "insert into friendships(recipient) values ($1) returning id", [B]);
  check("своё приглашение создано", !invitation.error);
  const id = invitation.rows[0].id;
  const file = "00000000-0000-0000-0002-000000000001", foreignFile = "00000000-0000-0000-0002-000000000002";
  await db.query("insert into files values ($1,$2::uuid,'A.txt',$2::text || '/a'),($3,$4::uuid,'C.txt',$4::text || '/c')", [file, A, foreignFile, C]);
  await db.query("insert into storage.objects(bucket_id,name) values ('nexa-files',$1),('nexa-files',$2)", [`${A}/a`, `${C}/c`]);
  check("ожидающее приглашение не даёт отправлять файлы", !!(await as(A, "select nexa_share_file($1,$2)", [B, file])).error);
  check("третьему человеку недоступно", (await as(C, "select * from friendships")).rows.length === 0);
  check("отправитель не принимает сам", (await as(A, "update friendships set status='accepted' where id=$1 returning id", [id])).rows.length === 0);
  check("нельзя подменить участника", !!(await as(B, "update friendships set requester=$1,status='accepted' where id=$2", [C, id])).error);
  check("получатель принимает", (await as(B, "update friendships set status='accepted' where id=$1 returning id", [id])).rows.length === 1);
  check("нельзя отправить чужой файл", !!(await as(A, "select nexa_share_file($1,$2)", [B, foreignFile])).error);
  check("аноним не отправляет", !!(await as(null, "select nexa_share_file($1,$2)", [B, file])).error);
  check("другу можно отправить свой файл", !(await as(A, "select nexa_share_file($1,$2)", [B, file])).error);
  await as(A, "select nexa_share_file($1,$2)", [B, file]);
  check("повторная отправка не создаёт дубль", (await as(B, "select * from friend_files")).rows.length === 1);
  check("третий не видит передачи", (await as(C, "select * from friend_files")).rows.length === 0);
  check("друг скачивает только переданный файл", (await as(B, "select * from storage.objects")).rows.length === 1);
  check("посторонний не скачивает переданное", (await as(C, "select * from storage.objects where name=$1", [`${A}/a`])).rows.length === 0);
  check("нельзя подделать передачу прямой записью", !!(await as(A, "insert into friend_files(sender,recipient,file_id,name,storage_path) values ($1,$2,$3,'fake',$4)", [A, C, file, `${A}/a`])).error);
  check("обратный дубль запрещён", !!(await as(B, "insert into friendships(recipient) values ($1)", [A])).error);
  check("NEXA ID неизменяем", !!(await as(A, "update friend_profiles set nexa_id='ABCDEFGHIJKL' where user_id=$1", [A])).error);
  check("принятую связь нельзя вернуть в ожидание", (await as(B, "update friendships set status='pending' where id=$1 returning id", [id])).rows.length === 0);
  check("чужой не удаляет", (await as(C, "delete from friendships where id=$1 returning id", [id])).rows.length === 0);
  check("участник удаляет", (await as(A, "delete from friendships where id=$1 returning id", [id])).rows.length === 1);
  check("удаление дружбы убирает передачи", (await db.query("select * from friend_files")).rows.length === 0);
  check("после удаления дружбы нет доступа к содержимому", (await as(B, "select * from storage.objects")).rows.length === 0);
  await as(A, "insert into friendships(recipient) values ($1)", [B]);
  await as(B, "delete from friend_profiles where user_id=$1", [B]);
  check("удаление профиля убирает связи", (await as(A, "select * from friendships")).rows.length === 0);
  // Лимит нельзя обойти, отправляя запрос напрямую.
  await db.query("insert into auth.users select gen_random_uuid() from generate_series(1,201)");
  await db.query("insert into friend_profiles(user_id,name) select id,'Проверка' from auth.users where id not in ($1,$2,$3)", [A, B, C]);
  await db.query("insert into friendships(requester,recipient) select $1,user_id from friend_profiles where user_id<>$1 limit 200", [A]);
  const target = (await db.query("select user_id from friend_profiles where user_id<>$1 and user_id not in (select recipient from friendships) limit 1", [A])).rows[0].user_id;
  check("лимит 200 связей", !!(await as(A, "insert into friendships(recipient) values ($1)", [target])).error);
  console.log(`Друзья: ${count} проверок пройдено`);
} catch (error) { console.error(error); process.exitCode = 1; }
finally {
  try { await db?.end(); } catch (error) { console.error(error); process.exitCode = 1; }
  try { await server.stop(); } catch (error) {
    // На Windows процесс уже остановлен, но антивирус может ещё держать временную папку.
    if (!server.process && ["EBUSY", "EPERM", "ENOTEMPTY"].includes(error.code)) {
      try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); }
      catch { console.warn("Временная папка Postgres занята; проверки завершены"); }
    } else { console.error(error); process.exitCode = 1; }
  }
}
// async-exit-hook у embedded-postgres сбрасывает exitCode при beforeExit.
process.exit(process.exitCode || 0);
