-- Друзья: публичны только выбранное имя и NEXA ID. Почта и устройства недоступны.
create table if not exists public.friend_profiles (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  nexa_id text not null unique default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)),
  name text not null check (char_length(btrim(name)) between 1 and 40),
  created_at timestamptz not null default now(),
  constraint friend_id_format check (nexa_id ~ '^[A-Z0-9]{12}$')
);
create table if not exists public.friendships (
  id uuid primary key default gen_random_uuid(),
  requester uuid not null default auth.uid() references public.friend_profiles(user_id) on delete cascade,
  recipient uuid not null references public.friend_profiles(user_id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  check (requester <> recipient)
);
create unique index if not exists friendship_pair on public.friendships (least(requester, recipient), greatest(requester, recipient));
create index if not exists friendship_recipient on public.friendships (recipient);
alter table public.friend_profiles enable row level security;
alter table public.friendships enable row level security;

drop policy if exists friend_read on public.friendships;
create policy friend_read on public.friendships for select to authenticated using (auth.uid() in (requester, recipient));
drop policy if exists friend_invite on public.friendships;
create policy friend_invite on public.friendships for insert to authenticated with check (auth.uid() = requester and status = 'pending');
drop policy if exists friend_accept on public.friendships;
create policy friend_accept on public.friendships for update to authenticated using (auth.uid() = recipient and status = 'pending') with check (auth.uid() = recipient and status = 'accepted');
drop policy if exists friend_remove on public.friendships;
create policy friend_remove on public.friendships for delete to authenticated using (auth.uid() in (requester, recipient));

drop policy if exists friend_profile_read on public.friend_profiles;
create policy friend_profile_read on public.friend_profiles for select to authenticated using (
  auth.uid() = user_id or exists (select 1 from public.friendships f where auth.uid() in (f.requester, f.recipient) and user_id in (f.requester, f.recipient))
);
drop policy if exists friend_profile_add on public.friend_profiles;
create policy friend_profile_add on public.friend_profiles for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists friend_profile_edit on public.friend_profiles;
create policy friend_profile_edit on public.friend_profiles for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists friend_profile_remove on public.friend_profiles;
create policy friend_profile_remove on public.friend_profiles for delete to authenticated using (auth.uid() = user_id);

-- Участники и время не меняются при принятии; лимит действует и при прямом запросе к базе.
create or replace function public.nexa_friend_guard() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'UPDATE' then
    if new.id <> old.id or new.requester <> old.requester or new.recipient <> old.recipient or new.created_at <> old.created_at then
      raise exception 'friend_immutable';
    end if;
  else
    perform pg_advisory_xact_lock(hashtextextended(least(new.requester, new.recipient)::text, 701));
    perform pg_advisory_xact_lock(hashtextextended(greatest(new.requester, new.recipient)::text, 701));
    if (select count(*) from public.friendships where new.requester in (requester, recipient)) >= 200
       or (select count(*) from public.friendships where new.recipient in (requester, recipient)) >= 200 then
      raise exception 'friend_limit';
    end if;
    new.created_at := now();
  end if;
  return new;
end $$;
drop trigger if exists nexa_friend_guard on public.friendships;
create trigger nexa_friend_guard before insert or update on public.friendships for each row execute function public.nexa_friend_guard();

create or replace function public.nexa_friend_profile_guard() returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if new.user_id <> old.user_id or new.nexa_id <> old.nexa_id or new.created_at <> old.created_at then raise exception 'profile_immutable'; end if;
  return new;
end $$;
drop trigger if exists nexa_friend_profile_guard on public.friend_profiles;
create trigger nexa_friend_profile_guard before update on public.friend_profiles for each row execute function public.nexa_friend_profile_guard();

-- Поиск отдаёт максимум 20 имён, без доступа к таблице всех пользователей.
create or replace function public.nexa_find_friends(query text)
returns table(user_id uuid, nexa_id text, name text)
language plpgsql security definer set search_path = public, pg_temp as $$
declare q text := btrim(query);
begin
  if auth.uid() is null then raise exception 'auth_required'; end if;
  if char_length(q) < 3 or char_length(q) > 60 then return; end if;
  return query select p.user_id, p.nexa_id, p.name from public.friend_profiles p
    where p.user_id <> auth.uid() and (p.nexa_id = upper(replace(q, ' ', '')) or position(lower(q) in lower(p.name)) > 0)
    order by (p.nexa_id = upper(replace(q, ' ', ''))) desc, p.name, p.user_id limit 20;
end $$;
revoke all on function public.nexa_find_friends(text) from public, anon;
grant execute on function public.nexa_find_friends(text) to authenticated;
revoke all on function public.nexa_friend_guard() from public, anon, authenticated;
revoke all on function public.nexa_friend_profile_guard() from public, anon, authenticated;
grant select, insert, update, delete on public.friend_profiles, public.friendships to authenticated;
