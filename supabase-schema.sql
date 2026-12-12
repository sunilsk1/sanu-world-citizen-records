create table if not exists public.citizen_records (
  id text primary key check (id ~ '^CITIZEN-[A-Z0-9-]+$'),
  created_at timestamptz not null default now(),
  profile jsonb not null,
  constraint citizen_profile_is_object check (jsonb_typeof(profile) = 'object')
);

alter table public.citizen_records enable row level security;

drop policy if exists "Anyone can view citizen records"
on public.citizen_records;

create policy "Anyone can view citizen records"
on public.citizen_records
for select
to anon, authenticated
using (true);

drop policy if exists "Anyone can add fictional citizen records"
on public.citizen_records;

create policy "Anyone can add fictional citizen records"
on public.citizen_records
for insert
to anon, authenticated
with check (
  profile->>'id' = id
  and length(coalesce(profile->>'firstName', '')) between 1 and 35
  and length(coalesce(profile->>'lastName', '')) between 1 and 35
  and length(coalesce(profile->>'nickname', '')) <= 35
  and length(coalesce(profile->>'hometown', '')) <= 50
  and length(coalesce(profile->>'favoriteColor', '')) <= 30
  and length(coalesce(profile->>'activity', '')) <= 60
  and length(coalesce(profile->>'about', '')) <= 300
);

drop policy if exists "Anyone can edit fictional citizen records"
on public.citizen_records;

create policy "Anyone can edit fictional citizen records"
on public.citizen_records
for update
to anon, authenticated
using (true)
with check (
  profile->>'id' = id
  and length(coalesce(profile->>'firstName', '')) between 1 and 35
  and length(coalesce(profile->>'lastName', '')) between 1 and 35
  and length(coalesce(profile->>'nickname', '')) <= 35
  and length(coalesce(profile->>'hometown', '')) <= 50
  and length(coalesce(profile->>'favoriteColor', '')) <= 30
  and length(coalesce(profile->>'activity', '')) <= 60
  and length(coalesce(profile->>'about', '')) <= 300
);

grant select, insert, update on public.citizen_records to anon, authenticated;
