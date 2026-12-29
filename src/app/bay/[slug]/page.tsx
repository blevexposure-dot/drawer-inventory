import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getBackendInfo, listDrawersWithItems } from "@/lib/inventory-repo";
import { groupDrawersByBay } from "@/lib/compartment-utils";
import { BayViewClient } from "@/components/BayViewClient";

export const dynamic = "force-dynamic";

interface BayPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({
  params,
}: BayPageProps): Promise<Metadata> {
  const { slug } = await params;
  const decoded = decodeURIComponent(slug).toLowerCase();
  const drawers = await listDrawersWithItems().catch(() => []);
  const bay = groupDrawersByBay(drawers).find((b) => b.slug === decoded);

  if (!bay) {
    return { title: "Compartment Bay — USAR 85 Inventory" };
  }
  return {
    title: `${bay.title} — USAR 85 Inventory`,
    description: `Compartment overview and drawers inside ${bay.title} (${bay.drawers.length} drawers).`,
  };
}

export default async function BayPage({ params }: BayPageProps) {
  const { slug } = await params;
  const decoded = decodeURIComponent(slug).toLowerCase();
  const drawers = await listDrawersWithItems().catch(() => []);
  const bays = groupDrawersByBay(drawers);
  const bay = bays.find((b) => b.slug === decoded);

  if (!bay) {
    notFound();
  }

  const backend = getBackendInfo();

  return (
    <BayViewClient
      initialBay={bay}
      allBays={bays.map((b) => ({
        slug: b.slug,
        title: b.title,
        count: b.drawers.length,
      }))}
      backendMode={backend.mode}
    />
  );
}
