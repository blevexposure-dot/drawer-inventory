-- ============================================================================
-- Migration 002: Utility Truck Compartments, Multi-Layer Photos & Tool Links
-- Run this after 001_inventory_schema.sql (safe / idempotent to re-run).
-- ============================================================================

-- 1. Add compartment bay column to drawers (e.g. "Bay 1 · Front", "Bay 2 · Mid")
alter table public.drawers
  add column if not exists compartment text not null default 'Bay 1';

-- 2. Add multi-angle / multi-layer extra photos JSONB array to items
alter table public.items
  add column if not exists extra_photos jsonb not null default '[]'::jsonb;

-- 3. Multi-Layer Drawer Photos Table (Bay Exterior, Layer 1 Top Tray, Layer 2 Lower Tray, etc.)
create table if not exists public.drawer_photos (
  id uuid primary key default gen_random_uuid(),
  drawer_id uuid not null references public.drawers(id) on delete cascade,
  layer_label text not null check (char_length(trim(layer_label)) > 0),
  layer_order integer not null default 1,
  photo_url text not null,
  caption text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_drawer_photos_drawer_order
  on public.drawer_photos (drawer_id, layer_order asc, created_at asc);

-- 4. Associated Tool Links Table (Manuals, Reorder URLs, Spec Sheets, Videos, Warranty)
create table if not exists public.item_links (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.items(id) on delete cascade,
  label text not null check (char_length(trim(label)) > 0),
  url text not null check (url ~* '^https?://'),
  link_type text not null default 'Other'
    check (link_type in ('Manual', 'Reorder', 'Spec Sheet', 'Video', 'Warranty', 'Other')),
  created_at timestamptz not null default now()
);

create index if not exists idx_item_links_item_id
  on public.item_links (item_id, created_at asc);

-- 5. Row-Level Security (public QR scan & update policies)
alter table public.drawer_photos enable row level security;
alter table public.item_links enable row level security;

drop policy if exists "Public read drawer photos" on public.drawer_photos;
create policy "Public read drawer photos" on public.drawer_photos
  for select using (true);

drop policy if exists "Public write drawer photos" on public.drawer_photos;
create policy "Public write drawer photos" on public.drawer_photos
  for all using (true) with check (true);

drop policy if exists "Public read item links" on public.item_links;
create policy "Public read item links" on public.item_links
  for select using (true);

drop policy if exists "Public write item links" on public.item_links;
create policy "Public write item links" on public.item_links
  for all using (true) with check (true);

-- 6. Multi-Device Realtime Sync for Photo Layers & Tool Links
alter table public.drawer_photos replica identity full;
alter table public.item_links replica identity full;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'drawer_photos'
  ) then
    alter publication supabase_realtime add table public.drawer_photos;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'item_links'
  ) then
    alter publication supabase_realtime add table public.item_links;
  end if;
end;
$$;
