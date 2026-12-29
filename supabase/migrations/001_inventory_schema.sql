-- ============================================================================
-- DrawerIndex: Full-Stack QR Inventory Schema for Supabase
-- Run this migration in the Supabase SQL Editor or via `supabase db push`.
-- ============================================================================

-- 1. Extensions
create extension if not exists pgcrypto;

-- 2. Drawers Table (each drawer has a unique QR code slug like A-01)
create table if not exists public.drawers (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z0-9][A-Z0-9_-]{1,24}$'),
  name text not null check (char_length(trim(name)) > 0),
  location text not null default '',
  zone text not null default 'General',
  description text not null default '',
  cover_photo_url text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. Items Table (items stored inside a specific drawer, with cloud photo URLs)
create table if not exists public.items (
  id uuid primary key default gen_random_uuid(),
  drawer_id uuid not null references public.drawers(id) on delete cascade,
  name text not null check (char_length(trim(name)) > 0),
  sku text not null default '',
  category text not null default 'General',
  quantity integer not null default 1 check (quantity >= 0),
  unit text not null default 'pcs',
  min_quantity integer not null default 0 check (min_quantity >= 0),
  condition text not null default 'Good'
    check (condition in ('New', 'Good', 'Worn', 'Needs Restock', 'Damaged')),
  notes text not null default '',
  photo_url text,
  tags text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 4. Multi-device Activity Log (powers live sync feed across devices)
create table if not exists public.inventory_activity (
  id uuid primary key default gen_random_uuid(),
  drawer_id uuid references public.drawers(id) on delete set null,
  item_id uuid references public.items(id) on delete set null,
  drawer_code text not null default '',
  action text not null,
  summary text not null,
  device_label text not null default 'Web Client',
  created_at timestamptz not null default now()
);

-- 5. Indexes for fast drawer cycling, QR lookup, and full-text search
create index if not exists idx_drawers_sort_order
  on public.drawers (sort_order asc, code asc);

create index if not exists idx_items_drawer_id
  on public.items (drawer_id);

create index if not exists idx_items_updated_at
  on public.items (updated_at desc);

create index if not exists idx_items_fulltext
  on public.items
  using gin (
    to_tsvector('english', coalesce(name, '') || ' ' || coalesce(sku, '') || ' ' || coalesce(category, '') || ' ' || coalesce(notes, ''))
  );

create index if not exists idx_activity_created_at
  on public.inventory_activity (created_at desc);

-- 6. Automatic updated_at triggers
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_drawers_updated_at on public.drawers;
create trigger trg_drawers_updated_at
  before update on public.drawers
  for each row execute function public.set_updated_at();

drop trigger if exists trg_items_updated_at on public.items;
create trigger trg_items_updated_at
  before update on public.items
  for each row execute function public.set_updated_at();

create or replace function public.touch_parent_drawer()
returns trigger
language plpgsql
as $$
declare
  target_drawer_id uuid;
begin
  target_drawer_id := coalesce(new.drawer_id, old.drawer_id);
  if target_drawer_id is not null then
    update public.drawers set updated_at = now() where id = target_drawer_id;
  end if;
  return coalesce(new, old);
end;
$$;

drop trigger if exists trg_items_touch_drawer on public.items;
create trigger trg_items_touch_drawer
  after insert or update or delete on public.items
  for each row execute function public.touch_parent_drawer();

-- 7. Row-Level Security (RLS)
-- Configured for a public-facing QR inventory where any device can scan, view,
-- and update stock in real time. To restrict writes to signed-in users later,
-- replace `using (true) with check (true)` on write policies with
-- `using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated')`.
alter table public.drawers enable row level security;
alter table public.items enable row level security;
alter table public.inventory_activity enable row level security;

drop policy if exists "Public read drawers" on public.drawers;
create policy "Public read drawers" on public.drawers
  for select using (true);

drop policy if exists "Public write drawers" on public.drawers;
create policy "Public write drawers" on public.drawers
  for all using (true) with check (true);

drop policy if exists "Public read items" on public.items;
create policy "Public read items" on public.items
  for select using (true);

drop policy if exists "Public write items" on public.items;
create policy "Public write items" on public.items
  for all using (true) with check (true);

drop policy if exists "Public read activity" on public.inventory_activity;
create policy "Public read activity" on public.inventory_activity
  for select using (true);

drop policy if exists "Public write activity" on public.inventory_activity;
create policy "Public write activity" on public.inventory_activity
  for insert with check (true);

-- 8. Supabase Storage Bucket for Item & Drawer Photos
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'inventory-photos',
  'inventory-photos',
  true,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Public view inventory photos" on storage.objects;
create policy "Public view inventory photos"
  on storage.objects for select
  using (bucket_id = 'inventory-photos');

drop policy if exists "Public upload inventory photos" on storage.objects;
create policy "Public upload inventory photos"
  on storage.objects for insert
  with check (bucket_id = 'inventory-photos');

drop policy if exists "Public update inventory photos" on storage.objects;
create policy "Public update inventory photos"
  on storage.objects for update
  using (bucket_id = 'inventory-photos');

drop policy if exists "Public delete inventory photos" on storage.objects;
create policy "Public delete inventory photos"
  on storage.objects for delete
  using (bucket_id = 'inventory-photos');

-- 9. Multi-Device Sync via Supabase Realtime (Postgres Changes)
alter table public.drawers replica identity full;
alter table public.items replica identity full;
alter table public.inventory_activity replica identity full;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'drawers'
  ) then
    alter publication supabase_realtime add table public.drawers;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'items'
  ) then
    alter publication supabase_realtime add table public.items;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'inventory_activity'
  ) then
    alter publication supabase_realtime add table public.inventory_activity;
  end if;
end;
$$;
