-- Ответы и почта для дипломного исследования. Выполнить в Supabase SQL Editor.
-- Только сервер записывает и читает; открытый сайт не получает доступ к таблице.
create table if not exists public.research_survey (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  answers jsonb not null check (jsonb_typeof(answers) = 'object' and pg_column_size(answers) <= 8192)
);
-- Можно повторно выполнить после первой версии: старые ответы остаются без почты.
alter table public.research_survey add column if not exists email text
  check (email is null or (char_length(email) between 3 and 254 and email !~ '[[:space:]]'));
alter table public.research_survey add column if not exists consent_at timestamptz;
-- Прежние анкеты не смешиваем с новым набором из 12 вопросов.
alter table public.research_survey add column if not exists survey_version integer not null default 1;
alter table public.research_survey drop constraint if exists research_survey_answers_check;
alter table public.research_survey add constraint research_survey_answers_check
  check (jsonb_typeof(answers) = 'object' and pg_column_size(answers) <= 8192);
create index if not exists research_survey_created_at_idx on public.research_survey (created_at desc);
-- Одна анкета на почту, даже при одновременной отправке из двух вкладок.
-- Старые строки без почты разрешены. Если уже есть повторы, индекс не создастся:
-- сначала проверьте их вручную; этот файл ничего не удаляет и не перезаписывает.
create unique index if not exists research_survey_email_unique_idx
  on public.research_survey (lower(btrim(email))) where email is not null;
alter table public.research_survey enable row level security;
revoke all on public.research_survey from anon, authenticated;
grant select, insert on public.research_survey to service_role;
