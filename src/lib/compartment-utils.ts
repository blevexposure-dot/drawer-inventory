import type { DrawerWithItems } from "@/types/inventory";

export interface CompartmentBayGroup {
  slug: string;
  zone: string;
  compartment: string;
  title: string;
  drawers: DrawerWithItems[];
  exteriorPhotoUrl: string | null;
  totalItems: number;
  totalUnits: number;
  lowStockCount: number;
}

export function slugifyPart(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function buildBaySlug(zone: string, compartment: string): string {
  const z = slugifyPart(zone || "truck");
  const c = slugifyPart(compartment || "bay-1");
  return `${z}--${c}`;
}

export function buildBayUrl(slug: string, origin?: string): string {
  const cleanSlug = encodeURIComponent(slug.trim().toLowerCase());
  const base =
    origin?.trim().replace(/\/+$/, "") ||
    process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/+$/, "") ||
    (typeof window !== "undefined" ? window.location.origin : "");
  return base ? `${base}/bay/${cleanSlug}` : `/bay/${cleanSlug}`;
}

export function groupDrawersByBay(
  drawers: DrawerWithItems[]
): CompartmentBayGroup[] {
  const map = new Map<string, DrawerWithItems[]>();

  for (const drawer of drawers) {
    const slug = buildBaySlug(drawer.zone, drawer.compartment);
    const list = map.get(slug) ?? [];
    list.push(drawer);
    map.set(slug, list);
  }

  return Array.from(map.entries()).map(([slug, bayDrawers]) => {
    const first = bayDrawers[0];
    // Prefer a photo layer labeled Exterior / Compartment / Bay for the bay overview photo
    let exteriorPhotoUrl: string | null = null;
    for (const d of bayDrawers) {
      const extLayer = d.photo_layers.find((p) =>
        /exterior|compartment|bay|all drawers|door/i.test(p.layer_label)
      );
      if (extLayer) {
        exteriorPhotoUrl = extLayer.photo_url;
        break;
      }
    }
    if (!exteriorPhotoUrl) {
      exteriorPhotoUrl = first.cover_photo_url ?? null;
    }

    return {
      slug,
      zone: first.zone,
      compartment: first.compartment,
      title: `${first.zone} · ${first.compartment}`,
      drawers: bayDrawers,
      exteriorPhotoUrl,
      totalItems: bayDrawers.reduce((sum, d) => sum + d.itemCount, 0),
      totalUnits: bayDrawers.reduce((sum, d) => sum + d.totalQuantity, 0),
      lowStockCount: bayDrawers.reduce((sum, d) => sum + d.lowStockCount, 0),
    };
  });
}
