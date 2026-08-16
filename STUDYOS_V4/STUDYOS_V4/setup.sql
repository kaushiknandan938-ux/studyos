-- STUDYOS V3 DATABASE
-- Run this entire file in Supabase SQL Editor.
-- These policies make each student's rows visible only to that student.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null default 'Student',
  grade text not null default 'Class 11',
  stream text not null default 'General',
  goal text not null default 'School exams',
  subjects text[] not null default array['Biology','Physics','Chemistry'],
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  subject text not null default 'General',
  time text not null default '25 min',
  priority text not null default 'Medium',
  done boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.study_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  started_at timestamptz not null default now(),
  duration_seconds integer not null default 0 check (duration_seconds >= 0),
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.tasks enable row level security;
alter table public.study_sessions enable row level security;

-- Profiles
 drop policy if exists "profiles_select_own" on public.profiles;
 create policy "profiles_select_own" on public.profiles for select using (auth.uid() = id);
 drop policy if exists "profiles_insert_own" on public.profiles;
 create policy "profiles_insert_own" on public.profiles for insert with check (auth.uid() = id);
 drop policy if exists "profiles_update_own" on public.profiles;
 create policy "profiles_update_own" on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);

-- Tasks
 drop policy if exists "tasks_select_own" on public.tasks;
 create policy "tasks_select_own" on public.tasks for select using (auth.uid() = user_id);
 drop policy if exists "tasks_insert_own" on public.tasks;
 create policy "tasks_insert_own" on public.tasks for insert with check (auth.uid() = user_id);
 drop policy if exists "tasks_update_own" on public.tasks;
 create policy "tasks_update_own" on public.tasks for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
 drop policy if exists "tasks_delete_own" on public.tasks;
 create policy "tasks_delete_own" on public.tasks for delete using (auth.uid() = user_id);

-- Focus sessions
 drop policy if exists "sessions_select_own" on public.study_sessions;
 create policy "sessions_select_own" on public.study_sessions for select using (auth.uid() = user_id);
 drop policy if exists "sessions_insert_own" on public.study_sessions;
 create policy "sessions_insert_own" on public.study_sessions for insert with check (auth.uid() = user_id);

create index if not exists tasks_user_id_idx on public.tasks(user_id);
create index if not exists sessions_user_id_idx on public.study_sessions(user_id);
create index if not exists sessions_started_at_idx on public.study_sessions(started_at);


-- AI conversation history
create table if not exists public.ai_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('user','assistant')),
  content text not null,
  created_at timestamptz not null default now()
);

alter table public.ai_messages enable row level security;

drop policy if exists "ai_messages_select_own" on public.ai_messages;
create policy "ai_messages_select_own" on public.ai_messages for select using (auth.uid() = user_id);
drop policy if exists "ai_messages_insert_own" on public.ai_messages;
create policy "ai_messages_insert_own" on public.ai_messages for insert with check (auth.uid() = user_id);
create index if not exists ai_messages_user_created_idx on public.ai_messages(user_id, created_at);
