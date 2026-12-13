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
  and (
    profile->>'photoPath' is null
    or profile->>'photoPath' ~ ('^' || id || '/[a-z0-9-]+[.](jpg|png|gif|webp)$')
  )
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
  and (
    profile->>'photoPath' is null
    or profile->>'photoPath' ~ ('^' || id || '/[a-z0-9-]+[.](jpg|png|gif|webp)$')
  )
);

grant select, insert, update on public.citizen_records to anon, authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'sanu-world-census-2027-photos',
  'sanu-world-census-2027-photos',
  true,
  2097152,
  array['image/jpeg', 'image/png', 'image/gif', 'image/webp']
)
on conflict (id) do update
set name = excluded.name,
    public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Anyone can view Sanu World census photos"
on storage.objects;

create policy "Anyone can view Sanu World census photos"
on storage.objects
for select
to anon, authenticated
using (bucket_id = 'sanu-world-census-2027-photos');

drop policy if exists "Anyone can upload Sanu World census photos"
on storage.objects;

create policy "Anyone can upload Sanu World census photos"
on storage.objects
for insert
to anon, authenticated
with check (bucket_id = 'sanu-world-census-2027-photos');

drop policy if exists "Anyone can update Sanu World census photos"
on storage.objects;

create policy "Anyone can update Sanu World census photos"
on storage.objects
for update
to anon, authenticated
using (bucket_id = 'sanu-world-census-2027-photos')
with check (bucket_id = 'sanu-world-census-2027-photos');

drop policy if exists "Anyone can remove Sanu World census photos"
on storage.objects;

create policy "Anyone can remove Sanu World census photos"
on storage.objects
for delete
to anon, authenticated
using (bucket_id = 'sanu-world-census-2027-photos');
