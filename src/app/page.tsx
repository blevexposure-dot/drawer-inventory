import {
  getBackendInfo,
  listDrawersWithItems,
  listRecentActivity,
} from "@/lib/inventory-repo";
import { CatalogClient } from "@/components/CatalogClient";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [drawers, activity] = await Promise.all([
    listDrawersWithItems(),
    listRecentActivity(15),
  ]);
  const backend = getBackendInfo();

  return (
    <CatalogClient
      initialDrawers={drawers}
      initialActivity={activity}
      backendMode={backend.mode}
    />
  );
}
