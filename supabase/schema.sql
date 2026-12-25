-- Sille's Cookbook — Supabase schema
-- Every table is prefixed cb_ so it can live next to other apps in the same project.
-- Only people who joined with the secret book code can read or write anything.

create extension if not exists pgcrypto;

-- Members of the cookbook ---------------------------------------------------
create table if not exists public.cb_members (
  user_id   uuid primary key references auth.users(id) on delete cascade,
  joined_at timestamptz not null default now()
);

-- Secret join code (no policies = nobody can read it through the API)
create table if not exists public.cb_secret (
  id        int primary key default 1 check (id = 1),
  join_code text not null
);

create or replace function public.cb_is_member()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (select 1 from public.cb_members where user_id = auth.uid());
$$;

create or replace function public.cb_join(code text)
returns boolean
language plpgsql security definer
set search_path = public
as $$
begin
  if auth.uid() is null then return false; end if;
  if exists (select 1 from public.cb_secret where lower(trim(join_code)) = lower(trim(code))) then
    insert into public.cb_members(user_id) values (auth.uid()) on conflict do nothing;
    return true;
  end if;
  return false;
end;
$$;

revoke all on function public.cb_join(text) from public, anon;
revoke all on function public.cb_is_member() from public, anon;
grant execute on function public.cb_join(text) to authenticated;
grant execute on function public.cb_is_member() to authenticated;

-- Book settings (cover, theme…) ----------------------------------------------
create table if not exists public.cb_settings (
  id         int primary key default 1 check (id = 1),
  data       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- Jars (collections on the shelf) -------------------------------------------
create table if not exists public.cb_jars (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  emoji      text default '🍯',
  color      text default '#f6c6c6',
  image_path text,
  sort       int  default 0,
  created_at timestamptz not null default now()
);

-- Recipes --------------------------------------------------------------------
create table if not exists public.cb_recipes (
  id          uuid primary key default gen_random_uuid(),
  jar_id      uuid references public.cb_jars(id) on delete set null,
  title       text not null,
  emoji       text default '🍳',
  description text default '',
  tags        text[] default '{}',
  prep_min    int default 0,
  cook_min    int default 0,
  servings    int default 2,
  ingredients jsonb not null default '[]'::jsonb,   -- [{qty, unit, name}]
  steps       jsonb not null default '[]'::jsonb,   -- [{text, timer_min}]
  cover_path  text,
  favorite    boolean default false,
  created_by  uuid default auth.uid(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Little notes on a recipe ---------------------------------------------------
create table if not exists public.cb_notes (
  id         uuid primary key default gen_random_uuid(),
  recipe_id  uuid not null references public.cb_recipes(id) on delete cascade,
  body       text not null,
  color      text default 'yellow',
  style      jsonb not null default '{}'::jsonb,   -- note design (paper, colors, font…)
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Photos and voice memos -----------------------------------------------------
create table if not exists public.cb_media (
  id           uuid primary key default gen_random_uuid(),
  recipe_id    uuid not null references public.cb_recipes(id) on delete cascade,
  kind         text not null check (kind in ('photo','voice')),
  path         text not null,
  caption      text default '',
  duration_sec numeric,
  created_by   uuid default auth.uid(),
  created_at   timestamptz not null default now()
);

create index if not exists cb_recipes_jar_idx on public.cb_recipes(jar_id);
create index if not exists cb_notes_recipe_idx on public.cb_notes(recipe_id);
create index if not exists cb_media_recipe_idx on public.cb_media(recipe_id);

-- Row level security ---------------------------------------------------------
alter table public.cb_members  enable row level security;
alter table public.cb_secret   enable row level security;
alter table public.cb_settings enable row level security;
alter table public.cb_jars     enable row level security;
alter table public.cb_recipes  enable row level security;
alter table public.cb_notes    enable row level security;
alter table public.cb_media    enable row level security;

drop policy if exists cb_members_self on public.cb_members;
create policy cb_members_self on public.cb_members
  for select to authenticated using (user_id = (select auth.uid()));

do $$
declare t text;
begin
  foreach t in array array['cb_settings','cb_jars','cb_recipes','cb_notes','cb_media'] loop
    execute format('drop policy if exists %I on public.%I', t || '_members', t);
    execute format(
      'create policy %I on public.%I for all to authenticated using ((select public.cb_is_member())) with check ((select public.cb_is_member()))',
      t || '_members', t);
  end loop;
end $$;

-- Private storage bucket for photos + voice memos ----------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('cookbook', 'cookbook', false, 52428800,
        array['image/jpeg','image/png','image/webp','image/gif','image/heic','audio/webm','audio/mp4','audio/mpeg','audio/ogg','audio/wav','audio/aac','audio/x-m4a'])
on conflict (id) do nothing;

drop policy if exists cb_storage_read   on storage.objects;
drop policy if exists cb_storage_insert on storage.objects;
drop policy if exists cb_storage_update on storage.objects;
drop policy if exists cb_storage_delete on storage.objects;

create policy cb_storage_read on storage.objects for select to authenticated
  using (bucket_id = 'cookbook' and (select public.cb_is_member()));
create policy cb_storage_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'cookbook' and (select public.cb_is_member()));
create policy cb_storage_update on storage.objects for update to authenticated
  using (bucket_id = 'cookbook' and (select public.cb_is_member()));
create policy cb_storage_delete on storage.objects for delete to authenticated
  using (bucket_id = 'cookbook' and (select public.cb_is_member()));

insert into public.cb_settings(id, data) values (1, '{}'::jsonb) on conflict do nothing;

-- A few starter jars (edit or delete them in the app)
insert into public.cb_jars(name, emoji, color, sort)
select * from (values
  ('Sweet Treats','🍰','#f7c5cf',1),
  ('Breakfast','🥞','#f9dfa8',2),
  ('Cozy Dinners','🍲','#cfe3c4',3),
  ('Drinks','🍵','#c9dcf0',4)) v
where not exists (select 1 from public.cb_jars);

-- After running this, set your own secret book code (keep it out of GitHub):
--   insert into public.cb_secret(id, join_code) values (1, 'your-secret-code')
--   on conflict (id) do update set join_code = excluded.join_code;

-- Invite link + changing the code from the app's Settings (members only)
create or replace function public.cb_get_code()
returns text language sql stable security definer set search_path = public
as $$ select join_code from public.cb_secret where id = 1 and public.cb_is_member(); $$;

create or replace function public.cb_set_code(new_code text)
returns boolean language plpgsql security definer set search_path = public
as $$
begin
  if not public.cb_is_member() then return false; end if;
  if length(trim(coalesce(new_code, ''))) < 4 then return false; end if;
  update public.cb_secret set join_code = trim(new_code) where id = 1;
  return true;
end; $$;
revoke all on function public.cb_get_code() from public, anon;
revoke all on function public.cb_set_code(text) from public, anon;
grant execute on function public.cb_get_code() to authenticated;
grant execute on function public.cb_set_code(text) to authenticated;

-- Names shown on notes, voice memos and recipes ("— Sille 💕")
create table if not exists public.cb_profiles (
  user_id    uuid primary key references auth.users(id) on delete cascade default auth.uid(),
  name       text not null,
  emoji      text default '💕',
  updated_at timestamptz not null default now()
);
alter table public.cb_profiles enable row level security;
create policy cb_profiles_read on public.cb_profiles for select to authenticated
  using ((select public.cb_is_member()));
create policy cb_profiles_insert on public.cb_profiles for insert to authenticated
  with check (user_id = (select auth.uid()) and (select public.cb_is_member()));
create policy cb_profiles_update on public.cb_profiles for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- First person in becomes the owner without typing the code (only while the book is empty,
-- and only for accounts that existed before the cookbook was set up).
create or replace function public.cb_claim()
returns boolean language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null then return false; end if;
  if exists (select 1 from public.cb_members) then return false; end if;
  if not exists (select 1 from auth.users where id = auth.uid() and created_at < timestamptz '2026-12-24 21:00:00+00') then return false; end if;
  insert into public.cb_members(user_id) values (auth.uid()) on conflict do nothing;
  return true;
end; $$;
revoke all on function public.cb_claim() from public, anon;
grant execute on function public.cb_claim() to authenticated;

-- Hand-fixed ingredient keywords per recipe: {hide:[...], add:[...], map:{auto:fixed}}
alter table public.cb_recipes add column if not exists kw_edits jsonb not null default '{}'::jsonb;

-- "Recently deleted": deleting only marks things, so they can be restored
alter table public.cb_recipes add column if not exists deleted_at timestamptz;
alter table public.cb_notes   add column if not exists deleted_at timestamptz;
alter table public.cb_media   add column if not exists deleted_at timestamptz;
