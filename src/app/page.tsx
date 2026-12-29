import {
  getBackendInfo,
  listDrawersWithItems,
  listRecentActivity,
} from "@/lib/inventory-repo";
import { CatalogClient } from "@/components/CatalogClient";
import type { ActivityEntry, DrawerWithItems } from "@/types/inventory";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const backend = getBackendInfo();
  let drawers: DrawerWithItems[] = [];
  let activity: ActivityEntry[] = [];
  let loadError: string | null = null;

  try {
    [drawers, activity] = await Promise.all([
      listDrawersWithItems(),
      listRecentActivity(15),
    ]);
  } catch (error) {
    loadError =
      error instanceof Error
        ? error.message
        : "Could not connect to Supabase database.";
  }

  return (
    <CatalogClient
      initialDrawers={drawers}
      initialActivity={activity}
      backendMode={backend.mode}
      initialError={loadError}
    />
  );
}
