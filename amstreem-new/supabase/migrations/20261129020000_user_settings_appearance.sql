create table if not exists amstreem.user_settings(
 user_id uuid primary key references auth.users(id) on delete cascade,
 theme text not null default 'aurum' check(theme in ('aurum','ember','abyss','verdant','rose-dusk','parchment','porcelain','sage-paper','blush-linen','mist-lavender','auto')),
 accent_hue_shift integer not null default 0 check(accent_hue_shift between -30 and 30),
 ambient_light integer not null default 35 check(ambient_light between 0 and 100),
 density text not null default 'comfortable' check(density in ('comfortable','compact')),
 motion text not null default 'full' check(motion in ('full','reduced','off')),
 ui_v2 boolean not null default true,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
alter table amstreem.user_settings enable row level security;
drop policy if exists user_settings_owner_all on amstreem.user_settings;
create policy user_settings_owner_all on amstreem.user_settings for all to authenticated
 using((select auth.uid())=user_id) with check((select auth.uid())=user_id);
grant select,insert,update on amstreem.user_settings to authenticated;
revoke all on amstreem.user_settings from anon;
