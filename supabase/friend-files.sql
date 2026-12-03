-- После friends.sql и files-storage.sql. Файлы остаются в хранилище отправителя.
create table if not exists public.friend_files (
 id uuid primary key default gen_random_uuid(),
 sender uuid not null references auth.users(id) on delete cascade,
 recipient uuid not null references auth.users(id) on delete cascade,
 file_id uuid not null references public.files(id) on delete cascade,
 name text not null, storage_path text not null,
 created_at timestamptz not null default now(),
 unique(sender,recipient,file_id), check(sender<>recipient)
);
alter table public.friend_files enable row level security;
create index if not exists friend_files_recipient_idx on public.friend_files(recipient,created_at desc);
drop policy if exists friend_files_read on public.friend_files;
create policy friend_files_read on public.friend_files for select to authenticated using (
 auth.uid() in(sender,recipient) and exists(select 1 from public.friendships f where f.status='accepted' and least(f.requester,f.recipient)=least(friend_files.sender,friend_files.recipient) and greatest(f.requester,f.recipient)=greatest(friend_files.sender,friend_files.recipient))
);
drop policy if exists friend_files_insert on public.friend_files;
create policy friend_files_insert on public.friend_files for insert to authenticated with check (auth.uid()=sender and false);
drop policy if exists friend_files_update on public.friend_files;
create policy friend_files_update on public.friend_files for update to authenticated using(auth.uid()=sender and false) with check(auth.uid()=sender and false);
drop policy if exists friend_files_delete on public.friend_files;
create policy friend_files_delete on public.friend_files for delete to authenticated using(auth.uid() in(sender,recipient));
grant select,delete on public.friend_files to authenticated;
revoke insert,update on public.friend_files from authenticated,anon;
revoke all on public.friend_files from anon;

create or replace function public.nexa_share_file(friend_id uuid, shared_file uuid) returns uuid
language plpgsql security definer set search_path=public,pg_temp as $$
declare me uuid:=auth.uid(); item public.files; result uuid;
begin
 if me is null then raise exception 'auth_required'; end if;
 perform pg_advisory_xact_lock(hashtextextended(me::text,702));
 -- Удаление дружбы дождётся вставки и затем удалит также эту передачу.
 perform id from public.friendships where status='accepted' and least(requester,recipient)=least(me,friend_id) and greatest(requester,recipient)=greatest(me,friend_id) for share;
 if not found then raise exception 'friend_required'; end if;
 select * into item from public.files where id=shared_file and user_id=me;
 if not found or item.storage_path is null or item.storage_path not like me::text || '/%' or not exists(select 1 from storage.objects where bucket_id='nexa-files' and name=item.storage_path) then raise exception 'file_not_ready'; end if;
 select id into result from public.friend_files where sender=me and recipient=friend_id and file_id=shared_file;
 if result is not null then return result; end if;
 if (select count(*) from public.friend_files where sender=me)>=500 then raise exception 'share_limit'; end if;
 insert into public.friend_files(sender,recipient,file_id,name,storage_path) values(me,friend_id,item.id,item.name,item.storage_path) returning id into result;
 return result;
end $$;
revoke all on function public.nexa_share_file(uuid,uuid) from public,anon;
grant execute on function public.nexa_share_file(uuid,uuid) to authenticated;
drop policy if exists friend_files_download on storage.objects;
create policy friend_files_download on storage.objects for select to authenticated using (
 bucket_id='nexa-files' and exists(select 1 from public.friend_files s where s.recipient=auth.uid() and s.storage_path=storage.objects.name)
);
-- При удалении дружбы убирается и список переданных файлов.
create or replace function public.nexa_unshare_friends() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
 delete from public.friend_files where least(sender,recipient)=least(old.requester,old.recipient) and greatest(sender,recipient)=greatest(old.requester,old.recipient);
 return old;
end $$;
revoke all on function public.nexa_unshare_friends() from public,anon,authenticated;
drop trigger if exists nexa_unshare_friends on public.friendships;
create trigger nexa_unshare_friends after delete on public.friendships for each row execute function public.nexa_unshare_friends();
