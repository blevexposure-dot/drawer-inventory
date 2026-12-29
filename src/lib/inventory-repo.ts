import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import type {
  ActivityEntry,
  CreateDrawerInput,
  CreateDrawerPhotoInput,
  CreateItemInput,
  Drawer,
  DrawerDetailPayload,
  DrawerNavSummary,
  DrawerPhotoLayer,
  DrawerWithItems,
  InventoryItem,
  ItemPhotoLayer,
  ToolLink,
  ToolLinkType,
  UpdateDrawerInput,
  UpdateItemInput,
} from "@/types/inventory";
import {
  isSupabaseConfigured,
  SUPABASE_STORAGE_BUCKET,
} from "@/lib/supabase/config";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { readLocalDatabase, writeLocalDatabase } from "@/lib/local-store";
import { emitInventoryChange } from "@/lib/sync-bus";

const DRAWER_CODE_PATTERN = /^[A-Z0-9][A-Z0-9_-]{1,24}$/;
const VALID_LINK_TYPES = new Set<ToolLinkType>([
  "Manual",
  "Reorder",
  "Spec Sheet",
  "Video",
  "Warranty",
  "Other",
]);

export function normalizeDrawerCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "-")
    .replace(/[^A-Z0-9_-]/g, "");
}

export function validateDrawerCode(code: string): string {
  const normalized = normalizeDrawerCode(code);
  if (!DRAWER_CODE_PATTERN.test(normalized)) {
    throw new Error(
      "Drawer code must be 2–25 characters using letters, numbers, hyphens, or underscores (e.g. DS1-D1)."
    );
  }
  return normalized;
}

function sanitizeLinks(
  links?: Omit<ToolLink, "id" | "item_id" | "created_at">[]
): { label: string; url: string; link_type: ToolLinkType }[] {
  if (!Array.isArray(links)) return [];
  const cleaned: { label: string; url: string; link_type: ToolLinkType }[] = [];
  for (const link of links) {
    const label = (link.label ?? "").trim();
    let url = (link.url ?? "").trim();
    if (!label || !url) continue;
    if (!/^https?:\/\//i.test(url)) {
      url = `https://${url}`;
    }
    const link_type: ToolLinkType = VALID_LINK_TYPES.has(link.link_type)
      ? link.link_type
      : "Other";
    cleaned.push({ label, url, link_type });
  }
  return cleaned;
}

function sanitizeExtraPhotos(photos?: ItemPhotoLayer[]): ItemPhotoLayer[] {
  if (!Array.isArray(photos)) return [];
  return photos
    .filter((p) => p && typeof p.url === "string" && p.url.trim().length > 0)
    .map((p, idx) => ({
      id: p.id || crypto.randomUUID(),
      label: (p.label || `Layer ${idx + 2}`).trim(),
      url: p.url.trim(),
    }));
}

function enrichDrawers(
  drawers: Drawer[],
  items: InventoryItem[],
  drawerPhotos: DrawerPhotoLayer[]
): DrawerWithItems[] {
  const sortedDrawers = [...drawers].sort((a, b) => {
    if (a.sort_order !== b.sort_order) return a.sort_order - b.sort_order;
    return a.code.localeCompare(b.code, undefined, { numeric: true });
  });

  const itemsByDrawer = new Map<string, InventoryItem[]>();
  for (const item of items) {
    const list = itemsByDrawer.get(item.drawer_id) ?? [];
    list.push({
      ...item,
      extra_photos: Array.isArray(item.extra_photos) ? item.extra_photos : [],
      links: Array.isArray(item.links) ? item.links : [],
    });
    itemsByDrawer.set(item.drawer_id, list);
  }

  const photosByDrawer = new Map<string, DrawerPhotoLayer[]>();
  for (const photo of drawerPhotos) {
    const list = photosByDrawer.get(photo.drawer_id) ?? [];
    list.push(photo);
    photosByDrawer.set(photo.drawer_id, list);
  }

  return sortedDrawers.map((drawer) => {
    const drawerItems = (itemsByDrawer.get(drawer.id) ?? []).sort((a, b) =>
      a.name.localeCompare(b.name)
    );
    const layers = (photosByDrawer.get(drawer.id) ?? []).sort((a, b) => {
      if (a.layer_order !== b.layer_order) return a.layer_order - b.layer_order;
      return a.created_at.localeCompare(b.created_at);
    });

    // If a drawer has a cover photo but no explicit layer rows yet, surface it as Layer 1
    const effectiveLayers: DrawerPhotoLayer[] =
      layers.length > 0
        ? layers
        : drawer.cover_photo_url
          ? [
              {
                id: `cover-${drawer.id}`,
                drawer_id: drawer.id,
                layer_label: "Layer 1 · Overview",
                layer_order: 1,
                photo_url: drawer.cover_photo_url,
                caption: "",
                created_at: drawer.created_at,
              },
            ]
          : [];

    const totalQuantity = drawerItems.reduce((sum, i) => sum + i.quantity, 0);
    const lowStockCount = drawerItems.filter(
      (i) =>
        i.condition === "Needs Restock" ||
        (i.min_quantity > 0 && i.quantity < i.min_quantity)
    ).length;

    return {
      ...drawer,
      compartment: drawer.compartment || "Bay 1",
      cover_photo_url:
        drawer.cover_photo_url ?? effectiveLayers[0]?.photo_url ?? null,
      items: drawerItems,
      photo_layers: effectiveLayers,
      itemCount: drawerItems.length,
      totalQuantity,
      lowStockCount,
    };
  });
}

export function getBackendInfo() {
  const configured = isSupabaseConfigured();
  return {
    mode: configured ? ("supabase" as const) : ("local" as const),
    bucket: SUPABASE_STORAGE_BUCKET,
    configured,
  };
}

export async function listDrawersWithItems(): Promise<DrawerWithItems[]> {
  const supabase = getSupabaseServerClient();
  if (supabase) {
    const [drawersRes, itemsRes, photosRes, linksRes] = await Promise.all([
      supabase
        .from("drawers")
        .select("*")
        .order("sort_order", { ascending: true })
        .order("code", { ascending: true }),
      supabase.from("items").select("*").order("name", { ascending: true }),
      supabase
        .from("drawer_photos")
        .select("*")
        .order("layer_order", { ascending: true }),
      supabase
        .from("item_links")
        .select("*")
        .order("created_at", { ascending: true }),
    ]);

    if (drawersRes.error) throw new Error(drawersRes.error.message);
    if (itemsRes.error) throw new Error(itemsRes.error.message);

    // Gracefully tolerate projects that haven't run migration 002 yet
    const drawerPhotos = photosRes.error
      ? []
      : ((photosRes.data ?? []) as DrawerPhotoLayer[]);
    const linksByItem = new Map<string, ToolLink[]>();
    if (!linksRes.error && Array.isArray(linksRes.data)) {
      for (const link of linksRes.data as ToolLink[]) {
        if (!link.item_id) continue;
        const list = linksByItem.get(link.item_id) ?? [];
        list.push(link);
        linksByItem.set(link.item_id, list);
      }
    }

    const hydratedItems = ((itemsRes.data ?? []) as InventoryItem[]).map(
      (item) => ({
        ...item,
        extra_photos: Array.isArray(item.extra_photos) ? item.extra_photos : [],
        links: linksByItem.get(item.id) ?? [],
      })
    );

    return enrichDrawers(
      (drawersRes.data ?? []) as Drawer[],
      hydratedItems,
      drawerPhotos
    );
  }

  const db = await readLocalDatabase();
  return enrichDrawers(db.drawers, db.items, db.drawer_photos);
}

export async function getDrawerDetailByCode(
  rawCode: string
): Promise<DrawerDetailPayload | null> {
  const code = normalizeDrawerCode(decodeURIComponent(rawCode));
  const drawers = await listDrawersWithItems();
  const idx = drawers.findIndex((d) => d.code.toUpperCase() === code);
  if (idx === -1) return null;

  const totalDrawers = drawers.length;
  const prevCode =
    totalDrawers > 1
      ? drawers[(idx - 1 + totalDrawers) % totalDrawers].code
      : null;
  const nextCode =
    totalDrawers > 1 ? drawers[(idx + 1) % totalDrawers].code : null;

  const allDrawers: DrawerNavSummary[] = drawers.map((d) => ({
    id: d.id,
    code: d.code,
    name: d.name,
    compartment: d.compartment,
    zone: d.zone,
    itemCount: d.itemCount,
  }));

  return {
    drawer: drawers[idx],
    prevCode,
    nextCode,
    position: idx + 1,
    totalDrawers,
    allDrawers,
    backendMode: isSupabaseConfigured() ? "supabase" : "local",
  };
}

export async function listRecentActivity(limit = 20): Promise<ActivityEntry[]> {
  const supabase = getSupabaseServerClient();
  if (supabase) {
    const { data, error } = await supabase
      .from("inventory_activity")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(limit);
    if (error) throw new Error(error.message);
    return (data ?? []) as ActivityEntry[];
  }

  const db = await readLocalDatabase();
  return [...db.activity]
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, limit);
}

export async function createDrawer(input: CreateDrawerInput): Promise<Drawer> {
  const code = validateDrawerCode(input.code);
  const name = input.name.trim();
  if (!name) throw new Error("Drawer name is required.");

  const compartment = input.compartment?.trim() || "Bay 1";
  const zone = input.zone?.trim() || "Driver Side";
  const coverUrl = input.cover_photo_url ?? null;

  const supabase = getSupabaseServerClient();
  if (supabase) {
    const { count } = await supabase
      .from("drawers")
      .select("*", { count: "exact", head: true });

    const { data, error } = await supabase
      .from("drawers")
      .insert({
        code,
        name,
        compartment,
        location: input.location?.trim() ?? "",
        zone,
        description: input.description?.trim() ?? "",
        cover_photo_url: coverUrl,
        sort_order: input.sort_order ?? (count ?? 0) + 1,
      })
      .select("*")
      .single();

    if (error) throw new Error(error.message);

    if (coverUrl) {
      await supabase.from("drawer_photos").insert({
        drawer_id: data.id,
        layer_label: "Layer 1 · Top View",
        layer_order: 1,
        photo_url: coverUrl,
        caption: "",
      });
    }

    await supabase.from("inventory_activity").insert({
      drawer_id: data.id,
      drawer_code: data.code,
      action: "drawer_created",
      summary: `Created drawer ${data.code} (${zone} · ${compartment})`,
      device_label: "Web Client",
    });

    return data as Drawer;
  }

  const db = await readLocalDatabase();
  if (db.drawers.some((d) => d.code.toUpperCase() === code)) {
    throw new Error(`Drawer code "${code}" already exists.`);
  }

  const now = new Date().toISOString();
  const maxSort = db.drawers.reduce((max, d) => Math.max(max, d.sort_order), 0);
  const drawer: Drawer = {
    id: crypto.randomUUID(),
    code,
    name,
    compartment,
    location: input.location?.trim() ?? "",
    zone,
    description: input.description?.trim() ?? "",
    cover_photo_url: coverUrl,
    sort_order: input.sort_order ?? maxSort + 1,
    created_at: now,
    updated_at: now,
  };

  db.drawers.push(drawer);
  if (coverUrl) {
    db.drawer_photos.push({
      id: crypto.randomUUID(),
      drawer_id: drawer.id,
      layer_label: "Layer 1 · Top View",
      layer_order: 1,
      photo_url: coverUrl,
      caption: "",
      created_at: now,
    });
  }
  db.activity.unshift({
    id: crypto.randomUUID(),
    drawer_id: drawer.id,
    item_id: null,
    drawer_code: drawer.code,
    action: "drawer_created",
    summary: `Created drawer ${drawer.code} (${zone} · ${compartment})`,
    device_label: "Web Client",
    created_at: now,
  });
  db.activity = db.activity.slice(0, 60);
  await writeLocalDatabase(db);

  emitInventoryChange({
    type: "drawer_created",
    drawerId: drawer.id,
    drawerCode: drawer.code,
  });
  return drawer;
}

export async function updateDrawer(
  id: string,
  input: UpdateDrawerInput
): Promise<Drawer> {
  const supabase = getSupabaseServerClient();
  const patch: Record<string, unknown> = {};
  if (input.code !== undefined) patch.code = validateDrawerCode(input.code);
  if (input.name !== undefined) {
    if (!input.name.trim()) throw new Error("Drawer name cannot be empty.");
    patch.name = input.name.trim();
  }
  if (input.compartment !== undefined)
    patch.compartment = input.compartment.trim() || "Bay 1";
  if (input.location !== undefined) patch.location = input.location.trim();
  if (input.zone !== undefined) patch.zone = input.zone.trim() || "Driver Side";
  if (input.description !== undefined)
    patch.description = input.description.trim();
  if (input.cover_photo_url !== undefined)
    patch.cover_photo_url = input.cover_photo_url;
  if (input.sort_order !== undefined) patch.sort_order = input.sort_order;

  if (supabase) {
    const { data, error } = await supabase
      .from("drawers")
      .update(patch)
      .eq("id", id)
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return data as Drawer;
  }

  const db = await readLocalDatabase();
  const idx = db.drawers.findIndex((d) => d.id === id);
  if (idx === -1) throw new Error("Drawer not found.");

  if (
    patch.code &&
    db.drawers.some(
      (d) => d.id !== id && d.code.toUpperCase() === String(patch.code)
    )
  ) {
    throw new Error(`Drawer code "${patch.code}" already exists.`);
  }

  const now = new Date().toISOString();
  const updated: Drawer = {
    ...db.drawers[idx],
    ...patch,
    updated_at: now,
  };
  db.drawers[idx] = updated;
  db.activity.unshift({
    id: crypto.randomUUID(),
    drawer_id: updated.id,
    item_id: null,
    drawer_code: updated.code,
    action: "drawer_updated",
    summary: `Updated drawer ${updated.code} (${updated.name})`,
    device_label: "Web Client",
    created_at: now,
  });
  db.activity = db.activity.slice(0, 60);
  await writeLocalDatabase(db);

  emitInventoryChange({
    type: "drawer_updated",
    drawerId: updated.id,
    drawerCode: updated.code,
  });
  return updated;
}

export async function deleteDrawer(id: string): Promise<void> {
  const supabase = getSupabaseServerClient();
  if (supabase) {
    const { error } = await supabase.from("drawers").delete().eq("id", id);
    if (error) throw new Error(error.message);
    return;
  }

  const db = await readLocalDatabase();
  const target = db.drawers.find((d) => d.id === id);
  if (!target) throw new Error("Drawer not found.");

  db.drawers = db.drawers.filter((d) => d.id !== id);
  db.drawer_photos = db.drawer_photos.filter((p) => p.drawer_id !== id);
  db.items = db.items.filter((i) => i.drawer_id !== id);
  db.activity.unshift({
    id: crypto.randomUUID(),
    drawer_id: null,
    item_id: null,
    drawer_code: target.code,
    action: "drawer_deleted",
    summary: `Deleted drawer ${target.code} (${target.name})`,
    device_label: "Web Client",
    created_at: new Date().toISOString(),
  });
  db.activity = db.activity.slice(0, 60);
  await writeLocalDatabase(db);

  emitInventoryChange({
    type: "drawer_deleted",
    drawerId: id,
    drawerCode: target.code,
  });
}

export async function addDrawerPhotoLayer(
  drawerCodeOrId: string,
  input: CreateDrawerPhotoInput
): Promise<DrawerPhotoLayer> {
  const layerLabel = input.layer_label.trim();
  const photoUrl = input.photo_url.trim();
  if (!layerLabel) throw new Error("Photo layer name is required.");
  if (!photoUrl) throw new Error("Photo URL is required.");

  const detail = await getDrawerDetailByCode(drawerCodeOrId);
  const drawerId = detail ? detail.drawer.id : drawerCodeOrId;
  const drawerCode = detail ? detail.drawer.code : "";
  const nextOrder =
    input.layer_order ??
    (detail ? detail.drawer.photo_layers.length + 1 : 1);

  const supabase = getSupabaseServerClient();
  if (supabase) {
    const { data, error } = await supabase
      .from("drawer_photos")
      .insert({
        drawer_id: drawerId,
        layer_label: layerLabel,
        layer_order: nextOrder,
        photo_url: photoUrl,
        caption: input.caption?.trim() ?? "",
      })
      .select("*")
      .single();

    if (error) throw new Error(error.message);

    // Ensure drawer has a cover photo if it had none
    if (detail && !detail.drawer.cover_photo_url) {
      await supabase
        .from("drawers")
        .update({ cover_photo_url: photoUrl })
        .eq("id", drawerId);
    }

    await supabase.from("inventory_activity").insert({
      drawer_id: drawerId,
      drawer_code: drawerCode,
      action: "photo_uploaded",
      summary: `Added photo layer "${layerLabel}" to ${drawerCode || "drawer"}`,
      device_label: "Web Client",
    });

    return data as DrawerPhotoLayer;
  }

  const db = await readLocalDatabase();
  const drawer = db.drawers.find(
    (d) =>
      d.id === drawerId ||
      d.code.toUpperCase() === normalizeDrawerCode(drawerCodeOrId)
  );
  if (!drawer) throw new Error("Drawer not found.");

  const now = new Date().toISOString();
  const existingCount = db.drawer_photos.filter(
    (p) => p.drawer_id === drawer.id
  ).length;
  const layer: DrawerPhotoLayer = {
    id: crypto.randomUUID(),
    drawer_id: drawer.id,
    layer_label: layerLabel,
    layer_order: input.layer_order ?? existingCount + 1,
    photo_url: photoUrl,
    caption: input.caption?.trim() ?? "",
    created_at: now,
  };

  db.drawer_photos.push(layer);
  if (!drawer.cover_photo_url) {
    drawer.cover_photo_url = photoUrl;
  }
  drawer.updated_at = now;
  db.activity.unshift({
    id: crypto.randomUUID(),
    drawer_id: drawer.id,
    item_id: null,
    drawer_code: drawer.code,
    action: "photo_uploaded",
    summary: `Added photo layer "${layer.layer_label}" to ${drawer.code}`,
    device_label: "Web Client",
    created_at: now,
  });
  db.activity = db.activity.slice(0, 60);
  await writeLocalDatabase(db);

  emitInventoryChange({
    type: "photo_uploaded",
    drawerId: drawer.id,
    drawerCode: drawer.code,
  });
  return layer;
}

export async function deleteDrawerPhotoLayer(
  drawerCodeOrId: string,
  photoId: string
): Promise<void> {
  const supabase = getSupabaseServerClient();
  if (supabase) {
    const { error } = await supabase
      .from("drawer_photos")
      .delete()
      .eq("id", photoId);
    if (error) throw new Error(error.message);
    return;
  }

  const db = await readLocalDatabase();
  const target = db.drawer_photos.find((p) => p.id === photoId);
  if (!target) throw new Error("Photo layer not found.");

  db.drawer_photos = db.drawer_photos.filter((p) => p.id !== photoId);
  const drawer = db.drawers.find(
    (d) =>
      d.id === target.drawer_id ||
      d.code.toUpperCase() === normalizeDrawerCode(drawerCodeOrId)
  );
  if (drawer) {
    const remaining = db.drawer_photos
      .filter((p) => p.drawer_id === drawer.id)
      .sort((a, b) => a.layer_order - b.layer_order);
    if (drawer.cover_photo_url === target.photo_url) {
      drawer.cover_photo_url = remaining[0]?.photo_url ?? null;
    }
    drawer.updated_at = new Date().toISOString();
  }
  await writeLocalDatabase(db);

  emitInventoryChange({
    type: "drawer_updated",
    drawerId: drawer?.id,
    drawerCode: drawer?.code,
  });
}

export async function createItem(
  input: CreateItemInput
): Promise<InventoryItem> {
  const name = input.name.trim();
  if (!name) throw new Error("Item name is required.");
  const quantity = Math.max(0, Math.floor(Number(input.quantity ?? 1)));
  const minQuantity = Math.max(0, Math.floor(Number(input.min_quantity ?? 0)));
  const tags = (input.tags ?? [])
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);
  const cleanedLinks = sanitizeLinks(input.links);
  const extraPhotos = sanitizeExtraPhotos(input.extra_photos);

  const supabase = getSupabaseServerClient();
  if (supabase) {
    const { data: drawer } = await supabase
      .from("drawers")
      .select("code")
      .eq("id", input.drawer_id)
      .single();

    const { data, error } = await supabase
      .from("items")
      .insert({
        drawer_id: input.drawer_id,
        name,
        sku: input.sku?.trim() ?? "",
        category: input.category?.trim() || "General",
        quantity,
        unit: input.unit?.trim() || "pcs",
        min_quantity: minQuantity,
        condition: input.condition ?? "Good",
        notes: input.notes?.trim() ?? "",
        photo_url: input.photo_url ?? null,
        extra_photos: extraPhotos,
        tags,
      })
      .select("*")
      .single();

    if (error) throw new Error(error.message);

    let savedLinks: ToolLink[] = [];
    if (cleanedLinks.length > 0) {
      const { data: linkRows } = await supabase
        .from("item_links")
        .insert(
          cleanedLinks.map((l) => ({
            item_id: data.id,
            label: l.label,
            url: l.url,
            link_type: l.link_type,
          }))
        )
        .select("*");
      savedLinks = (linkRows ?? []) as ToolLink[];
    }

    await supabase.from("inventory_activity").insert({
      drawer_id: data.drawer_id,
      item_id: data.id,
      drawer_code: drawer?.code ?? "",
      action: "item_added",
      summary: `Added ${data.name} (${data.quantity} ${data.unit})`,
      device_label: input.device_label || "Web Client",
    });

    return {
      ...(data as InventoryItem),
      extra_photos: extraPhotos,
      links: savedLinks,
    };
  }

  const db = await readLocalDatabase();
  const drawer = db.drawers.find((d) => d.id === input.drawer_id);
  if (!drawer) throw new Error("Target drawer not found.");

  const now = new Date().toISOString();
  const itemId = crypto.randomUUID();
  const item: InventoryItem = {
    id: itemId,
    drawer_id: input.drawer_id,
    name,
    sku: input.sku?.trim() ?? "",
    category: input.category?.trim() || "General",
    quantity,
    unit: input.unit?.trim() || "pcs",
    min_quantity: minQuantity,
    condition: input.condition ?? "Good",
    notes: input.notes?.trim() ?? "",
    photo_url: input.photo_url ?? null,
    extra_photos: extraPhotos,
    links: cleanedLinks.map((l) => ({
      id: crypto.randomUUID(),
      item_id: itemId,
      label: l.label,
      url: l.url,
      link_type: l.link_type,
      created_at: now,
    })),
    tags,
    created_at: now,
    updated_at: now,
  };

  db.items.push(item);
  drawer.updated_at = now;
  db.activity.unshift({
    id: crypto.randomUUID(),
    drawer_id: drawer.id,
    item_id: item.id,
    drawer_code: drawer.code,
    action: "item_added",
    summary: `Added ${item.name} (${item.quantity} ${item.unit}) to ${drawer.code}`,
    device_label: input.device_label || "Web Client",
    created_at: now,
  });
  db.activity = db.activity.slice(0, 60);
  await writeLocalDatabase(db);

  emitInventoryChange({
    type: "item_created",
    drawerId: drawer.id,
    drawerCode: drawer.code,
    itemId: item.id,
  });
  return item;
}

export async function updateItem(
  id: string,
  input: UpdateItemInput
): Promise<InventoryItem> {
  const patch: Record<string, unknown> = {};
  if (input.drawer_id !== undefined) patch.drawer_id = input.drawer_id;
  if (input.name !== undefined) {
    if (!input.name.trim()) throw new Error("Item name cannot be empty.");
    patch.name = input.name.trim();
  }
  if (input.sku !== undefined) patch.sku = input.sku.trim();
  if (input.category !== undefined)
    patch.category = input.category.trim() || "General";
  if (input.quantity !== undefined)
    patch.quantity = Math.max(0, Math.floor(Number(input.quantity)));
  if (input.unit !== undefined) patch.unit = input.unit.trim() || "pcs";
  if (input.min_quantity !== undefined)
    patch.min_quantity = Math.max(0, Math.floor(Number(input.min_quantity)));
  if (input.condition !== undefined) patch.condition = input.condition;
  if (input.notes !== undefined) patch.notes = input.notes.trim();
  if (input.photo_url !== undefined) patch.photo_url = input.photo_url;
  if (input.extra_photos !== undefined)
    patch.extra_photos = sanitizeExtraPhotos(input.extra_photos);
  if (input.tags !== undefined) {
    patch.tags = input.tags
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean);
  }

  const supabase = getSupabaseServerClient();
  if (supabase) {
    const { data, error } = await supabase
      .from("items")
      .update(patch)
      .eq("id", id)
      .select("*")
      .single();
    if (error) throw new Error(error.message);

    let savedLinks: ToolLink[] = [];
    if (input.links !== undefined) {
      const cleaned = sanitizeLinks(input.links);
      await supabase.from("item_links").delete().eq("item_id", id);
      if (cleaned.length > 0) {
        const { data: linkRows } = await supabase
          .from("item_links")
          .insert(
            cleaned.map((l) => ({
              item_id: id,
              label: l.label,
              url: l.url,
              link_type: l.link_type,
            }))
          )
          .select("*");
        savedLinks = (linkRows ?? []) as ToolLink[];
      }
    } else {
      const { data: existingLinks } = await supabase
        .from("item_links")
        .select("*")
        .eq("item_id", id);
      savedLinks = (existingLinks ?? []) as ToolLink[];
    }

    const { data: drawer } = await supabase
      .from("drawers")
      .select("code")
      .eq("id", data.drawer_id)
      .single();

    const isQtyOnly =
      input.quantity !== undefined &&
      Object.keys(patch).length === 1 &&
      input.links === undefined;
    await supabase.from("inventory_activity").insert({
      drawer_id: data.drawer_id,
      item_id: data.id,
      drawer_code: drawer?.code ?? "",
      action: isQtyOnly ? "quantity_updated" : "item_updated",
      summary: isQtyOnly
        ? `${data.name} set to ${data.quantity} ${data.unit}`
        : `Updated ${data.name}`,
      device_label: input.device_label || "Web Client",
    });

    return {
      ...(data as InventoryItem),
      extra_photos: Array.isArray(data.extra_photos) ? data.extra_photos : [],
      links: savedLinks,
    };
  }

  const db = await readLocalDatabase();
  const idx = db.items.findIndex((i) => i.id === id);
  if (idx === -1) throw new Error("Item not found.");

  const now = new Date().toISOString();
  const nextLinks: ToolLink[] =
    input.links !== undefined
      ? sanitizeLinks(input.links).map((l) => ({
          id: crypto.randomUUID(),
          item_id: id,
          label: l.label,
          url: l.url,
          link_type: l.link_type,
          created_at: now,
        }))
      : db.items[idx].links;

  const updated: InventoryItem = {
    ...db.items[idx],
    ...patch,
    links: nextLinks,
    updated_at: now,
  };
  db.items[idx] = updated;

  const drawer = db.drawers.find((d) => d.id === updated.drawer_id);
  if (drawer) drawer.updated_at = now;

  const isQtyOnly =
    input.quantity !== undefined &&
    Object.keys(patch).length === 1 &&
    input.links === undefined;
  db.activity.unshift({
    id: crypto.randomUUID(),
    drawer_id: updated.drawer_id,
    item_id: updated.id,
    drawer_code: drawer?.code ?? "",
    action: isQtyOnly ? "quantity_updated" : "item_updated",
    summary: isQtyOnly
      ? `${updated.name} set to ${updated.quantity} ${updated.unit}`
      : `Updated ${updated.name} in ${drawer?.code ?? "drawer"}`,
    device_label: input.device_label || "Web Client",
    created_at: now,
  });
  db.activity = db.activity.slice(0, 60);
  await writeLocalDatabase(db);

  emitInventoryChange({
    type: "item_updated",
    drawerId: updated.drawer_id,
    drawerCode: drawer?.code,
    itemId: updated.id,
  });
  return updated;
}

export async function deleteItem(
  id: string,
  deviceLabel = "Web Client"
): Promise<void> {
  const supabase = getSupabaseServerClient();
  if (supabase) {
    const { data: existing } = await supabase
      .from("items")
      .select("id, name, drawer_id")
      .eq("id", id)
      .single();

    const { error } = await supabase.from("items").delete().eq("id", id);
    if (error) throw new Error(error.message);

    if (existing) {
      const { data: drawer } = await supabase
        .from("drawers")
        .select("code")
        .eq("id", existing.drawer_id)
        .single();
      await supabase.from("inventory_activity").insert({
        drawer_id: existing.drawer_id,
        item_id: null,
        drawer_code: drawer?.code ?? "",
        action: "item_deleted",
        summary: `Removed ${existing.name}`,
        device_label: deviceLabel,
      });
    }
    return;
  }

  const db = await readLocalDatabase();
  const target = db.items.find((i) => i.id === id);
  if (!target) throw new Error("Item not found.");

  const drawer = db.drawers.find((d) => d.id === target.drawer_id);
  const now = new Date().toISOString();
  db.items = db.items.filter((i) => i.id !== id);
  if (drawer) drawer.updated_at = now;

  db.activity.unshift({
    id: crypto.randomUUID(),
    drawer_id: target.drawer_id,
    item_id: null,
    drawer_code: drawer?.code ?? "",
    action: "item_deleted",
    summary: `Removed ${target.name} from ${drawer?.code ?? "drawer"}`,
    device_label: deviceLabel,
    created_at: now,
  });
  db.activity = db.activity.slice(0, 60);
  await writeLocalDatabase(db);

  emitInventoryChange({
    type: "item_deleted",
    drawerId: target.drawer_id,
    drawerCode: drawer?.code,
    itemId: id,
  });
}

const ALLOWED_EXTENSIONS: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
};

export async function uploadInventoryPhoto(params: {
  buffer: Buffer;
  contentType: string;
  originalName: string;
  folder?: string;
}): Promise<{
  url: string;
  storagePath: string;
  provider: "supabase-storage" | "local-disk";
}> {
  const ext = ALLOWED_EXTENSIONS[params.contentType];
  if (!ext) {
    throw new Error("Only JPEG, PNG, WebP, and GIF images are supported.");
  }
  if (params.buffer.byteLength > 10 * 1024 * 1024) {
    throw new Error("Image exceeds the 10 MB size limit.");
  }

  const safeFolder = (params.folder || "items")
    .replace(/[^a-zA-Z0-9_-]/g, "")
    .slice(0, 32);
  const fileId = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}${ext}`;
  const storagePath = `${safeFolder}/${fileId}`;

  const supabase = getSupabaseServerClient();
  if (supabase) {
    const { error } = await supabase.storage
      .from(SUPABASE_STORAGE_BUCKET)
      .upload(storagePath, params.buffer, {
        contentType: params.contentType,
        upsert: false,
      });

    if (error)
      throw new Error(`Supabase Storage upload failed: ${error.message}`);

    const { data: publicUrlData } = supabase.storage
      .from(SUPABASE_STORAGE_BUCKET)
      .getPublicUrl(storagePath);

    return {
      url: publicUrlData.publicUrl,
      storagePath,
      provider: "supabase-storage",
    };
  }

  const uploadDir = path.join(process.cwd(), "public", "uploads", safeFolder);
  await fs.mkdir(uploadDir, { recursive: true });
  const diskPath = path.join(uploadDir, fileId);
  await fs.writeFile(diskPath, params.buffer);

  emitInventoryChange({ type: "photo_uploaded" });

  return {
    url: `/uploads/${safeFolder}/${fileId}`,
    storagePath,
    provider: "local-disk",
  };
}
