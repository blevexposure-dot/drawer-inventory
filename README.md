# DrawerIndex — Full-Stack QR Inventory App (Next.js + Supabase)

A public-facing, multi-device inventory application built with **Next.js (App Router)** and **Supabase** (Postgres, Storage, and Realtime). Users scan physical QR labels on workshop/studio drawers to open `/drawer/[code]`, inspect photos and stock levels, adjust counts, attach new cloud-hosted photos, and cycle through adjacent drawers with live multi-device synchronization.

## Features

- **Public QR Drawer Views (`/drawer/[code]`)**: Every drawer gets a clean URL (e.g. `/drawer/A-01`) with Prev/Next drawer cycling (`←` / `→` keyboard shortcuts and a quick drawer index strip), item search, quantity steppers, and photo lightboxes. Scanning an unregistered code lets users claim and create that drawer on the spot.
- **Built-In QR Scanner (`/scan`)**: Live camera QR scanning (`jsQR` + `getUserMedia`), QR image upload decoding, and direct drawer-code lookup.
- **Printable QR Label Sheets (`/labels`)**: Generates real scannable QR labels for all drawers with customizable public base URL, compact/standard sticker sizing, and `@media print` cut-lines.
- **Cloud Photo Storage**: Uploads drawer cover photos and individual item photos directly to the Supabase Storage `inventory-photos` bucket and persists their public URLs in Postgres.
- **Real-Time Multi-Device Sync**: Uses Supabase Realtime (`postgres_changes` + Presence) so edits made on one phone or computer immediately appear on all connected devices.
- **Zero-Config Local Sync Fallback**: Runs out-of-the-box without Supabase keys using a local JSON store (`data/local-inventory.json`), disk photo uploads (`public/uploads/`), and Server-Sent Events (`/api/events`) + `BroadcastChannel` for instant local sync.

## Database & Storage Schema (Supabase)

Run [`supabase/migrations/001_inventory_schema.sql`](supabase/migrations/001_inventory_schema.sql) in your Supabase SQL Editor. It creates:

- `public.drawers` — `id`, unique QR `code`, `name`, `location`, `zone`, `description`, `cover_photo_url`, `sort_order`, timestamps
- `public.items` — `id`, `drawer_id` (FK), `name`, `sku`, `category`, `quantity`, `unit`, `min_quantity`, `condition`, `notes`, `photo_url`, `tags[]`, timestamps + full-text GIN index
- `public.inventory_activity` — audit/sync feed across devices
- `storage.buckets` (`inventory-photos`) — public photo bucket (10 MB limit, JPEG/PNG/WebP/GIF) + Storage RLS policies
- `supabase_realtime` publication + `REPLICA IDENTITY FULL` on `drawers`, `items`, and `inventory_activity`

Optionally run [`supabase/seed.sql`](supabase/seed.sql) to populate 4 sample drawers and 14 starter items.

## Quick Start

1. Install dependencies:
   ```bash
   npm install
   ```
2. Configure Supabase (optional for local testing, required for cloud Postgres/Storage/Realtime):
   ```bash
   cp .env.example .env.local
   ```
   Fill in `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`, then apply `supabase/migrations/001_inventory_schema.sql` in Supabase.
3. Start the dev server:
   ```bash
   npm run dev
   ```
