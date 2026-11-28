-- Step 1b: per-user theme preference. Additive; no existing columns or data are changed.
create table if not exists public.user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  theme text not null default 'aurum',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint user_settings_theme_valid check (theme in ('auto','aurum','ember','abyss','verdant','rose-dusk','parchment','porcelain','sage-paper','blush-linen','mist-lavender'))
);
alter table public.user_settings enable row level security;
drop policy if exists "Users can read their own theme setting" on public.user_settings;
create policy "Users can read their own theme setting" on public.user_settings for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Users can insert their own theme setting" on public.user_settings;
create policy "Users can insert their own theme setting" on public.user_settings for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "Users can update their own theme setting" on public.user_settings;
create policy "Users can update their own theme setting" on public.user_settings for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
